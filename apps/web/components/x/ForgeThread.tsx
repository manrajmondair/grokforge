"use client";

// The payoff: @grokforge's threaded reply, rendered as X renders any verified
// account's reply — copy, verdict, and the prototype as a link card.

import { Action, ForgeAvatar, RichText } from "./bits";
import {
  IconLike,
  IconReply,
  IconRepost,
  IconShare,
  IconVerified,
  IconViews,
} from "./icons";
import {
  GROKFORGE,
  VERDICT_COLOR,
  VERDICT_WORD,
  X,
  clampScore,
  xCount,
  type ForgeReply,
} from "./x-data";

interface ForgeThreadProps {
  reply: ForgeReply;
  /** deterministic engagement for the reply row */
  seed: number;
  onOpenPrototype: () => void;
}

export function ForgeThread({ reply, seed, onOpenPrototype }: ForgeThreadProps) {
  const score = clampScore(reply.score);
  const tone = VERDICT_COLOR[reply.verdict];
  const likes = 120 + (seed % 900);

  return (
    <div className="flex gap-3 px-4 pb-2">
      <div className="flex w-10 shrink-0 flex-col items-center">
        <ForgeAvatar />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1 text-[15px] leading-5">
          <span className="font-bold" style={{ color: X.ink }}>
            {GROKFORGE.name}
          </span>
          <span aria-hidden style={{ color: X.blue }}>
            <IconVerified size={17} />
          </span>
          <span className="truncate" style={{ color: X.dim }}>
            @{GROKFORGE.handle}
          </span>
          <span style={{ color: X.dim }}>·</span>
          <span className="shrink-0" style={{ color: X.dim }}>
            1m
          </span>
        </div>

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
            style={{ background: tone }}
          />
          <span style={{ color: X.dim }}>
            Verdict:{" "}
            <span className="font-bold" style={{ color: tone }}>
              {VERDICT_WORD[reply.verdict]}
            </span>{" "}
            {score}/100
          </span>
        </p>

        {reply.hasPrototype ? (
          <button
            type="button"
            onClick={onOpenPrototype}
            className="mt-3 block w-full overflow-hidden rounded-2xl border text-left transition-colors hover:bg-[rgba(231,233,234,0.03)]"
            style={{ borderColor: X.border }}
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
              <span className="block text-[15px] leading-5" style={{ color: X.dim }}>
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
              <span
                className="mt-2 inline-flex items-center gap-1 text-[13px] font-bold leading-4"
                style={{ color: X.blue }}
              >
                View prototype
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 12 12"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                  focusable="false"
                >
                  <path d="M4.25 2.5 7.75 6l-3.5 3.5" />
                </svg>
              </span>
            </span>
          </button>
        ) : (
          <p className="mt-2 text-[15px] leading-5" style={{ color: X.dim }}>
            No prototype — the idea was rejected before build.
          </p>
        )}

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
  );
}
