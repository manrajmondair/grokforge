"use client";

import { useState, type FormEvent } from "react";
import type { XPost } from "@forge/artifact-schema";
import { DEMO_POSTS, compactNumber, initialsOf } from "./demo-posts";
import dynamic from "next/dynamic";

// The archive carries captured prototypes (~750KB) — keep it out of the
// landing bundle and let it stream in after hydration.
const FoundryArchive = dynamic(
  () => import("./FoundryArchive").then((m) => m.FoundryArchive),
  { ssr: false },
);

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
    <div className="mx-auto w-full max-w-6xl px-6 pb-24">
      {/* ---- nav ---- */}
      <nav className="flex h-16 items-center justify-between">
        <span className="display text-[19px]" style={{ color: "var(--ink)" }}>
          Grok Forge
        </span>
        <div
          className="hidden items-center gap-8 text-[15px] sm:flex"
          style={{ color: "var(--ink)" }}
        >
          <span className="cursor-default opacity-90">Foundry</span>
          <span className="cursor-default opacity-90">Protocol</span>
          <span className="cursor-default opacity-90">Specimens</span>
        </div>
        <a
          href="https://x.ai"
          target="_blank"
          rel="noreferrer"
          className="rounded-full px-4 py-2 text-[14px] font-medium transition-opacity hover:opacity-85"
          style={{ background: "var(--ink)", color: "#0a0a0a" }}
        >
          Powered by Grok
        </a>
      </nav>

      {/* ---- hero, centered like x.ai ---- */}
      <header className="anim-rise mx-auto max-w-3xl pt-24 text-center sm:pt-32">
        <div
          className="flex items-center justify-center gap-2 text-[14px] font-medium"
          style={{ color: "var(--ink-faint)" }}
        >
          <span>Grok Forge</span>
          <span aria-hidden>·</span>
          <span>SpaceXAI Hackathon</span>
        </div>

        <h1
          className="display mt-6 text-[clamp(2.6rem,6vw,3.75rem)] leading-[1.0]"
          style={{ color: "var(--ink)", letterSpacing: "-0.025em" }}
        >
          Every idea on X,
          <br />
          stress-tested.
        </h1>

        <p
          className="mx-auto mt-7 max-w-xl text-[17px] leading-relaxed sm:text-[19px]"
          style={{ color: "var(--ink-dim)" }}
        >
          Paste a &ldquo;someone should build&rdquo; post. Grok extracts the
          idea, mines X for demand, calls a verdict — then compiles a working
          prototype and the reply that ships it.
        </p>

        {/* ---- input ---- */}
        <form onSubmit={handleSubmit} className="mx-auto mt-10 max-w-xl">
          <div
            className="flex items-center gap-2 rounded-full border p-1.5 pl-5 transition-colors focus-within:border-[color:var(--seam-lit)]"
            style={{ background: "var(--panel)", borderColor: "var(--seam)" }}
          >
            <input
              id="post-url"
              name="url"
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://x.com/username/status/…"
              className="min-w-0 flex-1 bg-transparent py-2 text-[15px] outline-none placeholder:text-[color:var(--ink-faint)]"
              style={{ color: "var(--ink)" }}
            />
            <button
              type="submit"
              disabled={!url.trim()}
              className="shrink-0 rounded-full px-5 py-2 text-[14px] font-medium transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-35"
              style={{ background: "var(--ink)", color: "#0a0a0a" }}
            >
              Forge it
            </button>
          </div>
        </form>
      </header>

      {/* ---- divider + demo posts ---- */}
      <section className="anim-rise mt-24" style={{ animationDelay: "120ms" }}>
        <div
          className="h-px w-full"
          style={{ background: "var(--seam)" }}
        />
        <p className="label mt-10">Or run a live specimen</p>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {DEMO_POSTS.map((post) => (
            <button
              key={post.id}
              type="button"
              onClick={(e) => pick(post, e.shiftKey)}
              className="panel p-5 text-left transition-colors duration-150 hover:bg-[#202020]"
              style={{ borderColor: "var(--seam)" }}
            >
              <div className="flex items-start gap-3">
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[12px] font-medium"
                  style={{
                    background: "rgba(255,255,255,0.08)",
                    color: "var(--ink-dim)",
                  }}
                >
                  {initialsOf(post.authorName)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span
                      className="truncate text-[14px] font-medium"
                      style={{ color: "var(--ink)" }}
                    >
                      {post.authorName}
                    </span>
                    <span
                      className="truncate text-[13px]"
                      style={{ color: "var(--ink-faint)" }}
                    >
                      @{post.authorUsername}
                    </span>
                  </div>
                  <p
                    className="mt-1.5 whitespace-pre-line text-[14px] leading-relaxed"
                    style={{ color: "rgba(255,255,255,0.7)" }}
                  >
                    {post.text}
                  </p>
                  <div
                    className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px]"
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

      <FoundryArchive />
    </div>
  );
}
