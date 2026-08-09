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
      // Clipboard permission denied
    }
  }

  if (error && !validation) {
    return (
      <div className="mx-auto w-full max-w-2xl px-6 pb-24 pt-24">
        <div className="panel anim-rise p-8" style={{ borderColor: "rgba(255,59,59,0.2)" }}>
          <span className="label" style={{ color: "var(--abort)" }}>
            Run Aborted
          </span>
          <p className="mt-4 text-[16px] leading-relaxed">{error}</p>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center rounded-full font-medium transition-opacity duration-150 hover:opacity-85 mt-8 inline-flex h-9 items-center px-5 text-[13px]"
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
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ background: accent, boxShadow: `0 0 8px ${accent}` }}
          />
          <span className="label">Run Complete</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {state.shareId ? (
            <button
              type="button"
              onClick={copyShareLink}
              className="inline-flex h-9 items-center rounded-full border px-4 text-[13px] font-medium transition-colors duration-150 hover:border-[color:var(--seam-lit)]"
              style={{ borderColor: "var(--line)", color: "var(--ink)" }}
            >
              {copied ? "Copied" : "Copy share link"}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center rounded-full font-medium transition-opacity duration-150 hover:opacity-85 inline-flex h-9 items-center px-5 text-[13px]"
          >
            Forge another
          </button>
        </div>
      </div>

      {/* ---- verdict banner ---- */}
      <section className="anim-rise panel mt-8 overflow-hidden">
        <div className="h-[3px] w-full" style={{ background: accent }} />
        <div className="flex flex-wrap items-center gap-10 p-8">
          <ScoreDial score={validation.score} color={accent} size={140} />
          <div className="min-w-[260px] flex-1">
            <h2
              className="display text-[clamp(2.25rem,5vw,3.75rem)] leading-[1.0]"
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
                <span className="label">Working Name</span>
                <p className="mt-1.5 text-[24px] font-bold tracking-[-0.03em]">
                  {spec.name}
                </p>
                <p className="mt-1 text-[15px] leading-relaxed" style={{ color: "var(--ink-dim)" }}>
                  {spec.tagline}
                </p>
              </div>
            ) : extraction ? (
              <p className="mt-6 text-[18px] font-semibold leading-snug">
                {extraction.idea}
              </p>
            ) : null}
          </div>
          {heroImage ? (
            <div className="hidden shrink-0 sm:ml-auto sm:block">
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
          <SectionHeading code="06">The Prototype</SectionHeading>
          <div className="mt-5">
            <PrototypeFrame prototype={prototype} title={spec.name} />
          </div>
        </section>
      ) : skipped ? (
        <section className="anim-rise mt-16">
          <SectionHeading code="06">No Prototype</SectionHeading>
          <div className="panel mt-4 p-6">
            <p className="text-[15px] leading-relaxed" style={{ color: "var(--ink-dim)" }}>
              The forge stopped before the build stage. A verdict of{" "}
              <span style={{ color: accent }}>{validation.verdict}</span> means the honest
              deliverable is the argument against building, not a demo.
            </p>
          </div>
        </section>
      ) : (
        <section className="anim-rise mt-16">
          <SectionHeading code="06">No Prototype This Run</SectionHeading>
          <div className="panel mt-4 p-6">
            <p className="text-[15px] leading-relaxed" style={{ color: "var(--ink-dim)" }}>
              The verdict said build, but prototype generation missed on this
              attempt. The analysis and spec below stand — run it again.
            </p>
          </div>
        </section>
      )}

      {/* ---- analysis ---- */}
      <section className="mt-16 grid gap-10 lg:grid-cols-2">
        <div>
          <SectionHeading code="04">Demand</SectionHeading>
          <div className="panel mt-4 p-6">
            <MeterRow label="Demand Score" value={validation.demand.score} color="var(--signal)" />
            <p className="mt-5 text-[14px] leading-relaxed" style={{ color: "var(--ink-dim)" }}>
              {validation.demand.summary}
            </p>
          </div>
        </div>
        <div>
          <SectionHeading code="04">Feasibility</SectionHeading>
          <div className="panel mt-4 p-6">
            <MeterRow label="Feasibility Score" value={validation.feasibility.score} color="var(--signal)" />
            <p className="mt-5 text-[14px] leading-relaxed" style={{ color: "var(--ink-dim)" }}>
              {validation.feasibility.summary}
            </p>
            <p className="mt-4 text-[13px]" style={{ color: "var(--ink-dim)" }}>
              Weekend buildable:{" "}
              <span
                className="font-bold"
                style={{
                  color: validation.feasibility.weekendBuildable ? "var(--go)" : "var(--hold)",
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
              <li className="p-5 text-[15px]" style={{ color: "var(--ink-dim)" }}>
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
                    className="mono mt-[3px] shrink-0 text-[10px] font-bold uppercase tracking-[0.08em]"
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
          <SectionHeading>Build This First</SectionHeading>
          <div className="panel mt-4 p-6">
            <p className="text-[15px] leading-relaxed">{validation.mvpRecommendation}</p>
            {spec?.coreFeatures?.length ? (
              <>
                <div className="rule my-5" />
                <span className="label">Core Features</span>
                <ul className="mt-3 space-y-2">
                  {spec.coreFeatures.map((f, i) => (
                    <li
                      key={`${i}-${f.slice(0, 20)}`}
                      className="flex gap-3 text-[14px] leading-relaxed"
                      style={{ color: "var(--ink-dim)" }}
                    >
                      <span className="shrink-0" style={{ color: "var(--ink-dim)" }}>—</span>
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
          <SectionHeading code="07">Ship It Back</SectionHeading>
          <div className="mt-4 max-w-2xl">
            <ReplyComposer reply={reply} post={post} />
          </div>
        </section>
      ) : null}

      {/* ---- source ---- */}
      {post ? (
        <section className="mt-16">
          <SectionHeading code="01">Source Post</SectionHeading>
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
