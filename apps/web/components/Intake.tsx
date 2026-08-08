"use client";

import { useState, type FormEvent } from "react";
import type { XPost } from "@forge/artifact-schema";
import { DEMO_POSTS, compactNumber, initialsOf } from "./demo-posts";

interface IntakeProps {
  onSubmit: (url: string, options?: { replay?: boolean }) => void;
}

/** The one demo post with a captured full run available for instant replay. */
const REPLAY_POST_ID = "2080775894235480461";

export function Intake({ onSubmit }: IntakeProps) {
  const [url, setUrl] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = url.trim();
    if (!value) return;
    onSubmit(value);
  }

  // Shift+click on the flock card streams the captured run — same console,
  // no live API dependency. Keeps stage demos immune to wifi and rate limits.
  function pick(post: XPost, replay: boolean) {
    setUrl(post.url);
    onSubmit(post.url, {
      replay: replay && post.id === REPLAY_POST_ID,
    });
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-6 pb-28">
      {/* ---- top nav ---- */}
      <nav className="flex h-[72px] items-center justify-between">
        <span className="display text-[22px] font-semibold tracking-[0.02em]">
          Grok <span style={{ color: "var(--ink-dim)" }}>Forge</span>
        </span>
        <div className="mono hidden items-center gap-8 text-[11px] uppercase tracking-[0.18em] sm:flex" style={{ color: "var(--ink-dim)" }}>
          <span>Foundry</span>
          <span>Protocol</span>
          <span>Specimens</span>
        </div>
        <a
          href="https://x.ai/api"
          target="_blank"
          rel="noreferrer"
          className="mono rounded-full border px-5 py-2 text-[11px] uppercase tracking-[0.16em] transition-colors hover:border-[color:var(--seam-lit)]"
          style={{ borderColor: "rgba(240,240,245,0.35)", color: "var(--ink)" }}
        >
          Powered by Grok
        </a>
      </nav>

      <header className="anim-rise pt-16 sm:pt-24">
        <div className="mono text-[12px] uppercase tracking-[0.24em]" style={{ color: "var(--ink-dim)" }}>
          SpaceXAI Hackathon · Idea Foundry
        </div>

        <h1
          className="display mt-6 text-[clamp(4rem,14vw,10rem)] font-bold leading-[0.88]"
          style={{ color: "var(--ink)" }}
        >
          Grok Forge
        </h1>

        <p
          className="display mt-2 text-[clamp(1.6rem,4.5vw,2.6rem)] font-medium leading-none"
          style={{ color: "var(--ink-faint)" }}
        >
          Ideas, stress-tested
        </p>

        <p
          className="mt-8 max-w-2xl text-balance text-lg leading-relaxed sm:text-xl"
          style={{ color: "var(--ink-dim)" }}
        >
          Paste a &ldquo;someone should build&rdquo; post. Grok extracts the
          idea, searches X for real demand, calls a verdict — then compiles a
          working prototype and the reply that ships it.
        </p>
      </header>

      <form
        onSubmit={handleSubmit}
        className="anim-rise mt-12"
        style={{ animationDelay: "60ms" }}
      >
        <label htmlFor="post-url" className="label">
          Source post URL
        </label>
        <div
          className="mt-3 flex flex-col gap-3 rounded-2xl border p-2 sm:flex-row sm:items-center"
          style={{ background: "var(--carbon)", borderColor: "var(--seam)" }}
        >
          <input
            id="post-url"
            name="url"
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://x.com/username/status/1234567890"
            className="mono min-w-0 flex-1 bg-transparent px-4 py-4 text-[15px] outline-none placeholder:text-[color:var(--ink-faint)]"
            style={{ color: "var(--ink)" }}
          />
          <button
            type="submit"
            disabled={!url.trim()}
            className="shrink-0 rounded-full px-8 py-4 text-[14px] font-medium transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-35"
            style={{ background: "var(--ink)", color: "#0a0a0a" }}
          >
            Forge it
          </button>
        </div>
      </form>

      <section className="anim-rise mt-16" style={{ animationDelay: "120ms" }}>
        <div className="flex items-center gap-4">
          <span className="label">Or run a live specimen</span>
          <div className="rule flex-1" />
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {DEMO_POSTS.map((post) => (
            <button
              key={post.id}
              type="button"
              onClick={(e) => pick(post, e.shiftKey)}
              className="group panel hairline-top relative overflow-hidden p-5 text-left transition-colors duration-150 hover:border-[color:var(--seam-lit)]"
            >
              <span
                className="pointer-events-none absolute inset-y-0 left-0 w-[2px] opacity-0 transition-opacity duration-150 group-hover:opacity-100"
                style={{ background: "var(--signal)" }}
              />
              <div className="flex items-start gap-3">
                <span
                  className="mono flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                  style={{
                    background: "var(--panel)",
                    border: "1px solid var(--seam-lit)",
                    color: "var(--ink-dim)",
                  }}
                >
                  {initialsOf(post.authorName)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="truncate text-[14px] font-semibold">
                      {post.authorName}
                    </span>
                    <span
                      className="mono truncate text-[12px]"
                      style={{ color: "var(--ink-faint)" }}
                    >
                      @{post.authorUsername}
                    </span>
                  </div>
                  <p
                    className="mt-2 whitespace-pre-line text-[14px] leading-relaxed"
                    style={{ color: "var(--ink-dim)" }}
                  >
                    {post.text}
                  </p>
                  <div
                    className="mono mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[11px]"
                    style={{ color: "var(--ink-faint)" }}
                  >
                    <span>{compactNumber(post.metrics.likes)} likes</span>
                    <span>{compactNumber(post.metrics.replies)} replies</span>
                    <span>{compactNumber(post.metrics.reposts)} reposts</span>
                    <span>{compactNumber(post.metrics.impressions)} views</span>
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
