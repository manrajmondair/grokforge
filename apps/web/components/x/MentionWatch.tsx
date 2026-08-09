"use client";

import type { ReactNode } from "react";
import type { XPost } from "@forge/artifact-schema";
import type { XMention } from "@forge/x";
import { HIGHLIGHT_MS } from "./useMentions";
import { X, displayName, isHandleFallback, xInitials } from "./x-data";

/**
 * The inbound edge of the product: people summon the forge by tagging
 * @grokforge on someone else's post, exactly the way they tag @grok. This card
 * renders what `useMentions` polls out of recent search and hands the *parent*
 * post to the forge, because the mention is the summons and the parent is the
 * idea. Auto-forge closes the loop entirely — a mention lands, a run starts.
 */

const INK = X.ink;
const DIM = X.dim;
const SEAM = X.border;
const BLUE = X.blue;
const LIVE = X.success;
/** X's right-rail card ground, shared with "What's happening". */
const CARD = X.card;
/** X's inset field ground, used for avatar discs sitting on a card. */
const FIELD = X.field;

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

function Avatar({
  name,
  handle,
  dashed,
}: {
  name: string;
  handle: string;
  dashed?: boolean;
}) {
  return (
    <span
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[13px] font-bold"
      style={{
        background: FIELD,
        border: `1px ${dashed ? "dashed" : "solid"} ${SEAM}`,
        color: DIM,
      }}
    >
      {xInitials(name, handle)}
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
      style={{ background: BLUE, color: X.white }}
    >
      Forge it
    </button>
  );
}

/** X's settings switch, at the size it uses inside a card row. */
function Switch({
  on,
  onChange,
  label,
}: {
  on: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className="relative h-5 w-[34px] shrink-0 rounded-full transition-colors"
      style={{ background: on ? BLUE : X.switchOff }}
    >
      <span
        aria-hidden
        className="absolute top-[2px] h-4 w-4 rounded-full transition-[left] duration-150 ease-out"
        style={{ left: on ? 16 : 2, background: X.white }}
      />
    </button>
  );
}

function LiveDot() {
  return (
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
  );
}

/** Keyframes both surfaces share; identical text, so a second copy is inert. */
function WatchStyles() {
  return (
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
  );
}

export interface MentionWatchProps {
  mentions: XMention[];
  /** ids flashing as newly arrived */
  fresh: string[];
  /** whether an inbound mention should start its run without a click */
  auto: boolean;
  onAuto: (next: boolean) => void;
  onForge: (post: XPost) => void;
}

export default function MentionWatch({
  mentions,
  fresh,
  auto,
  onAuto,
  onForge,
}: MentionWatchProps) {
  return (
    <section
      className="overflow-hidden rounded-2xl"
      style={{ background: CARD }}
      aria-label="grokforge mentions"
    >
      <WatchStyles />

      <header className="flex items-center justify-between gap-3 px-4 pb-2 pt-3">
        <h2 className="text-[20px] font-extrabold leading-6" style={{ color: INK }}>
          @grokforge mentions
        </h2>
        <span className="flex items-center gap-2">
          <LiveDot />
          <span className="text-[13px]" style={{ color: DIM }}>
            live
          </span>
        </span>
      </header>

      <div className="flex items-center justify-between gap-3 px-4 pb-3">
        <span className="min-w-0 text-[13px] leading-4" style={{ color: DIM }}>
          Auto-forge
          <span className="block" style={{ color: auto ? BLUE : DIM }}>
            {auto ? "New mentions run themselves" : "Off — forge each one by hand"}
          </span>
        </span>
        <Switch
          on={auto}
          onChange={onAuto}
          label="Automatically forge new mentions"
        />
      </div>

      {mentions.length === 0 ? (
        <div className="p-3 pt-0">
          <div className="rounded-xl p-3" style={{ border: `1px dashed ${SEAM}` }}>
            <div className="mb-2 text-[13px] leading-4" style={{ color: DIM }}>
              Example — reply @grokforge to any idea post
            </div>
            <div className="flex items-start gap-3">
              <Avatar name="You" handle="yourhandle" dashed />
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
            const handle = entry.mention.authorUsername;
            const name = displayName(entry.mention.authorName, handle);
            return (
              <li
                key={entry.mention.id}
                className={`flex items-start gap-3 px-4 py-3 transition-colors hover:bg-[rgba(231,233,234,0.03)] ${
                  fresh.includes(entry.mention.id) ? "gf-mention-in" : ""
                }`}
                style={{ borderTop: `1px solid ${SEAM}` }}
              >
                <Avatar name={entry.mention.authorName} handle={handle} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-1">
                    <span className="truncate text-[15px] font-bold" style={{ color: INK }}>
                      {name}
                    </span>
                    {isHandleFallback(name, handle) ? null : (
                      <span className="truncate text-[15px]" style={{ color: DIM }}>
                        @{handle}
                      </span>
                    )}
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

/**
 * The same card on a phone, where the right rail is gone: a pill in the
 * timeline that opens it. The audience moment — a mention landing live — has to
 * survive on the screen most of the room is holding.
 */
export function MentionStrip({
  open,
  onOpen,
  ...card
}: MentionWatchProps & { open: boolean; onOpen: (next: boolean) => void }): ReactNode {
  return (
    <div className="border-b lg:hidden" style={{ borderColor: SEAM }}>
      <WatchStyles />
      <button
        type="button"
        onClick={() => onOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-4 py-2.5 text-left transition-colors hover:bg-[rgba(231,233,234,0.03)]"
      >
        <span
          className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-[13px] font-bold"
          style={{ background: X.blueWash, color: BLUE }}
        >
          <LiveDot />
          @grokforge — live
        </span>
        {card.mentions.length ? (
          <span className="text-[13px]" style={{ color: DIM }}>
            {card.mentions.length}
          </span>
        ) : null}
        <span
          aria-hidden
          className="ml-auto transition-transform duration-150"
          style={{ color: DIM, transform: open ? "rotate(180deg)" : "none" }}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            focusable="false"
          >
            <path d="m4 6 4 4 4-4" />
          </svg>
        </span>
      </button>

      {open ? (
        <div className="px-2 pb-2">
          <MentionWatch {...card} />
        </div>
      ) : null}
    </div>
  );
}
