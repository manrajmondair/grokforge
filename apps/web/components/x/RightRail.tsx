"use client";

// Right rail: search, the live @grokforge mention watch, and a trends card
// whose trends are the runs this account has already forged.

import MentionWatch, { type MentionWatchProps } from "./MentionWatch";
import { IconSearch } from "./icons";
import { VERDICT_COLOR, VERDICT_WORD, X, clampScore, type Verdict } from "./x-data";

export interface TrendItem {
  postId: string;
  name: string;
  author: string;
  verdict: Verdict;
  score: number;
}

interface RightRailProps {
  /** everything the mention card needs, owned by the shell */
  watch: MentionWatchProps;
  trends: TrendItem[];
  onOpenTrend: (postId: string) => void;
}

const FOOTER_LINKS = [
  "Terms of Service",
  "Privacy Policy",
  "Cookie Policy",
  "Accessibility",
  "Ads info",
  "More",
];

export function RightRail({ watch, trends, onOpenTrend }: RightRailProps) {
  return (
    <aside className="sticky top-0 ml-4 hidden h-screen w-[350px] shrink-0 flex-col overflow-y-auto pb-10 lg:flex">
      <div className="sticky top-0 z-10 pb-2 pt-1" style={{ background: X.ground }}>
        <div
          className="flex h-11 items-center gap-3 rounded-full px-4"
          style={{ background: X.field, color: X.dim }}
        >
          <IconSearch size={18} />
          <span className="text-[15px]">Search</span>
        </div>
      </div>

      <div className="mt-2">
        <MentionWatch {...watch} />
      </div>

      <section
        className="mt-4 overflow-hidden rounded-2xl"
        style={{ background: X.card }}
      >
        <h2
          className="px-4 pb-2 pt-3 text-[20px] font-extrabold"
          style={{ color: X.ink }}
        >
          What&apos;s happening
        </h2>

        {trends.map((trend) => (
          <button
            key={trend.postId}
            type="button"
            onClick={() => onOpenTrend(trend.postId)}
            className="block w-full px-4 py-3 text-left transition-colors hover:bg-[rgba(231,233,234,0.03)]"
          >
            <span className="block text-[13px] leading-4" style={{ color: X.dim }}>
              Forged · Trending
            </span>
            <span
              className="mt-0.5 block truncate text-[15px] font-bold leading-5"
              style={{ color: X.ink }}
            >
              {trend.name} forged from @{trend.author}
            </span>
            <span className="mt-0.5 flex items-center gap-1.5 text-[13px] leading-4">
              <span
                aria-hidden
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: VERDICT_COLOR[trend.verdict] }}
              />
              <span style={{ color: X.dim }}>
                {VERDICT_WORD[trend.verdict]} {clampScore(trend.score)}/100
              </span>
            </span>
          </button>
        ))}

        <div
          className="cursor-pointer px-4 py-3 text-[15px] transition-colors hover:bg-[rgba(231,233,234,0.03)]"
          style={{ color: X.blue }}
        >
          Show more
        </div>
      </section>

      <nav className="mt-4 flex flex-wrap gap-x-3 gap-y-1 px-4 text-[13px]">
        {FOOTER_LINKS.map((link) => (
          <span key={link} style={{ color: X.dim }}>
            {link}
          </span>
        ))}
        <span style={{ color: X.dim }}>© 2026 X Corp.</span>
      </nav>
    </aside>
  );
}
