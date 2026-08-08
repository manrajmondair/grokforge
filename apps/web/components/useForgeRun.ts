"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import type {
  BuildSpec,
  DemandSignal,
  ForgeEvent,
  ForgeRunResult,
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
  reply: ReplyDraft | null;
  result: ForgeRunResult | null;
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
  reply: null,
  result: null,
  error: null,
  startedAt: null,
  finishedAt: null,
};

type Action =
  | { type: "start"; url: string }
  | { type: "event"; event: ForgeEvent; key: number }
  | { type: "fail"; message: string; key: number }
  | { type: "reset" };

function asObject(data: unknown): Record<string, unknown> | null {
  return data && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null;
}

function applyStageData(state: ForgeRunState, event: ForgeEvent): ForgeRunState {
  if (event.status !== "complete" || event.data === undefined) return state;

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
      return { ...state, prototype: event.data as PrototypeArtifact };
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
  next[event.stage] = event.status === "complete" ? "complete" : "active";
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

      if (event.stage === "done") {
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

  const start = useCallback(
    async (url: string, options?: { replay?: boolean }) => {
      const target = url.trim();
      if (!target) return;
      const replay = options?.replay === true;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      dispatch({ type: "start", url: target });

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

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let sawTerminal = false;

        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const frames = buffer.split("\n\n");
          buffer = frames.pop() ?? "";

          for (const frame of frames) {
            const line = frame
              .split("\n")
              .find((l) => l.startsWith("data: "));
            if (!line) continue;
            const payload = line.slice(6);
            try {
              const event = JSON.parse(payload) as ForgeEvent;
              if (event.stage === "done" || event.stage === "error") {
                sawTerminal = true;
              }
              dispatch({ type: "event", event, key: nextKey() });
            } catch {
              // A malformed frame should never abort a live run.
            }
          }
        }

        // A stream that closes without done/error means the connection or the
        // server died mid-run — surface it instead of spinning forever.
        if (!sawTerminal && !controller.signal.aborted) {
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
    [nextKey],
  );

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    dispatch({ type: "reset" });
  }, []);

  return { state, start, reset };
}
