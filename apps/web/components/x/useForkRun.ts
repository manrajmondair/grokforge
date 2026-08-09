"use client";

// Forking a build. `POST /api/forge {phase:"fork", result, instruction}` streams
// the same SSE grammar the build phase does — build_spec, generate_prototype,
// draft_reply, done — so a fork is rendered by exactly the components a first
// build is: a run strip while it is live, a rich card once it lands.
//
// The analysis half of the pipeline is inherited, not re-run: a fork starts with
// fetch/extract/search/validate already complete and the parent's post, idea and
// verdict already in state, which is both true and what makes the shared
// `RunStrip` read 4/7 rather than 0/7 on its first frame.

import { useCallback, useEffect, useRef, useState } from "react";
import type { ForgeEvent, ForgeRunResult } from "@forge/artifact-schema";
import { STAGE_ORDER, isRunStage, type RunStageId, type StageState } from "@/components/stages";
import type { ForgeRunState } from "@/components/useForgeRun";
import { fromRunState, type ForgeReply } from "./x-data";

/** One fork of one build, live or finished. */
export interface ForkThread {
  /** parent post id + instruction — re-forking the same way replaces the thread */
  key: string;
  parentId: string;
  parentName: string;
  instruction: string;
  /** 2 for the first fork of a build, then 3, 4… */
  version: number;
  state: ForgeRunState;
  reply: ForgeReply | null;
  error: string | null;
}

const INHERITED: RunStageId[] = [
  "fetch_post",
  "extract_idea",
  "search_demand",
  "validate",
];

function forkStages(): Record<RunStageId, StageState> {
  const out = {} as Record<RunStageId, StageState>;
  for (const id of STAGE_ORDER) {
    out[id] = INHERITED.includes(id) ? "complete" : "pending";
  }
  return out;
}

function seedState(base: ForgeRunResult): ForgeRunState {
  return {
    phase: "running",
    submittedUrl: base.post.url,
    feed: [],
    stages: forkStages(),
    post: base.post,
    extraction: base.extraction,
    signals: base.validation?.demand?.signals ?? [],
    validation: base.validation,
    spec: base.spec,
    prototype: null,
    heroImage: null,
    reply: null,
    result: null,
    shareId: null,
    error: null,
    startedAt: Date.now(),
    finishedAt: null,
  };
}

function asObject(data: unknown): Record<string, unknown> | null {
  return data && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null;
}

function advance(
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
  for (let i = 0; i < index; i += 1) {
    const id = STAGE_ORDER[i]!;
    if (next[id] !== "complete") next[id] = "complete";
  }
  next[event.stage] =
    event.status === "complete" || next[event.stage] === "complete"
      ? "complete"
      : "active";
  return next;
}

/** Fold one SSE frame into a fork's run state. */
function apply(state: ForgeRunState, event: ForgeEvent, key: number): ForgeRunState {
  if (event.stage === "error") {
    return {
      ...state,
      phase: "result",
      error: event.message || "The fork failed.",
      finishedAt: Date.now(),
      feed: [
        ...state.feed,
        { key, stage: "error", status: event.status, message: event.message, at: Date.now() },
      ],
    };
  }

  let next = state;
  if (event.data !== undefined) {
    if (event.stage === "generate_prototype" && event.status === "progress") {
      const hero = asObject(asObject(event.data)?.heroImage);
      if (hero && typeof hero.dataUri === "string" && hero.dataUri) {
        next = { ...next, heroImage: { dataUri: hero.dataUri } };
      }
    } else if (event.status === "complete") {
      switch (event.stage) {
        case "build_spec":
          next = { ...next, spec: event.data as ForgeRunState["spec"] };
          break;
        case "generate_prototype":
          next = { ...next, prototype: event.data as ForgeRunState["prototype"] };
          break;
        case "draft_reply":
          next = { ...next, reply: event.data as ForgeRunState["reply"] };
          break;
        case "done": {
          const result = event.data as ForgeRunResult;
          next = {
            ...next,
            result,
            post: result.post ?? next.post,
            extraction: result.extraction ?? next.extraction,
            validation: result.validation ?? next.validation,
            spec: result.spec ?? next.spec,
            prototype: result.prototype ?? next.prototype,
            heroImage: result.heroImage ?? next.heroImage,
            reply: result.reply ?? next.reply,
          };
          break;
        }
        default:
          break;
      }
    }
  }

  next = {
    ...next,
    stages: advance(next.stages, event),
    feed: event.message
      ? [
          ...next.feed,
          {
            key,
            stage: event.stage,
            status: event.status,
            message: event.message,
            at: Date.now(),
          },
        ]
      : next.feed,
  };

  if (event.stage === "done" && event.status === "complete") {
    return { ...next, phase: "result", finishedAt: Date.now() };
  }
  return next;
}

const LOST = "The fork lost its connection before finishing. Try it again.";

export function useForkRun() {
  const [forks, setForks] = useState<ForkThread[]>([]);
  const keyRef = useRef(0);
  const running = useRef<Map<string, AbortController>>(new Map());

  useEffect(() => {
    const live = running.current;
    return () => {
      for (const controller of live.values()) controller.abort();
      live.clear();
    };
  }, []);

  const patch = useCallback(
    (key: string, fn: (thread: ForkThread) => ForkThread) => {
      setForks((prev) =>
        prev.map((thread) => (thread.key === key ? fn(thread) : thread)),
      );
    },
    [],
  );

  const start = useCallback(
    async (
      parent: { postId: string; name: string; version: number },
      base: ForgeRunResult,
      rawInstruction: string,
    ) => {
      const instruction = rawInstruction.trim();
      if (instruction.length < 3) return;

      const key = `${parent.postId}::${instruction}`;
      running.current.get(key)?.abort();
      const controller = new AbortController();
      running.current.set(key, controller);

      const fresh: ForkThread = {
        key,
        parentId: parent.postId,
        parentName: parent.name,
        instruction,
        version: parent.version,
        state: seedState(base),
        reply: null,
        error: null,
      };
      setForks((prev) => {
        const without = prev.filter((thread) => thread.key !== key);
        return [...without, fresh];
      });

      const onEvent = (event: ForgeEvent) => {
        keyRef.current += 1;
        const at = keyRef.current;
        patch(key, (thread) => {
          const state = apply(thread.state, event, at);
          return {
            ...thread,
            state,
            error: state.error,
            reply:
              state.phase === "result" && !state.error
                ? fromRunState(state, { version: thread.version, instruction })
                : thread.reply,
          };
        });
      };

      try {
        const response = await fetch("/api/forge", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phase: "fork", result: base, instruction }),
          signal: controller.signal,
        });

        if (!response.ok || !response.body) {
          let detail = "";
          try {
            const body = (await response.json()) as { error?: unknown };
            if (typeof body?.error === "string") detail = body.error;
          } catch {
            // A non-JSON failure body tells us nothing worth surfacing.
          }
          throw new Error(
            detail || `The fork endpoint returned ${response.status}.`.trim(),
          );
        }

        const finished = await consume(response, controller, onEvent);
        if (!finished && !controller.signal.aborted) {
          patch(key, (thread) => ({
            ...thread,
            error: LOST,
            state: { ...thread.state, phase: "result", error: LOST },
          }));
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        const message =
          err instanceof Error ? err.message : "Lost contact with the forge.";
        patch(key, (thread) => ({
          ...thread,
          error: message,
          state: { ...thread.state, phase: "result", error: message },
        }));
      } finally {
        if (running.current.get(key) === controller) running.current.delete(key);
      }
    },
    [patch],
  );

  return { forks, startFork: start };
}

/** Reads one SSE response to its end. False when it closed without a terminal. */
async function consume(
  response: Response,
  controller: AbortController,
  onEvent: (event: ForgeEvent) => void,
): Promise<boolean> {
  if (!response.body) return false;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let terminal = false;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";

    for (const frame of frames) {
      const line = frame.split("\n").find((l) => l.startsWith("data: "));
      if (!line) continue;
      try {
        const event = JSON.parse(line.slice(6)) as ForgeEvent;
        if (
          event.stage === "error" ||
          (event.stage === "done" && event.status === "complete")
        ) {
          terminal = true;
        }
        onEvent(event);
      } catch {
        // A malformed frame should never abort a live fork.
      }
    }
    if (controller.signal.aborted) break;
  }

  return terminal;
}
