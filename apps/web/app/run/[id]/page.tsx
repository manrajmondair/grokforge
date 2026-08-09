import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BuildGraphSection } from "@/components/BuildGraph";
import { HandoffPanel } from "@/components/HandoffPanel";
import { loadRun } from "@/lib/runstore";
import { stripScores } from "@/lib/scrub-scores";
import { RunFilm } from "../RunFilm";
import { RunPrototype } from "../RunPrototype";
import {
  PostCard,
  SectionHeading,
  VERDICT_COLOR,
  VERDICT_LABEL,
} from "@/components/parts";

// Blob-backed and id-scoped: nothing to prerender, and a stored run never
// changes after it is written.
export const dynamic = "force-dynamic";

/**
 * generateMetadata and the page body both need the run. `cache` collapses them
 * into one storage round-trip per request.
 */
const getRun = cache(loadRun);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const run = await getRun(id);
  if (!run) return { title: "Run not found — Grok Forge" };

  const name = run.spec?.name ?? run.extraction?.idea ?? "Forged run";
  return {
    title: `${name} — forged from @${run.post.authorUsername}`,
    description: run.spec?.tagline ?? run.validation.demand?.summary ?? undefined,
  };
}

export default async function RunPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const run = await getRun(id);
  if (!run) notFound();

  const { post, extraction, validation, spec, prototype, reply, heroImage, media } = run;
  const accent = VERDICT_COLOR[validation.verdict];
  const skipped = validation.verdict === "skip";
  // Runs stored before scores left the product still carry one in their reply.
  // The character count is taken from the scrubbed text on purpose: it labels
  // what the panel is showing, not what a months-old blob happens to hold.
  const replyText = reply?.text ? stripScores(reply.text) : "";

  return (
    <div className="mx-auto w-full max-w-6xl px-6 pb-28 pt-24">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ background: accent, boxShadow: `0 0 8px ${accent}` }}
          />
          <span className="label">Shared Run</span>
        </div>
        <Link
          href="/"
          className="inline-flex h-9 items-center rounded-full px-5 text-[13px] font-medium transition-opacity duration-150 hover:opacity-85"
          style={{ background: "var(--ink)", color: "var(--void)" }}
        >
          Forge your own
        </Link>
      </div>

      {/* ---- verdict banner ---- */}
      <section className="anim-rise panel mt-8 overflow-hidden">
        <div className="h-[3px] w-full" style={{ background: accent }} />
        <div className="flex flex-wrap items-center gap-10 p-8">
          <div className="min-w-[260px] flex-1">
            <h1
              className="display text-[clamp(2.25rem,5vw,3.75rem)] leading-[1.0]"
              style={{ color: accent }}
            >
              {VERDICT_LABEL[validation.verdict]}
            </h1>
            {spec ? (
              <div className="mt-6">
                <span className="label">Working Name</span>
                <p className="mt-1.5 text-[24px] font-bold tracking-[-0.03em]">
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
              <p className="mt-6 text-[18px] font-semibold leading-snug">
                {extraction.idea}
              </p>
            ) : null}
          </div>
          {heroImage?.dataUri ? (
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

      {/* ---- deliverable ---- */}
      {media?.kind === "video" && media.url ? (
        <section className="anim-rise mt-16">
          <SectionHeading code="06">The Concept Film</SectionHeading>
          <div className="mt-5">
            <RunFilm
              url={media.url}
              title={spec?.name ?? extraction?.idea ?? "Concept film"}
              durationSec={media.durationSec ?? null}
            />
          </div>
        </section>
      ) : prototype ? (
        <section className="anim-rise mt-16">
          <SectionHeading code="06">The Prototype</SectionHeading>
          <div className="mt-5">
            <RunPrototype
              prototype={prototype}
              title={spec?.name ?? extraction?.idea ?? "Prototype"}
            />
          </div>
        </section>
      ) : (
        <section className="anim-rise mt-16">
          <SectionHeading code="06">No Prototype</SectionHeading>
          <div className="panel mt-4 p-6">
            <p className="text-[15px] leading-relaxed" style={{ color: "var(--ink-dim)" }}>
              {skipped
                ? "The forge stopped before building. The analysis below is the output."
                : "Verdict said build, but no prototype was generated this run."}
            </p>
          </div>
        </section>
      )}

      <HandoffPanel
        name={spec?.name ?? extraction?.idea ?? "Forge build"}
        prototype={prototype}
        mediaUrl={media?.kind === "video" ? media.url : null}
      />

      {/* ---- analysis ---- */}
      <section className="mt-16 grid gap-10 lg:grid-cols-2">
        <div>
          <SectionHeading code="04">Demand</SectionHeading>
          <div className="panel mt-4 p-6">
            <p className="text-[14px] leading-relaxed" style={{ color: "var(--ink-dim)" }}>
              {validation.demand.summary}
            </p>
          </div>
        </div>

        <div>
          <SectionHeading code="04">Feasibility</SectionHeading>
          <div className="panel mt-4 p-6">
            <p className="text-[14px] leading-relaxed" style={{ color: "var(--ink-dim)" }}>
              {validation.feasibility.summary}
            </p>
            <p className="mt-4 text-[13px]" style={{ color: "var(--ink-dim)" }}>
              Weekend buildable:{" "}
              <span
                className="font-bold"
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

      {/* ---- reply ---- */}
      {replyText ? (
        <section className="mt-16">
          <SectionHeading code="07">The Reply It Shipped Back</SectionHeading>
          <div className="panel mt-4 max-w-2xl p-6">
            <p className="whitespace-pre-line text-[15px] leading-relaxed">
              {replyText}
            </p>
            <div className="rule my-5" />
            <span
              className="mono text-[10px] uppercase tracking-[0.08em]"
              style={{ color: "var(--ink-whisper)" }}
            >
              {Array.from(replyText).length} / 280
            </span>
          </div>
        </section>
      ) : null}

      {/* ---- source ---- */}
      <section className="mt-16">
        <SectionHeading code="01">Source Post</SectionHeading>
        <div className="panel mt-4 max-w-2xl p-5">
          <PostCard post={post} compact />
        </div>
        {post.url ? (
          <a
            href={post.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-block text-[13px] transition-colors duration-150 hover:text-[color:var(--ink)]"
            style={{ color: "var(--ink-dim)" }}
          >
            View on X →
          </a>
        ) : null}
      </section>

      <BuildGraphSection result={run} shareId={id} />
    </div>
  );
}
