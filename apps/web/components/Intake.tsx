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

const PIPELINE = [
  { code: "01", label: "Fetch", desc: "Pull the post from X" },
  { code: "02", label: "Extract", desc: "Isolate the idea" },
  { code: "03", label: "Search", desc: "Mine X for demand" },
  { code: "04", label: "Validate", desc: "Evidence & verdict" },
  { code: "05", label: "Spec", desc: "Build instruction" },
  { code: "06", label: "Prototype", desc: "Working code" },
  { code: "07", label: "Reply", desc: "Ship it back" },
];

export function Intake({ onSubmit }: IntakeProps) {
  const [url, setUrl] = useState("");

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
      {/* ══════════ HERO — full viewport ══════════ */}
      <section className="relative flex min-h-screen flex-col justify-center overflow-hidden">
        {/* Subtle grid */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,0.02) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.02) 1px, transparent 1px)",
            backgroundSize: "80px 80px",
          }}
        />
        {/* Top-center radial glow */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 60% 45% at 50% 0%, rgba(255,255,255,0.03), transparent 70%)",
          }}
        />

        {/* ---- nav ---- */}
        <nav className="absolute inset-x-0 top-0 z-40">
          <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-6">
            <span className="display text-[19px]" style={{ color: "var(--ink)" }}>
              Grok Forge
            </span>
            <div className="flex items-center gap-6">
              <a
                href="/x"
                className="hidden text-[14px] transition-colors hover:text-[color:var(--ink)] sm:block"
                style={{ color: "var(--ink-dim)" }}
              >
                Inside X
              </a>
              <a
                href="#specimens"
                className="text-[14px] transition-colors hover:text-[color:var(--ink)]"
                style={{ color: "var(--ink-dim)" }}
              >
                Specimens
              </a>
              <button
                type="button"
                onClick={() => {
                  document.getElementById("post-url")?.focus();
                }}
                className="flex h-9 items-center rounded-full px-5 text-[14px] font-medium transition-opacity hover:opacity-85"
                style={{ background: "var(--ink)", color: "#000" }}
              >
                Try Forge
              </button>
            </div>
          </div>
        </nav>

        {/* ---- center content ---- */}
        <div className="relative z-10 mx-auto w-full max-w-7xl px-6">
          <div className="grid items-center gap-16 lg:grid-cols-[1fr_420px]">
            {/* Left: headline + input */}
            <div className="anim-rise pt-20 lg:pt-0">
              <p
                className="mono text-[13px] tracking-wide"
                style={{ color: "var(--ink-dim)" }}
              >
                THE BUILD LAYER FOR X
              </p>

              <h1
                className="display mt-5 text-[clamp(2.8rem,5.5vw,4.8rem)] leading-[0.95] tracking-tight"
                style={{ color: "var(--ink)" }}
              >
                Post an idea.
                <br />
                <span style={{ color: "var(--ink-dim)" }}>Build anything.</span>
              </h1>

              <p
                className="mt-6 max-w-lg text-[17px] leading-[1.65] sm:text-[18px]"
                style={{ color: "var(--ink-dim)" }}
              >
                Someone says &ldquo;someone should build this.&rdquo; Grok
                Forge reads the post, searches X for demand, validates the idea,
                then compiles a working prototype — and replies with it.
              </p>

              {/* Input */}
              <form onSubmit={handleSubmit} className="mt-10 max-w-lg">
                <div
                  className="flex items-center gap-2 rounded-2xl border p-2 pl-5 transition-all focus-within:border-[color:rgba(255,255,255,0.15)] focus-within:shadow-[0_0_40px_rgba(255,255,255,0.03)]"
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
                    placeholder="Paste an X post URL"
                    className="min-w-0 flex-1 bg-transparent py-2.5 text-[15px] outline-none placeholder:text-[color:var(--ink-whisper)]"
                    style={{ color: "var(--ink)" }}
                  />
                  <button
                    type="submit"
                    disabled={!url.trim()}
                    className="inline-flex h-11 shrink-0 items-center rounded-xl px-5 text-[14px] font-medium transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-30"
                    style={{ background: "var(--ink)", color: "#000" }}
                  >
                    Forge it
                  </button>
                </div>
              </form>

              {/* Powered-by */}
              <div className="mt-6 flex items-center gap-4">
                {["Grok", "X Search", "Imagine"].map((s) => (
                  <span
                    key={s}
                    className="text-[13px]"
                    style={{ color: "var(--ink-whisper)" }}
                  >
                    {s}
                  </span>
                ))}
              </div>
            </div>

            {/* Right: pipeline visualization */}
            <div className="anim-rise hidden lg:block" style={{ animationDelay: "150ms" }}>
              <div
                className="rounded-2xl border p-6"
                style={{ background: "var(--panel)", borderColor: "var(--seam)" }}
              >
                <div className="flex items-center gap-3 pb-5">
                  <span
                    className="anim-pulse inline-block h-2 w-2 rounded-full"
                    style={{ background: "var(--go)" }}
                  />
                  <span className="mono text-[12px] uppercase tracking-wider" style={{ color: "var(--ink-dim)" }}>
                    Pipeline
                  </span>
                </div>
                <ol className="space-y-0.5">
                  {PIPELINE.map((step, i) => (
                    <li key={step.code} className="flex items-center gap-4 rounded-lg px-3 py-2.5 transition-colors hover:bg-[rgba(255,255,255,0.02)]">
                      <span
                        className="mono w-6 shrink-0 text-center text-[11px] font-medium"
                        style={{ color: "var(--ink-whisper)" }}
                      >
                        {step.code}
                      </span>
                      <span className="flex-1 text-[14px] font-medium" style={{ color: "var(--ink)" }}>
                        {step.label}
                      </span>
                      <span className="text-[13px]" style={{ color: "var(--ink-whisper)" }}>
                        {step.desc}
                      </span>
                      {i < PIPELINE.length - 1 ? null : (
                        <span
                          className="mono text-[10px] font-medium"
                          style={{ color: "var(--xai-orange)" }}
                        >
                          SHIP
                        </span>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </div>

        {/* Scroll indicator */}
        <div className="absolute inset-x-0 bottom-8 flex justify-center">
          <div className="flex flex-col items-center gap-2">
            <span className="text-[12px]" style={{ color: "var(--ink-whisper)" }}>Specimens</span>
            <svg
              width="16" height="16" viewBox="0 0 16 16" fill="none"
              stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
              style={{ color: "var(--ink-whisper)" }}
            >
              <path d="M4 6l4 4 4-4" />
            </svg>
          </div>
        </div>
      </section>

      {/* ══════════ HOW IT WORKS — horizontal flow ══════════ */}
      <section className="border-t" style={{ borderColor: "var(--seam)" }}>
        <div className="mx-auto max-w-7xl px-6 py-24">
          <div className="flex items-end justify-between gap-8">
            <div>
              <p className="mono text-[12px] uppercase tracking-wider" style={{ color: "var(--ink-dim)" }}>
                How it works
              </p>
              <h2 className="display mt-3 text-[clamp(1.8rem,3.5vw,2.8rem)] leading-[1.05]">
                From post to prototype
                <br />
                <span style={{ color: "var(--ink-dim)" }}>in one pipeline run.</span>
              </h2>
            </div>
            <a
              href="/x"
              className="hidden shrink-0 items-center gap-2 rounded-full border px-5 py-2.5 text-[14px] font-medium transition-colors hover:border-[color:var(--seam-lit)] sm:flex"
              style={{ borderColor: "var(--line)", color: "var(--ink)" }}
            >
              See it inside X
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                <path d="M5 3l4 4-4 4" />
              </svg>
            </a>
          </div>

          {/* 3-column process */}
          <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border sm:grid-cols-3" style={{ borderColor: "var(--seam)" }}>
            {[
              {
                num: "01",
                title: "Understand",
                body: "Grok reads the post, the full thread, attached images, and searches X for related demand signals.",
              },
              {
                num: "02",
                title: "Validate",
                body: "Demand and feasibility are weighed against real posts. Risks are ranked worst-first. A verdict is called: build, risky, or skip.",
              },
              {
                num: "03",
                title: "Build",
                body: "A full spec is written, then the deliverable the idea actually asks for — a working prototype, an engineering dossier, or a concept film. A reply ships it back.",
              },
            ].map((step) => (
              <div
                key={step.num}
                className="p-8 transition-colors hover:bg-[rgba(255,255,255,0.01)]"
                style={{ background: "var(--panel)" }}
              >
                <span className="mono text-[12px]" style={{ color: "var(--ink-whisper)" }}>
                  {step.num}
                </span>
                <h3 className="display mt-4 text-[22px]" style={{ color: "var(--ink)" }}>
                  {step.title}
                </h3>
                <p className="mt-3 text-[15px] leading-relaxed" style={{ color: "var(--ink-dim)" }}>
                  {step.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══════════ SPECIMENS ══════════ */}
      <section id="specimens" className="border-t scroll-mt-16" style={{ borderColor: "var(--seam)" }}>
        <div className="mx-auto max-w-7xl px-6 py-24">
          <p className="mono text-[12px] uppercase tracking-wider" style={{ color: "var(--ink-dim)" }}>
            Live specimens
          </p>
          <h2 className="display mt-3 text-[clamp(1.8rem,3.5vw,2.8rem)] leading-[1.05]">
            Real posts. Real runs.
          </h2>

          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            {DEMO_POSTS.map((post) => (
              <button
                key={post.id}
                type="button"
                onClick={(e) => pick(post, e.shiftKey)}
                className="group rounded-2xl border p-6 text-left transition-all duration-200 hover:border-[color:var(--seam-lit)] hover:bg-[rgba(255,255,255,0.01)]"
                style={{ borderColor: "var(--seam)" }}
              >
                <div className="flex items-start gap-4">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[13px] font-medium"
                    style={{
                      background: "rgba(255,255,255,0.04)",
                      border: "1px solid var(--seam)",
                      color: "var(--ink-dim)",
                    }}
                  >
                    {initialsOf(post.authorName)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="text-[15px] font-medium" style={{ color: "var(--ink)" }}>
                        {post.authorName}
                      </span>
                      <span className="text-[14px]" style={{ color: "var(--ink-dim)" }}>
                        @{post.authorUsername}
                      </span>
                    </div>
                    <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed" style={{ color: "var(--ink)" }}>
                      {post.text}
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <div className="flex gap-4 text-[13px]" style={{ color: "var(--ink-whisper)" }}>
                    <span>{compactNumber(post.metrics.likes)} likes</span>
                    <span>{compactNumber(post.metrics.reposts)} reposts</span>
                    <span>{compactNumber(post.metrics.impressions)} views</span>
                  </div>
                  <span
                    className="text-[13px] font-medium opacity-0 transition-opacity group-hover:opacity-100"
                    style={{ color: "var(--ink)" }}
                  >
                    Forge →
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ══════════ VISION ══════════ */}
      <section className="border-t" style={{ borderColor: "var(--seam)" }}>
        <div className="mx-auto max-w-7xl px-6 py-24">
          <div className="mx-auto max-w-3xl text-center">
            <h2
              className="display text-[clamp(2rem,4vw,3.2rem)] leading-[1.05]"
              style={{ color: "var(--ink)" }}
            >
              A post becomes a specification.
              <br />
              A reply becomes an iteration.
              <br />
              <span style={{ color: "var(--ink-dim)" }}>
                A thread becomes a product.
              </span>
            </h2>
            <p className="mt-8 text-[17px] leading-relaxed" style={{ color: "var(--ink-dim)" }}>
              The social graph creates ideas. Grok turns them into artifacts.
              The community improves them. X distributes what gets built.
            </p>
          </div>

          {/* Stack */}
          <div className="mx-auto mt-16 grid max-w-4xl gap-px overflow-hidden rounded-2xl border sm:grid-cols-4" style={{ borderColor: "var(--seam)" }}>
            {[
              { label: "X", desc: "Ideas & distribution" },
              { label: "Grok", desc: "Reasoning & orchestration" },
              { label: "Imagine", desc: "Renders & demos" },
              { label: "Forge", desc: "The build" },
            ].map((item) => (
              <div key={item.label} className="p-5 text-center" style={{ background: "var(--panel)" }}>
                <span className="display text-[18px]" style={{ color: "var(--ink)" }}>
                  {item.label}
                </span>
                <p className="mt-1 text-[13px]" style={{ color: "var(--ink-dim)" }}>
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══════════ FOUNDRY ARCHIVE ══════════ */}
      <section className="border-t" style={{ borderColor: "var(--seam)" }}>
        <div className="mx-auto max-w-7xl px-6 py-24">
          <FoundryArchive />
        </div>
      </section>

      <SiteFooter />
    </>
  );
}
