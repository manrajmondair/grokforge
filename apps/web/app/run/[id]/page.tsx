import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BuildGraphSection } from "@/components/BuildGraph";
import { loadRun } from "@/lib/runstore";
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

const VERDICT_LINE: Record<string, string> = {
  build: "Demand is real and the build is tractable. Ship the narrow version.",
  risky: "There is a there there, but the failure modes are load-bearing.",
  skip: "The evidence does not support building this.",
};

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

  return (
    <div className="mx-auto w-full max-w-6xl px-6 pb-28 pt-24">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="h-2 w-2 rounded-full" style={{ background: accent }} />
          <span className="label">Shared run</span>
        </div>
        <Link
          href="/"
          className="inline-flex h-9 items-center rounded-full border px-4 text-[14px] font-medium transition-colors hover:border-[color:var(--seam-lit)]"
          style={{ borderColor: "var(--line)", color: "var(--ink)" }}
        >
          Forge your own
        </Link>
      </div>

      {/* ---- verdict banner ---- */}
      <section
        className="anim-rise panel mt-8 overflow-hidden"
        style={{ borderColor: "var(--seam)" }}
      >
        <div className="h-[3px] w-full" style={{ background: accent }} />
        <div className="flex flex-wrap items-center gap-10 p-8">
          <div className="min-w-[260px] flex-1">
            <h1
              className="display text-[clamp(2.25rem,5vw,3.75rem)] font-medium leading-[1.0]"
              style={{ color: accent }}
            >
              {VERDICT_LABEL[validation.verdict]}
            </h1>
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
          <SectionHeading code="06">The concept film</SectionHeading>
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
          <SectionHeading code="06">The prototype</SectionHeading>
          <div className="mt-5">
            <RunPrototype
              prototype={prototype}
              title={spec?.name ?? extraction?.idea ?? "Prototype"}
            />
          </div>
        </section>
      ) : (
        <section className="anim-rise mt-16">
          <SectionHeading code="06">No prototype</SectionHeading>
          <div className="panel mt-4 p-6">
            <p className="text-[15px] leading-relaxed" style={{ color: "var(--ink-dim)" }}>
              {skipped
                ? "This run stopped before the build stage — the honest deliverable was the argument against building, not a demo."
                : "The verdict said build, but this run finished without a prototype. The analysis below is what it produced."}
            </p>
          </div>
        </section>
      )}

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

      {/* ---- reply ---- */}
      {reply?.text ? (
        <section className="mt-16">
          <SectionHeading code="07">The reply it shipped back</SectionHeading>
          <div className="panel mt-4 max-w-2xl p-6">
            <p className="whitespace-pre-line text-[15px] leading-relaxed">
              {reply.text}
            </p>
            <div className="rule my-5" />
            <span className="mono text-[12px]" style={{ color: "var(--ink-faint)" }}>
              {Array.from(reply.text).length} / 280
            </span>
          </div>
        </section>
      ) : null}

      {/* ---- source ---- */}
      <section className="mt-16">
        <SectionHeading code="01">Source post</SectionHeading>
        <div className="panel mt-4 max-w-2xl p-5">
          <PostCard post={post} compact />
        </div>
        {post.url ? (
          <a
            href={post.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-block text-[13px] transition-colors duration-150 hover:text-[color:var(--ink)]"
            style={{ color: "var(--ink-faint)" }}
          >
            View on X
          </a>
        ) : null}
      </section>

      <BuildGraphSection result={run} shareId={id} />
    </div>
  );
}
