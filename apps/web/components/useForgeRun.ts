"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import type {
  BuildSpec,
  DemandSignal,
  ForgeEvent,
  ForgeRunResult,
  HeroImage,
  IdeaExtraction,
  PrototypeArtifact,
  ReplyDraft,
  ValidationReport,
  XPost,
} from "@forge/artifact-schema";
import { STAGE_ORDER, isRunStage, type RunStageId, type StageState } from "./stages";

export interface FeedLine {
  key: number;
  stage: ForgeEvent["stage"];
  status: ForgeEvent["status"];
  message: string;
  at: number;
}

export interface ForgeRunState {
  phase: "idle" | "running" | "result";
  submittedUrl: string;
  feed: FeedLine[];
  stages: Record<RunStageId, StageState>;
  post: XPost | null;
  extraction: IdeaExtraction | null;
  signals: DemandSignal[];
  validation: ValidationReport | null;
  spec: BuildSpec | null;
  prototype: PrototypeArtifact | null;
  heroImage: HeroImage | null;
  reply: ReplyDraft | null;
  result: ForgeRunResult | null;
  /**
   * Id of the persisted copy of this run; null until /api/runs answers, and
   * null forever when storage is unconfigured or the save failed. Optional
   * because synthetic states elsewhere in the app stand in for a run that never
   * reached the archive — the reducer always sets it.
   */
  shareId?: string | null;
  error: string | null;
  startedAt: number | null;
  finishedAt: number | null;
}

function freshStages(): Record<RunStageId, StageState> {
  const out = {} as Record<RunStageId, StageState>;
  for (const id of STAGE_ORDER) out[id] = "pending";
  return out;
}

const IDLE: ForgeRunState = {
  phase: "idle",
  submittedUrl: "",
  feed: [],
  stages: freshStages(),
  post: null,
  extraction: null,
  signals: [],
  validation: null,
  spec: null,
  prototype: null,
  heroImage: null,
  reply: null,
  result: null,
  shareId: null,
  error: null,
  startedAt: null,
  finishedAt: null,
};

type Action =
  | { type: "start"; url: string }
  | { type: "event"; event: ForgeEvent; key: number }
  | { type: "fail"; message: string; key: number }
  | { type: "share"; id: string }
  | { type: "reset" };

function asObject(data: unknown): Record<string, unknown> | null {
  return data && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null;
}

/** Pulls a usable hero out of an arbitrary event payload, or null. */
function readHero(data: unknown): HeroImage | null {
  const obj = asObject(data);
  const hero = obj ? asObject(obj.heroImage) : null;
  return hero && typeof hero.dataUri === "string" && hero.dataUri
    ? (hero as unknown as HeroImage)
    : null;
}

/**
 * Whether a build payload is actually a document artifact.
 *
 * Not every capability completes this stage with one: a concept film reports a
 * media payload over the same stage id. Casting that into `prototype` would
 * survive the run, because the done event falls back to the state value
 * whenever the result carries no prototype of its own.
 */
function isPrototype(data: unknown): data is PrototypeArtifact {
  const obj = asObject(data);
  return !!obj && typeof obj.html === "string" && typeof obj.filename === "string";
}

function applyStageData(state: ForgeRunState, event: ForgeEvent): ForgeRunState {
  if (event.data === undefined) return state;

  // The hero render lands as a mid-stage progress beat on generate_prototype so
  // it can share the stage id the prototype already owns.
  if (event.stage === "generate_prototype" && event.status === "progress") {
    const hero = readHero(event.data);
    return hero ? { ...state, heroImage: hero } : state;
  }

  if (event.status !== "complete") return state;

  switch (event.stage) {
    case "fetch_post":
      return { ...state, post: event.data as XPost };
    case "extract_idea":
      return { ...state, extraction: event.data as IdeaExtraction };
    case "search_demand":
      return {
        ...state,
        signals: Array.isArray(event.data) ? (event.data as DemandSignal[]) : state.signals,
      };
    case "validate": {
      const report = event.data as ValidationReport;
      return {
        ...state,
        validation: report,
        signals: report?.demand?.signals?.length ? report.demand.signals : state.signals,
      };
    }
    case "build_spec":
      return { ...state, spec: event.data as BuildSpec };
    case "generate_prototype":
      return isPrototype(event.data) ? { ...state, prototype: event.data } : state;
    case "draft_reply":
      return { ...state, reply: event.data as ReplyDraft };
    case "done": {
      const result = event.data as ForgeRunResult;
      const obj = asObject(event.data);
      if (!obj) return state;
      return {
        ...state,
        result,
        post: result.post ?? state.post,
        extraction: result.extraction ?? state.extraction,
        validation: result.validation ?? state.validation,
        signals: result.validation?.demand?.signals ?? state.signals,
        spec: result.spec ?? state.spec,
        prototype: result.prototype ?? state.prototype,
        heroImage: result.heroImage ?? state.heroImage,
        reply: result.reply ?? state.reply,
      };
    }
    default:
      return state;
  }
}

function advanceStages(
  stages: Record<RunStageId, StageState>,
  event: ForgeEvent,
): Record<RunStageId, StageState> {
  if (event.stage === "done") {
    if (event.status !== "complete") return stages;
    const done = { ...stages };
    for (const id of STAGE_ORDER) if (done[id] === "active") done[id] = "complete";
    return done;
  }
  if (!isRunStage(event.stage)) return stages;

  const next = { ...stages };
  const index = STAGE_ORDER.indexOf(event.stage);
  // Any earlier stage still open is implicitly finished once a later one speaks.
  for (let i = 0; i < index; i += 1) {
    const id = STAGE_ORDER[i]!;
    if (next[id] !== "complete") next[id] = "complete";
  }
  // A late progress beat (the hero render) must never walk a finished stage back.
  next[event.stage] =
    event.status === "complete" || next[event.stage] === "complete"
      ? "complete"
      : "active";
  return next;
}

function reducer(state: ForgeRunState, action: Action): ForgeRunState {
  switch (action.type) {
    case "start":
      return {
        ...IDLE,
        stages: freshStages(),
        phase: "running",
        submittedUrl: action.url,
        startedAt: Date.now(),
      };

    case "event": {
      const { event } = action;

      if (event.stage === "error") {
        return {
          ...state,
          phase: "result",
          error: event.message || "The run failed.",
          finishedAt: Date.now(),
          feed: [
            ...state.feed,
            {
              key: action.key,
              stage: "error",
              status: event.status,
              message: event.message,
              at: Date.now(),
            },
          ],
        };
      }

      const withData = applyStageData(state, event);
      const next: ForgeRunState = {
        ...withData,
        stages: advanceStages(withData.stages, event),
        feed: event.message
          ? [
              ...withData.feed,
              {
                key: action.key,
                stage: event.stage,
                status: event.status,
                message: event.message,
                at: Date.now(),
              },
            ]
          : withData.feed,
      };

      if (event.stage === "done" && event.status === "complete") {
        return { ...next, phase: "result", finishedAt: Date.now() };
      }
      return next;
    }

    case "fail":
      return {
        ...state,
        phase: "result",
        error: action.message,
        finishedAt: Date.now(),
        feed: [
          ...state.feed,
          {
            key: action.key,
            stage: "error",
            status: "complete",
            message: action.message,
            at: Date.now(),
          },
        ],
      };

    case "share":
      return { ...state, shareId: action.id };

    case "reset":
      return { ...IDLE, stages: freshStages() };

    default:
      return state;
  }
}

export function useForgeRun() {
  const [state, dispatch] = useReducer(reducer, IDLE, () => ({
    ...IDLE,
    stages: freshStages(),
  }));
  const keyRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const nextKey = useCallback(() => {
    keyRef.current += 1;
    return keyRef.current;
  }, []);

  /**
   * Fire-and-forget archival of a finished run so it can be shared as a link.
   * Never awaited by the run, never surfaced as an error: a share id that does
   * not arrive simply means the copy pill stays hidden. The controller is the
   * run's identity — a late answer for a run the user already reset or
   * restarted is dropped rather than pinned to the wrong result.
   */
  const persistRun = useCallback(
    (result: ForgeRunResult, controller: AbortController) => {
      void (async () => {
        try {
          const response = await fetch("/api/runs", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(result),
          });
          if (!response.ok) return;
          const body = (await response.json()) as { id?: unknown };
          if (typeof body?.id !== "string" || !body.id) return;
          if (abortRef.current !== controller || controller.signal.aborted) return;
          dispatch({ type: "share", id: body.id });
        } catch {
          // Sharing is a bonus on top of a run that already succeeded.
        }
      })();
    },
    [],
  );

  const start = useCallback(
    async (url: string, options?: { replay?: boolean }) => {
      const target = url.trim();
      if (!target) return;
      const replay = options?.replay === true;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      dispatch({ type: "start", url: target });

      // One place where every event lands, so the terminal done-complete can
      // kick off archival from either phase's stream.
      const onEvent = (event: ForgeEvent) => {
        dispatch({ type: "event", event, key: nextKey() });
        if (event.stage !== "done" || event.status !== "complete") return;
        const result = event.data as ForgeRunResult | undefined;
        // Nothing worth a permalink without a prototype to show at the end.
        if (result?.prototype) persistRun(result, controller);
      };

      try {
        const response = await fetch("/api/forge", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: target, replay }),
          signal: controller.signal,
        });

        if (!response.ok || !response.body) {
          throw new Error(
            `Forge endpoint returned ${response.status} ${response.statusText}`.trim(),
          );
        }

        const outcome = await consumeStream(response, controller, onEvent);

        if (outcome.kind === "handoff") {
          const buildResponse = await fetch("/api/forge", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ phase: "build", result: outcome.result }),
            signal: controller.signal,
          });
          if (!buildResponse.ok || !buildResponse.body) {
            throw new Error(
              `Build phase returned ${buildResponse.status} ${buildResponse.statusText}`.trim(),
            );
          }
          const built = await consumeStream(buildResponse, controller, onEvent);
          if (built.kind === "dead" && !controller.signal.aborted) {
            dispatch({
              type: "fail",
              message: "The forge lost its connection before finishing. Run it again.",
              key: nextKey(),
            });
          }
        } else if (outcome.kind === "dead" && !controller.signal.aborted) {
          dispatch({
            type: "fail",
            message: "The forge lost its connection before finishing. Run it again.",
            key: nextKey(),
          });
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        dispatch({
          type: "fail",
          message:
            err instanceof Error ? err.message : "Lost contact with the forge.",
          key: nextKey(),
        });
      }
    },
    [nextKey, persistRun],
  );

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    dispatch({ type: "reset" });
  }, []);

  return { state, start, reset };
}

type StreamOutcome =
  | { kind: "complete" }
  | { kind: "handoff"; result: ForgeRunResult }
  | { kind: "dead" };

/**
 * Reads one SSE response to its end. Returns "handoff" when the server ends
 * the phase with a done/progress event (build phase must be chained),
 * "complete" on a terminal done/error, and "dead" when the stream closes
 * without either — a killed function or dropped connection.
 */
async function consumeStream(
  response: Response,
  controller: AbortController,
  onEvent: (event: ForgeEvent) => void,
): Promise<StreamOutcome> {
  if (!response.body) return { kind: "dead" };
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let handoff: ForgeRunResult | null = null;
  let sawTerminal = false;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";

    for (const frame of frames) {
      const line = frame.split("\n").find((l) => l.startsWith("data: "));
      if (!line) continue;
      const payload = line.slice(6);
      try {
        const event = JSON.parse(payload) as ForgeEvent;
        if (event.stage === "error") sawTerminal = true;
        if (event.stage === "done") {
          if (event.status === "complete") sawTerminal = true;
          else handoff = (event.data ?? null) as ForgeRunResult | null;
        }
        onEvent(event);
      } catch {
        // A malformed frame should never abort a live run.
      }
    }
    if (controller.signal.aborted) break;
  }

  if (sawTerminal) return { kind: "complete" };
  if (handoff) return { kind: "handoff", result: handoff };
  return { kind: "dead" };
}
