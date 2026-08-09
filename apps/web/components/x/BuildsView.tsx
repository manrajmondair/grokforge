"use client";

// The Builds tab. X profiles list posts; a Forge profile lists what it shipped —
// a two-up grid of every build with a working prototype behind it.

import { VERDICT_COLOR, VERDICT_WORD, X, clampScore, type ForgeReply } from "./x-data";

export interface BuildItem {
  /** the post this build was forged from — the grid's stable key */
  postId: string;
  author: string;
  reply: ForgeReply;
}

interface BuildsViewProps {
  builds: BuildItem[];
  onOpen: (reply: ForgeReply) => void;
}

export function BuildsView({ builds, onOpen }: BuildsViewProps) {
  if (builds.length === 0) {
    return (
      <p className="px-4 py-10 text-[15px] leading-5" style={{ color: X.dim }}>
        No builds yet. Forge a post and it lands here.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 p-3">
      {builds.map(({ postId, author, reply }) => {
        const tone = VERDICT_COLOR[reply.verdict];
        return (
          <button
            key={postId}
            type="button"
            onClick={() => onOpen(reply)}
            className="flex flex-col overflow-hidden rounded-2xl border text-left transition-colors hover:bg-[rgba(231,233,234,0.03)]"
            style={{ borderColor: X.border }}
          >
            {reply.heroDataUri ? (
              <img
                src={reply.heroDataUri}
                alt={reply.name}
                className="h-[112px] w-full border-b object-cover"
                style={{ borderColor: X.border }}
              />
            ) : (
              // The archive chunk has not landed yet — hold the frame so the
              // grid does not reflow under the pointer when it does.
              <span
                aria-hidden
                className="h-[112px] w-full border-b"
                style={{ borderColor: X.border, background: X.card }}
              />
            )}

            <span className="flex min-w-0 flex-1 flex-col px-3 py-2.5">
              <span
                className="truncate text-[15px] font-bold leading-5"
                style={{ color: X.ink }}
              >
                {reply.name}
              </span>
              <span
                className="mt-0.5 line-clamp-2 text-[13px] leading-4"
                style={{ color: X.dim }}
              >
                {reply.tagline}
              </span>

              <span className="mt-2 flex items-center gap-1.5 text-[13px] leading-4">
                <span
                  aria-hidden
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ background: tone }}
                />
                <span style={{ color: X.dim }}>
                  {VERDICT_WORD[reply.verdict]} {clampScore(reply.score)}/100
                </span>
              </span>
              <span
                className="mt-0.5 truncate text-[13px] leading-4"
                style={{ color: X.dim }}
              >
                @{author}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
