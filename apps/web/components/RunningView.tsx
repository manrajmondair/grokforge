"use client";

import { useEffect, useRef } from "react";
import { STAGES } from "./stages";
import type { ForgeRunState } from "./useForgeRun";
import {
  MeterRow,
  PostCard,
  ScoreDial,
  SectionHeading,
  SignalCard,
  VERDICT_COLOR,
  VERDICT_LABEL,
} from "./parts";

function clock(at: number, base: number | null): string {
  const ms = base ? Math.max(0, at - base) : 0;
  const s = Math.floor(ms / 1000);
  return `T+${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function RunningView({ state }: { state: ForgeRunState }) {
  const feedRef = useRef<HTMLDivElement>(null);
  const lastKey = state.feed.length ? state.feed[state.feed.length - 1]!.key : 0;

  useEffect(() => {
    const el = feedRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lastKey]);

  const { validation } = state;

  return (
    <div className="mx-auto w-full max-w-6xl px-6 pb-24 pt-14">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span
            className="anim-pulse inline-block h-2.5 w-2.5 rounded-full"
            style={{ background: "var(--signal)" }}
          />
          <span className="label">Forge running</span>
        </div>
        <span
          className="mono truncate text-[11px]"
          style={{ color: "var(--ink-faint)" }}
        >
          {state.submittedUrl}
        </span>
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
        {/* ---- stage timeline ---- */}
        <div>
          <SectionHeading>Pipeline</SectionHeading>
          <ol className="mt-6">
            {STAGES.map((stage, i) => {
              const s = state.stages[stage.id];
              const color =
                s === "complete"
                  ? "var(--go)"
                  : s === "active"
                    ? "var(--signal)"
                    : "var(--seam-lit)";
              const last = i === STAGES.length - 1;
              return (
                <li key={stage.id} className="relative flex gap-4 pb-6">
                  {!last ? (
                    <span
                      className="absolute left-[7px] top-5 bottom-0 w-px"
                      style={{
                        background:
                          s === "complete" ? "var(--go)" : "var(--seam)",
                        opacity: s === "complete" ? 0.45 : 1,
                      }}
                    />
                  ) : null}

                  <span
                    className={`relative mt-1 h-[15px] w-[15px] shrink-0 rounded-full border-2 ${
                      s === "active" ? "anim-pulse" : ""
                    }`}
                    style={{
                      borderColor: color,
                      background:
                        s === "complete" ? "var(--go)" : "var(--void)",
                    }}
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span
                        className="mono text-[10px]"
                        style={{ color: "var(--ink-faint)" }}
                      >
                        {stage.code}
                      </span>
                      <span
                        className="text-[14px] font-semibold"
                        style={{
                          color:
                            s === "pending" ? "var(--ink-faint)" : "var(--ink)",
                        }}
                      >
                        {stage.title}
                      </span>
                      {s === "complete" ? (
                        <span
                          className="mono ml-auto text-[10px]"
                          style={{ color: "var(--go)" }}
                        >
                          OK
                        </span>
                      ) : null}
                    </div>
                    <p
                      className="mt-1 text-[12px] leading-snug"
                      style={{
                        color:
                          s === "pending" ? "var(--seam-lit)" : "var(--ink-faint)",
                      }}
                    >
                      {stage.blurb}
                    </p>
                    {s === "active" ? (
                      <div
                        className="sweep mt-3 h-[2px] w-full"
                        style={{ background: "var(--seam)" }}
                      />
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        {/* ---- live data + feed ---- */}
        <div className="flex flex-col gap-10">
          {state.post ? (
            <section className="anim-rise">
              <SectionHeading code="01">Source post</SectionHeading>
              <div className="panel mt-4 p-5">
                <PostCard post={state.post} />
              </div>
            </section>
          ) : null}

          {state.extraction ? (
            <section className="anim-rise">
              <SectionHeading code="02">Extracted idea</SectionHeading>
              <div className="panel mt-4 p-5">
                <p className="text-[17px] font-semibold leading-snug text-balance">
                  {state.extraction.idea}
                </p>
                <div className="rule my-4" />
                <dl className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <dt className="label">Problem</dt>
                    <dd
                      className="mt-1.5 text-[13px] leading-relaxed"
                      style={{ color: "var(--ink-dim)" }}
                    >
                      {state.extraction.problem}
                    </dd>
                  </div>
                  <div>
                    <dt className="label">Target user</dt>
                    <dd
                      className="mt-1.5 text-[13px] leading-relaxed"
                      style={{ color: "var(--ink-dim)" }}
                    >
                      {state.extraction.targetUser}
                    </dd>
                  </div>
                </dl>
                {state.extraction.searchQueries?.length ? (
                  <div className="mt-5 flex flex-wrap gap-2">
                    {state.extraction.searchQueries.map((q) => (
                      <span
                        key={q}
                        className="mono rounded-[2px] px-2.5 py-1.5 text-[11px]"
                        style={{
                          background: "var(--signal-soft)",
                          color: "var(--signal)",
                        }}
                      >
                        {q}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}

          {state.signals.length ? (
            <section className="anim-rise">
              <SectionHeading code="03">
                Demand signals · {state.signals.length} found
              </SectionHeading>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {state.signals.slice(0, 6).map((signal, i) => (
                  <SignalCard key={`${signal.post.id}-${i}`} signal={signal} />
                ))}
              </div>
            </section>
          ) : null}

          {validation ? (
            <section className="anim-rise">
              <SectionHeading code="04">Validation</SectionHeading>
              <div className="panel mt-4 flex flex-wrap items-center gap-8 p-6">
                <ScoreDial
                  score={validation.score}
                  color={VERDICT_COLOR[validation.verdict]}
                  size={112}
                  caption={VERDICT_LABEL[validation.verdict]}
                />
                <div className="min-w-[220px] flex-1 space-y-5">
                  <MeterRow
                    label="Demand"
                    value={validation.demand.score}
                    color="var(--signal)"
                  />
                  <MeterRow
                    label="Feasibility"
                    value={validation.feasibility.score}
                    color="var(--signal)"
                  />
                </div>
              </div>
            </section>
          ) : null}

          <section>
            <SectionHeading>Activity</SectionHeading>
            <div
              ref={feedRef}
              className="scroll-thin panel mt-4 max-h-64 overflow-y-auto p-4"
            >
              {state.feed.length === 0 ? (
                <p className="mono text-[12px]" style={{ color: "var(--ink-faint)" }}>
                  Awaiting first telemetry<span className="anim-blink">_</span>
                </p>
              ) : (
                <ul className="space-y-2">
                  {state.feed.map((line) => (
                    <li key={line.key} className="mono flex gap-3 text-[12px]">
                      <span
                        className="shrink-0"
                        style={{ color: "var(--seam-lit)" }}
                      >
                        {clock(line.at, state.startedAt)}
                      </span>
                      <span
                        className="shrink-0"
                        style={{
                          color:
                            line.stage === "error"
                              ? "var(--abort)"
                              : line.status === "complete"
                                ? "var(--go)"
                                : "var(--signal)",
                        }}
                      >
                        {line.status === "complete" ? "✓" : "›"}
                      </span>
                      <span style={{ color: "var(--ink-dim)" }}>{line.message}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
