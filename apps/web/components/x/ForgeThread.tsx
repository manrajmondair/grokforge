"use client";

// The payoff: @grokforge's threaded reply, rendered as X renders any verified
// account's reply — copy, verdict, and the build as a rich card.
//
// The card is the vision's: a hero, then the chip row every Forge result carries
// — LIVE APP · CODE · DOCS · FORK. A fork of this build is the same component
// again, one version number further down the thread.

import { useState, type ReactNode } from "react";
import { Action, ForgeAvatar, RichText } from "./bits";
import { CommunityRoadmap } from "./CommunityRoadmap";
import { ForkComposer } from "./ForkComposer";
import { RunStrip } from "./RunStrip";
import {
  IconFork,
  IconLike,
  IconReply,
  IconRepost,
  IconShare,
  IconVerified,
  IconViews,
} from "./icons";
import type { ForkThread } from "./useForkRun";
import {
  GROKFORGE,
  VERDICT_COLOR,
  VERDICT_WORD,
  X,
  xCount,
  type ForgeReply,
} from "./x-data";

/** The identity line every @grokforge reply opens with. */
function ThreadHead({ stamp }: { stamp: string }) {
  return (
    <div className="flex items-center gap-1 text-[15px] leading-5">
      <span className="font-bold" style={{ color: X.ink }}>
        {GROKFORGE.name}
      </span>
      <span aria-hidden style={{ color: X.xaiOrange }}>
        <IconVerified size={17} />
      </span>
      <span className="truncate" style={{ color: X.dim }}>
        @{GROKFORGE.handle}
      </span>
      <span style={{ color: X.dim }}>·</span>
      <span className="shrink-0" style={{ color: X.dim }}>
        {stamp}
      </span>
    </div>
  );
}

interface ChipProps {
  label: string;
  onClick: () => void;
  /** the card's one primary action, which carries the orange accent */
  accent?: boolean;
}

/** One rich-card action. 13px, medium, dim until the pointer finds it. */
function Chip({ label, onClick, accent = false }: ChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        accent
          ? "shrink-0 text-[13px] leading-4 tracking-[0.02em] transition-opacity hover:opacity-80"
          : "shrink-0 text-[13px] leading-4 tracking-[0.02em] transition-colors hover:text-[#e7e9ea]"
      }
      style={{ color: accent ? X.xaiOrange : X.dim, fontWeight: accent ? 700 : 500 }}
    >
      {label}
    </button>
  );
}

function Hairline() {
  return (
    <span
      aria-hidden
      className="h-3 w-px shrink-0"
      style={{ background: X.border }}
    />
  );
}

export interface ForgeThreadProps {
  reply: ForgeReply;
  /** deterministic engagement for the reply row */
  seed: number;
  /** true once a fork can actually be started from this build */
  canFork: boolean;
  /** a fork is already streaming somewhere on the surface */
  forkBusy: boolean;
  onOpenPrototype: () => void;
  onDownloadCode: () => void;
  onOpenDocs: () => void;
  onFork: (instruction: string) => void;
}

export function ForgeThread({
  reply,
  seed,
  canFork,
  forkBusy,
  onOpenPrototype,
  onDownloadCode,
  onOpenDocs,
  onFork,
}: ForgeThreadProps) {
  const [forkOpen, setForkOpen] = useState(false);
  const [focusKey, setFocusKey] = useState(0);
  /** a community request routed into the composer; "" for a fork typed from scratch */
  const [forkSeed, setForkSeed] = useState("");

  const tone = VERDICT_COLOR[reply.verdict];
  const likes = 120 + (seed % 900);
  const forkable = canFork && reply.hasPrototype;

  function openFork() {
    setForkSeed("");
    setForkOpen(true);
    setFocusKey((n) => n + 1);
  }

  function submitFork(instruction: string) {
    setForkOpen(false);
    onFork(instruction);
  }

  return (
    <>
      <div className="flex gap-3 px-4 pb-2">
        <div className="flex w-10 shrink-0 flex-col items-center">
          <ForgeAvatar />
        </div>

        <div className="min-w-0 flex-1">
          <ThreadHead stamp={reply.version > 1 ? `V${reply.version}` : "1m"} />

          {reply.forkedFrom ? (
            <p className="mt-0.5 text-[13px] leading-4" style={{ color: X.dim }}>
              Forked from V{reply.version - 1} — &ldquo;{reply.forkedFrom}&rdquo;
            </p>
          ) : null}

          {reply.replyText ? (
            <p
              className="mt-0.5 whitespace-pre-wrap text-[15px] leading-5"
              style={{ color: X.ink }}
            >
              <RichText text={reply.replyText} />
            </p>
          ) : null}

          <p className="mt-2 flex items-center gap-2 text-[15px] leading-5">
            <span
              aria-hidden
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ background: tone, boxShadow: `0 0 6px ${tone}` }}
            />
            <span style={{ color: X.dim }}>
              Verdict:{" "}
              <span className="font-bold" style={{ color: tone }}>
                {VERDICT_WORD[reply.verdict]}
              </span>
            </span>
          </p>

          {reply.hasPrototype ? (
            <div
              className="mt-3 overflow-hidden rounded-2xl border transition-shadow hover:shadow-[0_0_20px_rgba(255,107,53,0.06)]"
              style={{ borderColor: X.border }}
            >
              <button
                type="button"
                onClick={onOpenPrototype}
                className="block w-full text-left transition-colors hover:bg-[rgba(231,233,234,0.03)]"
              >
                {reply.heroDataUri ? (
                  <img
                    src={reply.heroDataUri}
                    alt={reply.name}
                    className="h-[190px] w-full border-b object-cover"
                    style={{ borderColor: X.border }}
                  />
                ) : null}
                <span className="block px-3 py-2.5">
                  <span
                    className="block text-[15px] leading-5"
                    style={{ color: X.dim }}
                  >
                    grokforge.x
                  </span>
                  <span
                    className="mt-0.5 block truncate text-[15px] leading-5"
                    style={{ color: X.ink }}
                  >
                    {reply.name}
                  </span>
                  <span
                    className="mt-0.5 block line-clamp-2 text-[15px] leading-5"
                    style={{ color: X.dim }}
                  >
                    {reply.tagline}
                  </span>
                </span>
              </button>

              {/* The vision's rich-card row. Every Forge result carries it. */}
              <div
                className="flex items-center gap-2 overflow-x-auto border-t px-3 py-2"
                style={{ borderColor: X.border }}
              >
                <Chip label="LIVE APP" onClick={onOpenPrototype} accent />
                <Hairline />
                <Chip label="CODE" onClick={onDownloadCode} />
                <Hairline />
                <Chip label="DOCS" onClick={onOpenDocs} />
                {forkable ? (
                  <>
                    <Hairline />
                    <Chip label="FORK" onClick={openFork} />
                  </>
                ) : null}
              </div>
            </div>
          ) : (
            <p className="mt-2 text-[15px] leading-5" style={{ color: X.dim }}>
              No prototype — the idea was rejected before build.
            </p>
          )}

          {forkable ? (
            <button
              type="button"
              onClick={openFork}
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] font-bold leading-4 transition-colors hover:border-[#ff6b35] hover:bg-[rgba(255,107,53,0.1)] hover:text-[#ff6b35]"
              style={{ borderColor: X.border, color: X.dim }}
            >
              <IconFork size={14} />
              Fork build
            </button>
          ) : null}

          {/* The thread under the source post, read as a roadmap. Picking a
              request opens the fork composer with it already typed. */}
          {forkable && reply.post ? (
            <CommunityRoadmap
              postId={reply.post.id}
              onForkRequest={(title) => {
                setForkSeed(title);
                setForkOpen(true);
                setFocusKey((n) => n + 1);
              }}
            />
          ) : null}

          <div className="mt-2 flex max-w-[460px] items-center justify-between">
            <Action
              icon={<IconReply />}
              label="Reply"
              count={xCount(8 + (seed % 40))}
              tone="blue"
            />
            <Action
              icon={<IconRepost />}
              label="Repost"
              count={xCount(20 + (seed % 200))}
              tone="green"
            />
            <Action
              icon={<IconLike />}
              label="Like"
              count={xCount(likes)}
              tone="red"
            />
            <span className="hidden min-[500px]:block">
              <Action
                icon={<IconViews />}
                label="Views"
                count={xCount(likes * 74)}
                tone="blue"
              />
            </span>
            <Action icon={<IconShare />} label="Share" tone="blue" />
          </div>
        </div>
      </div>

      {forkable && forkOpen ? (
        <ForkComposer
          name={reply.name}
          seed={forkSeed}
          focusKey={focusKey}
          busy={forkBusy}
          onSubmit={submitFork}
          onCancel={() => setForkOpen(false)}
        />
      ) : null}
    </>
  );
}

/**
 * A fork mid-flight: the reply header it will become, the instruction driving
 * it, and the same run strip the first build streams through.
 */
export function ForkPending({ fork }: { fork: ForkThread }): ReactNode {
  return (
    <>
      <div className="flex gap-3 px-4 pb-1">
        <div className="flex w-10 shrink-0 flex-col items-center">
          <ForgeAvatar />
        </div>
        <div className="min-w-0 flex-1">
          <ThreadHead stamp={`V${fork.version}`} />
          <p className="mt-0.5 text-[15px] leading-5" style={{ color: X.ink }}>
            Forking {fork.parentName} — &ldquo;{fork.instruction}&rdquo;
          </p>
        </div>
      </div>
      <RunStrip state={fork.state} error={fork.error} />
    </>
  );
}
