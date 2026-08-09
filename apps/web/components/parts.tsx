"use client";

import type { DemandSignal, ValidationReport, XPost } from "@forge/artifact-schema";
import { compactNumber, initialsOf } from "./demo-posts";

export type Verdict = ValidationReport["verdict"];

export const VERDICT_COLOR: Record<Verdict, string> = {
  build: "var(--go)",
  risky: "var(--hold)",
  skip: "var(--abort)",
};

export const VERDICT_LABEL: Record<Verdict, string> = {
  build: "Build it",
  risky: "Risky",
  skip: "Skip it",
};

export function SectionHeading({
  code,
  children,
}: {
  code?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-4">
      {code ? (
        <span
          className="mono text-[11px]"
          style={{ color: "var(--ink-whisper)" }}
        >
          {code}
        </span>
      ) : null}
      <span className="label">{children}</span>
      <div className="rule flex-1" />
    </div>
  );
}

export function PostCard({ post, compact }: { post: XPost; compact?: boolean }) {
  return (
    <div className="flex items-start gap-3">
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[13px] font-medium"
        style={{
          background: "var(--panel)",
          border: "1px solid var(--seam)",
          color: "var(--ink-dim)",
        }}
      >
        {initialsOf(post.authorName)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-[14px] font-medium">{post.authorName}</span>
          <span className="text-[14px]" style={{ color: "var(--ink-faint)" }}>
            @{post.authorUsername}
          </span>
        </div>
        <p
          className={`mt-2 whitespace-pre-line leading-relaxed ${
            compact ? "text-[13px]" : "text-[15px]"
          }`}
          style={{ color: "var(--ink)" }}
        >
          {post.text}
        </p>
        <div
          className="mono mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[12px]"
          style={{ color: "var(--ink-faint)" }}
        >
          <span>{compactNumber(post.metrics.likes)} likes</span>
          <span>{compactNumber(post.metrics.replies)} replies</span>
          <span>{compactNumber(post.metrics.reposts)} reposts</span>
          <span>{compactNumber(post.metrics.impressions)} views</span>
        </div>
      </div>
    </div>
  );
}

/**
 * The verdict, stated. It is the whole call — there is no figure behind it to
 * reveal, so the badge carries the word in its own color and nothing else.
 */
export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  const color = VERDICT_COLOR[verdict];
  return (
    <div
      className="flex shrink-0 items-center gap-3 rounded-full border px-5 py-2.5"
      style={{ borderColor: color }}
    >
      <span
        aria-hidden
        className="h-2 w-2 shrink-0 rounded-full"
        style={{ background: color }}
      />
      <span
        className="display text-[22px] font-medium leading-none"
        style={{ color }}
      >
        {VERDICT_LABEL[verdict]}
      </span>
    </div>
  );
}

export function SignalCard({ signal }: { signal: DemandSignal }) {
  const { post } = signal;
  return (
    <article className="panel anim-rise p-5">
      <div className="flex items-baseline justify-between gap-3">
        <span
          className="truncate text-[14px] font-medium"
          style={{ color: "var(--ink-dim)" }}
        >
          @{post.authorUsername}
        </span>
        <span
          className="mono shrink-0 text-[12px]"
          style={{ color: "var(--ink-faint)" }}
        >
          {compactNumber(post.metrics.likes)} likes
        </span>
      </div>
      <p
        className="mt-2 line-clamp-4 whitespace-pre-line text-[14px] leading-relaxed"
        style={{ color: "var(--ink)" }}
      >
        {post.text}
      </p>
      {signal.relevance ? (
        <p
          className="mt-3 border-l pl-3 text-[13px] leading-relaxed"
          style={{ borderColor: "var(--seam)", color: "var(--ink-faint)" }}
        >
          {signal.relevance}
        </p>
      ) : null}
    </article>
  );
}
