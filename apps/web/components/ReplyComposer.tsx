"use client";

import { useEffect, useState } from "react";
import type { ReplyDraft, XPost } from "@forge/artifact-schema";
import { initialsOf } from "./demo-posts";

const LIMIT = 280;

export function ReplyComposer({
  reply,
  post,
}: {
  reply: ReplyDraft;
  post: XPost | null;
}) {
  const [text, setText] = useState(reply.text);
  const [copied, setCopied] = useState(false);

  useEffect(() => setText(reply.text), [reply.text]);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(t);
  }, [copied]);

  const glyphs = Array.from(text).length;
  const remaining = LIMIT - glyphs;
  const over = remaining < 0;
  const ratio = Math.min(1, glyphs / LIMIT);
  const ringColor = over
    ? "var(--abort)"
    : remaining <= 20
      ? "var(--hold)"
      : "var(--signal)";

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="panel p-5">
      {post ? (
        <div className="flex gap-3 pb-4">
          <div className="flex flex-col items-center">
            <span
              className="mono flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
              style={{
                background: "var(--panel)",
                border: "1px solid var(--seam-lit)",
                color: "var(--ink-faint)",
              }}
            >
              {initialsOf(post.authorName)}
            </span>
            <span
              className="mt-2 w-px flex-1"
              style={{ background: "var(--seam)" }}
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-[13px] font-semibold" style={{ color: "var(--ink-dim)" }}>
                {post.authorName}
              </span>
              <span className="mono text-[12px]" style={{ color: "var(--ink-faint)" }}>
                @{post.authorUsername}
              </span>
            </div>
            <p
              className="mt-1 line-clamp-3 whitespace-pre-line text-[13px] leading-relaxed"
              style={{ color: "var(--ink-faint)" }}
            >
              {post.text}
            </p>
          </div>
        </div>
      ) : null}

      <div className="flex gap-3">
        <span
          className="mono flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
          style={{ background: "var(--signal)", color: "#0a0a0a" }}
        >
          GF
        </span>
        <div className="min-w-0 flex-1">
          <span className="label">Replying to @{post?.authorUsername ?? "author"}</span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            spellCheck={false}
            aria-label="Reply draft"
            className="scroll-thin mt-2 w-full resize-none bg-transparent text-[15px] leading-relaxed outline-none"
            style={{ color: "var(--ink)" }}
          />
        </div>
      </div>

      <div
        className="mt-4 flex items-center justify-between gap-4 border-t pt-4"
        style={{ borderColor: "var(--seam)" }}
      >
        <div className="flex items-center gap-3">
          <svg width="26" height="26" viewBox="0 0 26 26" className="-rotate-90">
            <circle cx="13" cy="13" r="10" fill="none" stroke="var(--seam)" strokeWidth="2.5" />
            <circle
              cx="13"
              cy="13"
              r="10"
              fill="none"
              stroke={ringColor}
              strokeWidth="2.5"
              strokeDasharray={`${2 * Math.PI * 10 * ratio} ${2 * Math.PI * 10}`}
              style={{ transition: "stroke-dasharray 200ms linear" }}
            />
          </svg>
          <span
            className="mono text-[12px]"
            style={{ color: over ? "var(--abort)" : "var(--ink-faint)" }}
          >
            {remaining} left
          </span>
        </div>

        <button
          type="button"
          onClick={copy}
          className="mono rounded-full px-6 py-2.5 text-[11px] font-bold uppercase tracking-[0.16em] transition-opacity disabled:opacity-40"
          disabled={text.trim().length === 0}
          style={{ background: "var(--ink)", color: "#000000" }}
        >
          {copied ? "Copied" : "Copy reply"}
        </button>
      </div>
    </div>
  );
}
