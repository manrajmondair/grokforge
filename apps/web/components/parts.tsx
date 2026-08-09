"use client";

import type { DemandSignal, ValidationReport, XPost } from "@forge/artifact-schema";
import { compactNumber, initialsOf } from "./demo-posts";

export type Verdict = ValidationReport["verdict"];

export const VERDICT_COLOR: Record<Verdict, string> = {
  build: "var(--go)",
  risky: "var(--xai-orange)",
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
          className="mono flex h-6 w-6 items-center justify-center rounded text-[10px] font-bold"
          style={{
            background: "var(--xai-orange-wash)",
            color: "var(--xai-orange)",
            border: "1px solid rgba(255,107,53,0.15)",
          }}
        >
          {code}
        </span>
      ) : (
        <span
          className="h-1.5 w-1.5 rounded-full"
          style={{ background: "var(--xai-orange)" }}
        />
      )}
      <span className="label">{children}</span>
      <div className="rule flex-1" />
    </div>
  );
}

export function PostCard({ post, compact }: { post: XPost; compact?: boolean }) {
  return (
    <div className="flex items-start gap-3">
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[12px] font-bold"
        style={{
          background: "var(--xai-orange-wash)",
          border: "1px solid rgba(255,107,53,0.15)",
          color: "var(--xai-orange)",
        }}
      >
        {initialsOf(post.authorName)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-[14px] font-semibold">{post.authorName}</span>
          <span className="text-[14px]" style={{ color: "var(--ink-dim)" }}>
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
          className="mono mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[10px] uppercase tracking-[0.08em]"
          style={{ color: "var(--ink-whisper)" }}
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

export function ScoreDial({
  score,
  color,
  size = 132,
  caption,
}: {
  score: number;
  color: string;
  size?: number;
  caption?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const stroke = 5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--seam)"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="butt"
            strokeDasharray={`${(c * clamped) / 100} ${c}`}
            style={{
              transition: "stroke-dasharray 900ms cubic-bezier(0.16,1,0.3,1)",
              filter: `drop-shadow(0 0 6px ${color})`,
            }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className="mono font-bold leading-none"
            style={{
              fontSize: size * 0.32,
              letterSpacing: "-0.02em",
              color: "var(--ink)",
            }}
          >
            {clamped}
          </span>
          <span
            className="mono mt-1 text-[11px] uppercase tracking-[0.08em]"
            style={{ color: "var(--ink-whisper)" }}
          >
            / 100
          </span>
        </div>
      </div>
      {caption ? (
        <span className="mono text-[11px] font-medium uppercase tracking-[0.08em]" style={{ color }}>
          {caption}
        </span>
      ) : null}
    </div>
  );
}

export function MeterRow({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="label">{label}</span>
        <span className="mono text-[13px] font-bold" style={{ color }}>
          {clamped}
        </span>
      </div>
      <div
        className="mt-2 h-1.5 w-full overflow-hidden rounded-full"
        style={{ background: "var(--seam)" }}
      >
        <div
          className="h-full rounded-full"
          style={{
            width: `${clamped}%`,
            background: color,
            boxShadow: `0 0 8px ${color}`,
            transition: "width 900ms cubic-bezier(0.16,1,0.3,1)",
          }}
        />
      </div>
    </div>
  );
}

export function SignalCard({ signal }: { signal: DemandSignal }) {
  const { post } = signal;
  return (
    <article className="panel-xai anim-rise p-5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="truncate text-[14px] font-semibold" style={{ color: "var(--ink-dim)" }}>
          @{post.authorUsername}
        </span>
        <span className="mono shrink-0 text-[10px] uppercase tracking-[0.08em]" style={{ color: "var(--ink-whisper)" }}>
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
          className="mt-3 border-l-2 pl-3 text-[13px] leading-relaxed"
          style={{ borderColor: "var(--xai-orange)", color: "var(--ink-dim)" }}
        >
          {signal.relevance}
        </p>
      ) : null}
    </article>
  );
}
