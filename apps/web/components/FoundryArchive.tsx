"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FOUNDRY, type FoundryEntry } from "@/lib/foundry";
import { withPrototypeRuntime } from "@/lib/proto-runtime";

const VERDICT_DOT: Record<FoundryEntry["verdict"], string> = {
  build: "var(--go)",
  risky: "var(--hold)",
  skip: "var(--abort)",
};

const VERDICT_WORD: Record<FoundryEntry["verdict"], string> = {
  build: "Build",
  risky: "Risky",
  skip: "Skip",
};

function VerdictChip({ verdict }: { verdict: FoundryEntry["verdict"] }) {
  return (
    <span
      className="mono flex shrink-0 items-center gap-2 text-[10px] uppercase tracking-[0.08em]"
      style={{ color: "var(--ink-dim)" }}
    >
      <span
        aria-hidden
        className="h-1.5 w-1.5 rounded-full"
        style={{ background: VERDICT_DOT[verdict] }}
      />
      {VERDICT_WORD[verdict]}
    </span>
  );
}

function EntryBody({ entry }: { entry: FoundryEntry }) {
  return (
    <>
      {entry.heroDataUri ? (
        <img
          src={entry.heroDataUri}
          alt={entry.name}
          className="mb-4 h-28 w-full rounded-[12px] border object-cover"
          style={{ borderColor: "var(--seam)" }}
        />
      ) : null}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3
            className="display truncate text-[17px]"
            style={{ color: "var(--ink)" }}
          >
            {entry.name}
          </h3>
          <p
            className="mt-1.5 text-[14px] leading-relaxed"
            style={{ color: "var(--ink-dim)" }}
          >
            {entry.tagline}
          </p>
        </div>
        <VerdictChip verdict={entry.verdict} />
      </div>

      <p className="mt-4 truncate text-[13px]" style={{ color: "var(--ink-dim)" }}>
        @{entry.post.authorUsername}
      </p>
    </>
  );
}

export function FoundryArchive() {
  const [open, setOpen] = useState<FoundryEntry | null>(null);

  const close = useCallback(() => setOpen(null), []);

  // Archived documents omit the Tailwind runtime; splice it back in for the
  // one entry actually being previewed.
  const openHtml = useMemo(
    () =>
      open?.prototypeHtml ? withPrototypeRuntime(open.prototypeHtml) : undefined,
    [open],
  );

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  // Nothing captured yet — the section stays entirely out of the page.
  if (FOUNDRY.length === 0) return null;

  return (
    <section className="anim-rise mt-24" style={{ animationDelay: "180ms" }}>
      <div className="h-px w-full" style={{ background: "var(--seam)" }} />
      <div className="mt-10 flex items-center gap-3">
        <span
          className="h-1.5 w-1.5 rounded-full"
          style={{ background: "var(--xai-orange)" }}
        />
        <span className="label">From the Foundry</span>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {FOUNDRY.map((entry) =>
          entry.prototypeHtml ? (
            <button
              key={entry.slug}
              type="button"
              onClick={() => setOpen(entry)}
              className="panel p-5 text-left transition-all duration-200 hover:bg-[color:var(--panel-lit)]"
            >
              <EntryBody entry={entry} />
            </button>
          ) : (
            <div
              key={entry.slug}
              className="panel p-5"
              style={{ borderColor: "var(--seam)" }}
            >
              <EntryBody entry={entry} />
              <p
                className="mono mt-3 text-[10px] uppercase tracking-[0.08em]"
                style={{ color: "var(--ink-whisper)" }}
              >
                No prototype — skipped
              </p>
            </div>
          ),
        )}
      </div>

      {open && open.prototypeHtml ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={open.name}
          onClick={close}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8"
          style={{ background: "rgba(0,0,0,0.85)" }}
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="panel flex h-[80vh] w-full max-w-5xl flex-col overflow-hidden"
          >
            <div
              className="flex shrink-0 items-center justify-between gap-4 border-b px-5 py-3.5"
              style={{ borderColor: "var(--seam)" }}
            >
              <div className="min-w-0">
                <span
                  className="display block truncate text-[17px]"
                  style={{ color: "var(--ink)" }}
                >
                  {open.name}
                </span>
                <span
                  className="block truncate text-[13px]"
                  style={{ color: "var(--ink-dim)" }}
                >
                  {open.tagline}
                </span>
              </div>
              <button
                type="button"
                onClick={close}
                className="inline-flex h-9 shrink-0 items-center rounded-full border px-4 text-[13px] font-medium transition-colors duration-150 hover:border-[color:var(--seam-lit)]"
                style={{ borderColor: "var(--line)", color: "var(--ink)" }}
              >
                Close
              </button>
            </div>

            <div className="min-h-0 flex-1">
              <iframe
                srcDoc={openHtml}
                sandbox="allow-scripts"
                className="h-full w-full rounded-b-[16px] bg-white"
                title={open.name}
              />
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
