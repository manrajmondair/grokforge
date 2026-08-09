"use client";

import { useEffect, useState } from "react";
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
import dynamic from "next/dynamic";

// PrototypeFrame drags the inlined Tailwind runtime (~400KB) with it — keep
// that out of the landing bundle; it only matters once a run has a prototype.
const PrototypeFrame = dynamic(
  () => import("./PrototypeFrame").then((m) => m.PrototypeFrame),
  { ssr: false },
);
import { ReplyComposer } from "./ReplyComposer";

const VERDICT_LINE: Record<string, string> = {
  build: "Demand is real and the build is tractable. Ship the narrow version.",
  risky: "There is a there there, but the failure modes below are load-bearing.",
  skip: "The evidence does not support building this. Here is the case against.",
};

export function ResultView({
  state,
  onReset,
}: {
  state: ForgeRunState;
  onReset: () => void;
}) {
  const { validation, spec, prototype, reply, post, extraction, heroImage, error } =
    state;
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(t);
  }, [copied]);

  async function copyShareLink() {
    if (!state.shareId) return;
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/run/${state.shareId}`,
      );
      setCopied(true);
    } catch {
      // Clipboard permission denied — the link is still reachable from the URL.
    }
  }

  if (error && !validation) {
    return (
      <div className="mx-auto w-full max-w-2xl px-6 pb-24 pt-24">
        <div className="panel anim-rise p-8">
          <span className="label" style={{ color: "var(--abort)" }}>
            Run aborted
          </span>
          <p className="mt-4 text-[16px] leading-relaxed">{error}</p>
          <button
            type="button"
            onClick={onReset}
            className="mt-8 inline-flex h-9 items-center rounded-full px-4 text-[14px] font-medium transition-opacity hover:opacity-85"
            style={{ background: "var(--ink)", color: "#0a0a0a" }}
          >
            Start over
          </button>
        </div>
      </div>
    );
  }

  if (!validation) return null;

  const accent = VERDICT_COLOR[validation.verdict];
  const skipped = validation.verdict === "skip";

  return (
    <div className="mx-auto w-full max-w-6xl px-6 pb-28 pt-24">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="h-2 w-2 rounded-full" style={{ background: accent }} />
          <span className="label">Run complete</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {state.shareId ? (
            <button
              type="button"
              onClick={copyShareLink}
              className="inline-flex h-9 items-center rounded-full px-4 text-[14px] font-medium transition-colors hover:text-[color:var(--ink)]"
              style={{ color: copied ? "var(--ink)" : "var(--ink-dim)" }}
            >
              {copied ? "Copied" : "Copy share link"}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onReset}
            className="inline-flex h-9 items-center rounded-full border px-4 text-[14px] font-medium transition-colors hover:border-[color:var(--seam-lit)]"
            style={{ borderColor: "var(--line)", color: "var(--ink)" }}
          >
            Forge another
          </button>
        </div>
      </div>

      {/* ---- verdict banner ---- */}
      <section
        className="anim-rise panel mt-8 overflow-hidden"
        style={{ borderColor: "var(--seam)" }}
      >
        <div className="h-[3px] w-full" style={{ background: accent }} />
        <div className="flex flex-wrap items-center gap-10 p-8">
          <ScoreDial score={validation.score} color={accent} size={140} />
          <div className="min-w-[260px] flex-1">
            <h2
              className="display text-[clamp(2.25rem,5vw,3.75rem)] font-medium leading-[1.0]"
              style={{ color: accent }}
            >
              {VERDICT_LABEL[validation.verdict]}
            </h2>
            <p
              className="mt-4 max-w-lg text-balance text-[16px] leading-relaxed"
              style={{ color: "var(--ink-dim)" }}
            >
              {VERDICT_LINE[validation.verdict]}
            </p>
            {spec ? (
              <div className="mt-6">
                <span className="label">Working name</span>
                <p className="mt-1.5 text-[24px] font-medium tracking-[-0.025em]">
                  {spec.name}
                </p>
                <p
                  className="mt-1 text-[15px] leading-relaxed"
                  style={{ color: "var(--ink-dim)" }}
                >
                  {spec.tagline}
                </p>
              </div>
            ) : extraction ? (
              <p className="mt-6 text-[18px] font-medium leading-snug">
                {extraction.idea}
              </p>
            ) : null}
          </div>
          {heroImage ? (
            <div className="hidden shrink-0 sm:ml-auto sm:block">
              {/* data: URI — next/image would only add a loader round-trip. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={heroImage.dataUri}
                alt={spec?.name ?? extraction?.idea ?? "Product hero"}
                className="max-h-[140px] w-auto max-w-[240px] rounded-[12px] object-cover"
                style={{ border: "1px solid var(--seam)" }}
              />
            </div>
          ) : null}
        </div>
      </section>

      {/* ---- prototype ---- */}
      {prototype && spec ? (
        <section className="anim-rise mt-16">
          <SectionHeading code="06">The prototype</SectionHeading>
          <div className="mt-5">
            <PrototypeFrame prototype={prototype} title={spec.name} />
          </div>
        </section>
      ) : skipped ? (
        <section className="anim-rise mt-16">
          <SectionHeading code="06">No prototype</SectionHeading>
          <div className="panel mt-4 p-6">
            <p className="text-[15px] leading-relaxed" style={{ color: "var(--ink-dim)" }}>
              The forge stopped before the build stage. A verdict of{" "}
              <span style={{ color: accent }}>skip</span> means the honest
              deliverable is the argument against building, not a demo. The
              analysis below is the product.
            </p>
          </div>
        </section>
      ) : (
        <section className="anim-rise mt-16">
          <SectionHeading code="06">No prototype this run</SectionHeading>
          <div className="panel mt-4 p-6">
            <p className="text-[15px] leading-relaxed" style={{ color: "var(--ink-dim)" }}>
              The verdict said build, but prototype generation missed on this
              attempt. The analysis and spec below stand — run it again for
              another shot at the build.
            </p>
          </div>
        </section>
      )}

      {/* ---- analysis ---- */}
      <section className="mt-16 grid gap-10 lg:grid-cols-2">
        <div>
          <SectionHeading code="04">Demand</SectionHeading>
          <div className="panel mt-4 p-6">
            <MeterRow label="Demand score" value={validation.demand.score} color={accent} />
            <p
              className="mt-5 text-[14px] leading-relaxed"
              style={{ color: "var(--ink-dim)" }}
            >
              {validation.demand.summary}
            </p>
          </div>
        </div>

        <div>
          <SectionHeading code="04">Feasibility</SectionHeading>
          <div className="panel mt-4 p-6">
            <MeterRow
              label="Feasibility score"
              value={validation.feasibility.score}
              color={accent}
            />
            <p
              className="mt-5 text-[14px] leading-relaxed"
              style={{ color: "var(--ink-dim)" }}
            >
              {validation.feasibility.summary}
            </p>
            <p className="mt-4 text-[13px]" style={{ color: "var(--ink-faint)" }}>
              Weekend buildable:{" "}
              <span
                className="font-medium"
                style={{
                  color: validation.feasibility.weekendBuildable
                    ? "var(--go)"
                    : "var(--hold)",
                }}
              >
                {validation.feasibility.weekendBuildable ? "Yes" : "No"}
              </span>
            </p>
          </div>
        </div>
      </section>

      {/* ---- risks + mvp ---- */}
      <section className="mt-16 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
        <div>
          <SectionHeading>Risks, worst first</SectionHeading>
          <ol className="panel mt-4 divide-y" style={{ borderColor: "var(--seam)" }}>
            {validation.risks.length === 0 ? (
              <li className="p-5 text-[15px]" style={{ color: "var(--ink-faint)" }}>
                No blocking risks identified.
              </li>
            ) : (
              validation.risks.map((risk, i) => (
                <li
                  key={`${i}-${risk.slice(0, 24)}`}
                  className="flex gap-4 p-5"
                  style={{ borderColor: "var(--seam)" }}
                >
                  <span
                    className="mono mt-[3px] shrink-0 text-[11px] font-medium"
                    style={{
                      color: i === 0 ? "var(--abort)" : "var(--ink-whisper)",
                    }}
                  >
                    R{String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="text-[15px] leading-relaxed" style={{ color: "var(--ink-dim)" }}>
                    {risk}
                  </span>
                </li>
              ))
            )}
          </ol>
        </div>

        <div>
          <SectionHeading>Build this first</SectionHeading>
          <div className="panel mt-4 p-6">
            <p className="text-[15px] leading-relaxed">
              {validation.mvpRecommendation}
            </p>
            {spec?.coreFeatures?.length ? (
              <>
                <div className="rule my-5" />
                <span className="label">Core features</span>
                <ul className="mt-3 space-y-2">
                  {spec.coreFeatures.map((f, i) => (
                    <li
                      key={`${i}-${f.slice(0, 20)}`}
                      className="flex gap-3 text-[14px] leading-relaxed"
                      style={{ color: "var(--ink-dim)" }}
                    >
                      <span
                        className="shrink-0"
                        style={{ color: "var(--ink-whisper)" }}
                      >
                        —
                      </span>
                      {f}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </div>
        </div>
      </section>

      {/* ---- evidence ---- */}
      {validation.demand.signals?.length ? (
        <section className="mt-16">
          <SectionHeading code="03">
            Evidence · {validation.demand.signals.length} posts
          </SectionHeading>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {validation.demand.signals.map((signal, i) => (
              <SignalCard key={`${signal.post.id}-${i}`} signal={signal} />
            ))}
          </div>
        </section>
      ) : null}

      {/* ---- reply ---- */}
      {reply ? (
        <section className="mt-16">
          <SectionHeading code="07">Ship it back</SectionHeading>
          <div className="mt-4 max-w-2xl">
            <ReplyComposer reply={reply} post={post} />
          </div>
        </section>
      ) : null}

      {/* ---- source ---- */}
      {post ? (
        <section className="mt-16">
          <SectionHeading code="01">Source post</SectionHeading>
          <div className="panel mt-4 max-w-2xl p-5">
            <PostCard post={post} compact />
          </div>
        </section>
      ) : null}

      {error ? (
        <p className="mono mt-12 text-[12px]" style={{ color: "var(--abort)" }}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
