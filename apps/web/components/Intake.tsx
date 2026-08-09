"use client";

import { useState, type FormEvent } from "react";
import type { XPost } from "@forge/artifact-schema";
import { DEMO_POSTS, compactNumber, initialsOf } from "./demo-posts";
import { SiteFooter } from "./SiteFooter";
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

const NAV_LINKS = ["Foundry", "Protocol", "Specimens"];

export function Intake({ onSubmit }: IntakeProps) {
  const [url, setUrl] = useState("");

  // The nav's primary pill is a shortcut to the one thing this page does.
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

  // Shift+click on the flock card streams the captured run — same console,
  // no live API dependency. Keeps stage demos immune to wifi and rate limits.
  function pick(post: XPost, replay: boolean) {
    setUrl(post.url);
    onSubmit(post.url, {
      replay: replay && post.id === REPLAY_POST_ID,
    });
  }

  return (
    <>
      {/* ---- nav: fixed, transparent, no border ---- */}
      <nav
        className="fixed inset-x-0 top-0 z-40 h-16 backdrop-blur-md"
        style={{ background: "rgba(10,10,10,0.75)" }}
      >
        <div className="mx-auto flex h-full w-full max-w-6xl items-center justify-between px-6">
          <span className="display text-[19px]" style={{ color: "var(--ink)" }}>
            Grok Forge
          </span>

          <div className="hidden items-center sm:flex">
            {NAV_LINKS.map((link) => (
              <a
                key={link}
                href="#"
                className="flex h-8 items-center px-3 text-[14px] font-medium transition-colors duration-150 hover:text-[color:var(--ink)]"
                style={{ color: "var(--ink-dim)" }}
              >
                {link}
              </a>
            ))}
            <a
              href="/x"
              className="flex h-8 items-center px-3 text-[14px] font-medium transition-colors duration-150 hover:text-[color:var(--ink)]"
              style={{ color: "var(--ink-dim)" }}
            >
              Inside X
            </a>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="#"
              className="flex h-9 items-center rounded-full border px-4 text-[14px] font-medium transition-colors duration-150 hover:border-[color:var(--seam-lit)]"
              style={{ borderColor: "var(--line)", color: "var(--ink)" }}
            >
              Contact
            </a>

            {/* split primary pill — main segment + chevron, 1px of ground between */}
            <div className="flex items-center gap-px">
              <button
                type="button"
                onClick={jumpToInput}
                className="flex h-9 items-center rounded-l-full px-4 text-[14px] font-medium transition-opacity duration-150 hover:opacity-85"
                style={{ background: "var(--ink)", color: "#0a0a0a" }}
              >
                Try Forge
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-hidden="true"
                onClick={jumpToInput}
                className="flex h-9 items-center rounded-r-full px-2 transition-opacity duration-150 hover:opacity-85"
                style={{ background: "var(--ink)", color: "#0a0a0a" }}
              >
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 12 12"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  focusable="false"
                >
                  <path d="M3 4.75 6 7.75 9 4.75" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </nav>

      <div className="mx-auto w-full max-w-6xl px-6 pb-24 pt-16">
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
            style={{ color: "var(--ink)" }}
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
                className="inline-flex h-9 shrink-0 items-center rounded-full px-4 text-[14px] font-medium transition-opacity duration-150 hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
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
                className="panel p-5 text-left transition-colors duration-150 hover:bg-[color:var(--panel-lit)]"
                style={{ borderColor: "var(--seam)" }}
              >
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
                      style={{ color: "var(--ink)" }}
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

      <SiteFooter />
    </>
  );
}
