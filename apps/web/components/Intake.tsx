"use client";

import { useState, type FormEvent } from "react";
import type { XPost } from "@forge/artifact-schema";
import { DEMO_POSTS, compactNumber, initialsOf } from "./demo-posts";
import { SiteFooter } from "./SiteFooter";
import dynamic from "next/dynamic";

const FoundryArchive = dynamic(
  () => import("./FoundryArchive").then((m) => m.FoundryArchive),
  { ssr: false },
);

interface IntakeProps {
  onSubmit: (url: string, options?: { replay?: boolean }) => void;
}

const REPLAY_POST_ID = "2080775894235480461";
const NAV_LINKS = ["Foundry", "Protocol", "Specimens"];

export function Intake({ onSubmit }: IntakeProps) {
  const [url, setUrl] = useState("");

  function jumpToInput() {
    const input = document.getElementById("post-url");
    if (!input) return;
    input.scrollIntoView({ behavior: "smooth", block: "center" });
    (input as HTMLInputElement).focus({ preventScroll: true });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = url.trim();
    if (!value) return;
    onSubmit(value);
  }

  function pick(post: XPost, replay: boolean) {
    setUrl(post.url);
    onSubmit(post.url, {
      replay: replay && post.id === REPLAY_POST_ID,
    });
  }

  return (
    <>
      {/* ---- nav ---- */}
      <nav
        className="fixed inset-x-0 top-0 z-40 h-16 backdrop-blur-xl"
        style={{
          background: "rgba(0,0,0,0.82)",
          borderBottom: "1px solid rgba(255, 107, 53, 0.06)",
        }}
      >
        <div className="mx-auto flex h-full w-full max-w-6xl items-center justify-between px-6">
          <div className="flex items-center gap-3">
            {/* xAI anvil mark */}
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg"
              style={{ background: "var(--xai-orange)" }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="#000">
                <path d="M1.7 8L6.4 5.8H20.3A1 1 0 0 1 21.3 6.8V9.1A1 1 0 0 1 20.3 10.1H15.6L13.8 14.5H17.6A1 1 0 0 1 18.6 15.5V18.1A1 1 0 0 1 17.6 19.1H6.4A1 1 0 0 1 5.4 18.1V15.5A1 1 0 0 1 6.4 14.5H10.2L8.4 10.1H6.4Z" />
              </svg>
            </div>
            <span className="display text-[18px]" style={{ color: "var(--ink)" }}>
              Grok Forge
            </span>
          </div>

          <div className="hidden items-center sm:flex">
            {NAV_LINKS.map((link) => (
              <a
                key={link}
                href="#"
                className="flex h-8 items-center px-3 text-[12px] font-medium uppercase tracking-[0.08em] transition-colors duration-150 hover:text-[color:var(--xai-orange)]"
                style={{ color: "var(--ink-dim)" }}
              >
                {link}
              </a>
            ))}
            <a
              href="/x"
              className="flex h-8 items-center px-3 text-[12px] font-medium uppercase tracking-[0.08em] transition-colors duration-150 hover:text-[color:var(--xai-orange)]"
              style={{ color: "var(--ink-dim)" }}
            >
              Inside X
            </a>
          </div>

          <div className="flex items-center gap-2">
            <a href="#" className="xai-btn-secondary flex h-9 items-center px-4 text-[13px]">
              Contact
            </a>
            <button
              type="button"
              onClick={jumpToInput}
              className="xai-btn-primary flex h-9 items-center px-5 text-[13px]"
            >
              Try Forge
            </button>
          </div>
        </div>
      </nav>

      <div className="xai-grid xai-radial mx-auto w-full max-w-6xl px-6 pb-24 pt-16">
        {/* ---- hero ---- */}
        <header className="anim-rise mx-auto max-w-3xl pt-28 text-center sm:pt-36">
          <div className="flex items-center justify-center gap-3">
            <div className="xai-chip flex items-center gap-2">
              <span
                className="h-1.5 w-1.5 rounded-full anim-pulse"
                style={{ background: "var(--xai-orange)" }}
              />
              GROK FORGE
            </div>
            <span
              className="mono rounded-full px-3 py-1 text-[11px] uppercase tracking-[0.06em]"
              style={{
                background: "rgba(255,255,255,0.03)",
                border: "1px solid var(--seam)",
                color: "var(--ink-dim)",
              }}
            >
              SpaceXAI Hackathon
            </span>
          </div>

          <h1 className="display mt-8 text-[clamp(2.8rem,7vw,4.5rem)] leading-[0.95]">
            <span className="xai-text-gradient">The build layer</span>
            <br />
            <span style={{ color: "var(--ink)" }}>for X.</span>
          </h1>

          <p
            className="mx-auto mt-8 max-w-xl text-[17px] leading-relaxed sm:text-[19px]"
            style={{ color: "var(--ink-dim)" }}
          >
            Paste a &ldquo;someone should build&rdquo; post. Grok extracts the
            idea, mines X for demand, calls a verdict — then compiles a working
            prototype and the reply that ships it.
          </p>

          {/* ---- input ---- */}
          <form onSubmit={handleSubmit} className="mx-auto mt-10 max-w-xl">
            <div
              className="flex items-center gap-2 rounded-full p-1.5 pl-5 transition-all duration-200 focus-within:shadow-[0_0_30px_rgba(255,107,53,0.1)]"
              style={{
                background: "var(--panel)",
                border: "1px solid rgba(255, 107, 53, 0.1)",
              }}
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
                className="mono min-w-0 flex-1 bg-transparent py-2 text-[14px] outline-none placeholder:text-[color:var(--ink-whisper)]"
                style={{ color: "var(--ink)" }}
              />
              <button
                type="submit"
                disabled={!url.trim()}
                className="xai-btn-primary inline-flex h-10 shrink-0 items-center px-5 text-[13px] font-semibold disabled:cursor-not-allowed disabled:opacity-30"
              >
                Forge it →
              </button>
            </div>
          </form>

          {/* stack badges */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
            {["Grok 4.20", "X Search", "Grok Imagine", "Code Execution"].map((cap) => (
              <span
                key={cap}
                className="mono rounded-full px-3 py-1.5 text-[10px] uppercase tracking-[0.08em]"
                style={{
                  background: "rgba(255,255,255,0.02)",
                  border: "1px solid var(--seam)",
                  color: "var(--ink-whisper)",
                }}
              >
                {cap}
              </span>
            ))}
          </div>
        </header>

        {/* ---- specimens ---- */}
        <section className="anim-rise mt-28" style={{ animationDelay: "120ms" }}>
          <div className="xai-divider" />
          <div className="mt-10 flex items-center gap-3">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ background: "var(--xai-orange)" }}
            />
            <span className="label">Live Specimens</span>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {DEMO_POSTS.map((post) => (
              <button
                key={post.id}
                type="button"
                onClick={(e) => pick(post, e.shiftKey)}
                className="panel-xai p-5 text-left transition-all duration-200 hover:border-[color:rgba(255,107,53,0.2)] hover:shadow-[0_0_30px_rgba(255,107,53,0.05)]"
              >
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
                    <div className="flex items-baseline gap-2">
                      <span className="truncate text-[14px] font-semibold" style={{ color: "var(--ink)" }}>
                        {post.authorName}
                      </span>
                      <span className="truncate text-[13px]" style={{ color: "var(--ink-dim)" }}>
                        @{post.authorUsername}
                      </span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-line text-[14px] leading-relaxed" style={{ color: "var(--ink-dim)" }}>
                      {post.text}
                    </p>
                    <div className="mono mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[10px] uppercase tracking-[0.08em]" style={{ color: "var(--ink-whisper)" }}>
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

      <SiteFooter />
    </>
  );
}
