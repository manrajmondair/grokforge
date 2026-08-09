"use client";

// "Community requests" — the reply thread under a build, read as a roadmap.
//
// The panel is closed until asked for, and the fetch behind it is expensive
// (a conversation search plus a completion), so nothing happens until someone
// expands it. Each item is one thing the thread asked for, the count of people
// who asked, and a line in their own words — and the pill next to it hands that
// request straight to the fork composer.

import { useCallback, useState } from "react";
import { IconCommunities } from "./icons";
import { X } from "./x-data";

interface RoadmapItem {
  title: string;
  supporters: number;
  sampleQuote: string;
}

type Phase = "idle" | "loading" | "ready" | "error";

/** The route's payload is untrusted shape — read it defensively. */
function toItems(payload: unknown): RoadmapItem[] {
  const raw = (payload as { items?: unknown } | null)?.items;
  if (!Array.isArray(raw)) return [];

  const out: RoadmapItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const bag = entry as Record<string, unknown>;
    const title = typeof bag.title === "string" ? bag.title.trim() : "";
    if (title.length === 0) continue;
    const supporters =
      typeof bag.supporters === "number" && Number.isFinite(bag.supporters)
        ? Math.max(1, Math.floor(bag.supporters))
        : 1;
    out.push({
      title,
      supporters,
      sampleQuote:
        typeof bag.sampleQuote === "string" ? bag.sampleQuote.trim() : "",
    });
  }
  return out;
}

function supporterLabel(n: number): string {
  return `${n} supporter${n === 1 ? "" : "s"}`;
}

function Caret({ open }: { open: boolean }) {
  return (
    <svg
      width={13}
      height={13}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
      style={{
        transform: open ? "rotate(90deg)" : "none",
        transition: "transform 120ms ease",
      }}
    >
      <path d="M9 5l7 7-7 7" />
    </svg>
  );
}

export interface CommunityRoadmapProps {
  /** the source post whose reply thread is read */
  postId: string;
  /** hands a request to the fork composer, prefilled */
  onForkRequest: (title: string) => void;
}

export function CommunityRoadmap({ postId, onForkRequest }: CommunityRoadmapProps) {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [items, setItems] = useState<RoadmapItem[]>([]);

  const load = useCallback(async () => {
    setPhase("loading");
    try {
      const res = await fetch(
        `/api/roadmap?postId=${encodeURIComponent(postId)}`,
        { cache: "no-store" },
      );
      if (!res.ok) {
        setPhase("error");
        return;
      }
      setItems(toItems(await res.json()));
      setPhase("ready");
    } catch {
      setPhase("error");
    }
  }, [postId]);

  function toggle() {
    const next = !open;
    setOpen(next);
    // A first open fetches; a reopen after a failure retries. A successful read
    // is kept, so collapsing and expanding costs nothing.
    if (next && (phase === "idle" || phase === "error")) void load();
  }

  return (
    <div>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] font-bold leading-4 transition-colors hover:border-[#1d9bf0] hover:bg-[rgba(29,155,240,0.1)] hover:text-[#1d9bf0]"
        style={{ borderColor: X.border, color: X.dim }}
      >
        <IconCommunities size={14} />
        Community requests
        <Caret open={open} />
      </button>

      {open ? (
        <div
          className="mt-2 overflow-hidden rounded-2xl border"
          style={{ borderColor: X.border, background: X.card }}
        >
          {phase === "loading" ? (
            <p className="px-3 py-2.5 text-[13px] leading-4" style={{ color: X.dim }}>
              Reading the thread…
            </p>
          ) : phase === "error" ? (
            <p className="px-3 py-2.5 text-[13px] leading-4" style={{ color: X.dim }}>
              Could not read the thread. Collapse and open it again to retry.
            </p>
          ) : items.length === 0 ? (
            <p className="px-3 py-2.5 text-[13px] leading-4" style={{ color: X.dim }}>
              No consensus yet — the thread hasn&rsquo;t asked for anything
              specific.
            </p>
          ) : (
            items.map((item) => (
              <div
                key={item.title}
                className="border-b px-3 py-2.5 last:border-b-0"
                style={{ borderColor: X.border }}
              >
                <p className="text-[15px] leading-5" style={{ color: X.ink }}>
                  {item.title}
                  <span style={{ color: X.dim }}>
                    {" "}
                    — {supporterLabel(item.supporters)}
                  </span>
                </p>

                {item.sampleQuote ? (
                  <p
                    className="mt-0.5 text-[13px] leading-4"
                    style={{ color: X.dim }}
                  >
                    &ldquo;{item.sampleQuote}&rdquo;
                  </p>
                ) : null}

                <button
                  type="button"
                  onClick={() => onForkRequest(item.title)}
                  className="mt-2 inline-flex items-center rounded-full border px-3 py-1 text-[13px] font-bold leading-4 transition-colors hover:border-[#1d9bf0] hover:bg-[rgba(29,155,240,0.1)] hover:text-[#1d9bf0]"
                  style={{ borderColor: X.border, color: X.dim }}
                >
                  Forge this
                </button>
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
