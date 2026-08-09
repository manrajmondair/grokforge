"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { XPost } from "@forge/artifact-schema";
import type { XMention } from "@forge/x";
import { initialsOf } from "../demo-posts";

/**
 * The inbound edge of the product: people summon the forge by tagging
 * @grokforge on someone else's post, exactly the way they tag @grok. This card
 * polls recent search through /api/mentions and hands the *parent* post to the
 * forge, because the mention is the summons and the parent is the idea.
 */

const POLL_MS = 12_000;
const MAX_ROWS = 5;
const HIGHLIGHT_MS = 2400;

const INK = "#e7e9ea";
const DIM = "#71767b";
const SEAM = "#2f3336";
const BLUE = "#1d9bf0";
const LIVE = "#00ba7c";
/** X's right-rail card ground, shared with "What's happening". */
const CARD = "#16181c";
/** X's inset field ground, used for avatar discs sitting on a card. */
const FIELD = "#202327";

interface MentionsResponse {
  mentions: XMention[];
  newestId: string | null;
}

/** The post the seeded example row forges — the flock-camera idea. */
const EXAMPLE_TARGET: XPost = {
  id: "2080775894235480461",
  url: "https://x.com/AtRealBen/status/2080775894235480461",
  text: "Someone should make an app that shows where all these flock cameras are going up so that we can make sure nobody damages them…",
  authorUsername: "AtRealBen",
  authorName: "Ben",
  createdAt: "2026-07-27T00:00:00Z",
  metrics: {
    likes: 200,
    replies: 40,
    reposts: 25,
    impressions: 45000,
    bookmarks: 30,
  },
};

function agoLabel(iso: string): string {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return "";
  const seconds = Math.max(0, Math.floor((Date.now() - at) / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

function isMentionsResponse(value: unknown): value is MentionsResponse {
  return !!value && typeof value === "object" && Array.isArray((value as MentionsResponse).mentions);
}

function Avatar({ name, dashed }: { name: string; dashed?: boolean }) {
  return (
    <span
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[13px] font-bold"
      style={{
        background: FIELD,
        border: `1px ${dashed ? "dashed" : "solid"} ${SEAM}`,
        color: DIM,
      }}
    >
      {initialsOf(name)}
    </span>
  );
}

function ForgePill({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="h-8 shrink-0 rounded-full px-4 text-[14px] font-bold transition-opacity hover:opacity-90"
      style={{ background: BLUE, color: "#fff" }}
    >
      Forge it
    </button>
  );
}

export default function MentionWatch({ onForge }: { onForge: (post: XPost) => void }) {
  const [mentions, setMentions] = useState<XMention[]>([]);
  const [fresh, setFresh] = useState<string[]>([]);

  // Every in-flight poll carries the epoch it started in; a response from an
  // older epoch is dropped, so a slow request can never overwrite a newer one.
  const epochRef = useRef(0);
  const sinceRef = useRef<string | null>(null);
  const seededRef = useRef(false);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const markFresh = useCallback((ids: string[]) => {
    if (!ids.length) return;
    setFresh((prev) => [...prev, ...ids]);
    const timer = setTimeout(() => {
      setFresh((prev) => prev.filter((id) => !ids.includes(id)));
    }, HIGHLIGHT_MS);
    timersRef.current.push(timer);
  }, []);

  useEffect(() => {
    let alive = true;

    const tick = async (): Promise<void> => {
      if (typeof document !== "undefined" && document.hidden) return;
      const epoch = ++epochRef.current;
      try {
        const since = sinceRef.current;
        const res = await fetch(`/api/mentions${since ? `?sinceId=${encodeURIComponent(since)}` : ""}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const json: unknown = await res.json();
        if (!alive || epoch !== epochRef.current || !isMentionsResponse(json)) return;

        if (typeof json.newestId === "string" && json.newestId) {
          sinceRef.current = json.newestId;
        }

        const batch = json.mentions.filter((m) => m?.mention?.id);
        // The first answer is backlog, not news — it arrives without a flash.
        const announce = seededRef.current;
        seededRef.current = true;
        if (!batch.length) return;

        setMentions((prev) => {
          const seen = new Set(prev.map((m) => m.mention.id));
          const added = batch.filter((m) => !seen.has(m.mention.id));
          if (!added.length) return prev;
          if (announce) markFresh(added.map((m) => m.mention.id));
          return [...added, ...prev].slice(0, MAX_ROWS);
        });
      } catch {
        // A dropped poll is not an error state — the next tick retries with
        // the same cursor, so the card just stays as it is.
      }
    };

    void tick();
    const interval = setInterval(() => void tick(), POLL_MS);
    const onVisible = (): void => {
      if (!document.hidden) void tick();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      alive = false;
      epochRef.current += 1;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      for (const timer of timersRef.current) clearTimeout(timer);
      timersRef.current = [];
    };
  }, [markFresh]);

  return (
    <section
      className="mt-2 overflow-hidden rounded-2xl"
      style={{ background: CARD }}
      aria-label="grokforge mentions"
    >
      <style>{`
        @keyframes gfMentionIn {
          from { background-color: rgba(29,155,240,0.18); }
          to { background-color: rgba(29,155,240,0); }
        }
        @keyframes gfLivePulse {
          0% { transform: scale(1); opacity: 0.6; }
          70% { transform: scale(2.8); opacity: 0; }
          100% { transform: scale(2.8); opacity: 0; }
        }
        .gf-mention-in { animation: gfMentionIn ${HIGHLIGHT_MS}ms ease-out 1; }
        .gf-live-ring { animation: gfLivePulse 2s ease-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .gf-mention-in, .gf-live-ring { animation: none; }
        }
      `}</style>

      <header className="flex items-center justify-between gap-3 px-4 pb-2 pt-3">
        <h2 className="text-[20px] font-extrabold leading-6" style={{ color: INK }}>
          @grokforge mentions
        </h2>
        <span className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span
              className="gf-live-ring absolute inline-flex h-2 w-2 rounded-full"
              style={{ background: LIVE }}
            />
            <span
              className="relative inline-flex h-2 w-2 rounded-full"
              style={{ background: LIVE }}
            />
          </span>
          <span className="text-[13px]" style={{ color: DIM }}>
            live
          </span>
        </span>
      </header>

      {mentions.length === 0 ? (
        <div className="p-3">
          <div
            className="rounded-xl p-3"
            style={{ border: `1px dashed ${SEAM}` }}
          >
            <div className="mb-2 text-[13px] leading-4" style={{ color: DIM }}>
              Example — reply @grokforge to any idea post
            </div>
            <div className="flex items-start gap-3">
              <Avatar name="You" dashed />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-1">
                  <span className="text-[15px] font-bold" style={{ color: INK }}>
                    You
                  </span>
                  <span className="text-[15px]" style={{ color: DIM }}>
                    @yourhandle
                  </span>
                </div>
                <p className="mt-0.5 line-clamp-2 text-[15px] leading-5" style={{ color: INK }}>
                  <span style={{ color: BLUE }}>@grokforge</span> build this
                </p>
                <div className="mt-1 text-[13px]" style={{ color: DIM }}>
                  on @{EXAMPLE_TARGET.authorUsername}&apos;s post
                </div>
              </div>
              <ForgePill
                label={`Forge the example post by @${EXAMPLE_TARGET.authorUsername}`}
                onClick={() => onForge(EXAMPLE_TARGET)}
              />
            </div>
          </div>
        </div>
      ) : (
        <ul>
          {mentions.map((entry) => {
            const target = entry.parent ?? entry.mention;
            const stamp = agoLabel(entry.mention.createdAt);
            return (
              <li
                key={entry.mention.id}
                className={`flex items-start gap-3 px-4 py-3 ${
                  fresh.includes(entry.mention.id) ? "gf-mention-in" : ""
                }`}
                style={{ borderTop: `1px solid ${SEAM}` }}
              >
                <Avatar name={entry.mention.authorName} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-1">
                    <span className="truncate text-[15px] font-bold" style={{ color: INK }}>
                      {entry.mention.authorName}
                    </span>
                    <span className="truncate text-[15px]" style={{ color: DIM }}>
                      @{entry.mention.authorUsername}
                    </span>
                    {stamp ? (
                      <span className="text-[15px]" style={{ color: DIM }}>
                        · {stamp}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-[15px] leading-5" style={{ color: INK }}>
                    {entry.mention.text}
                  </p>
                  {entry.parent ? (
                    <div className="mt-1 truncate text-[13px]" style={{ color: DIM }}>
                      on @{entry.parent.authorUsername}&apos;s post
                    </div>
                  ) : null}
                </div>
                <ForgePill
                  label={`Forge the post by @${target.authorUsername}`}
                  onClick={() => onForge(target)}
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
