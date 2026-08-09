// Data layer for the /x surface: X's measured palette, the timeline model, and
// the adapters that turn either a captured foundry run or a live pipeline run
// into the same reply payload the thread renders.

import type { XPost } from "@forge/artifact-schema";
// Type-only: the 2MB capture archive must never enter the client graph. The
// server component at /x reads it and hands down the light index below.
import type { FoundryEntry } from "@/lib/foundry";
import { DEMO_POSTS } from "@/components/demo-posts";
import type { ForgeRunState } from "@/components/useForgeRun";

/** Measured from x.com — every color on this surface comes from here. */
export const X = {
  ground: "#000000",
  border: "#2f3336",
  ink: "#e7e9ea",
  dim: "#71767b",
  blue: "#1d9bf0",
  blueDeep: "#1a8cd8",
  blueWash: "rgba(29,155,240,0.1)",
  success: "#00ba7c",
  warn: "#ffd400",
  danger: "#f4212e",
  hover: "rgba(231,233,234,0.03)",
  navHover: "rgba(231,233,234,0.1)",
  field: "#202327",
  card: "#16181c",
  /** label on a filled blue or white control */
  white: "#ffffff",
  /** X's near-black, the label on the white Post button */
  onWhite: "#0f1419",
  /** the placeholder avatar disc and its glyph */
  avatar: "#333639",
  avatarInk: "#8b98a5",
  /** an off settings switch */
  switchOff: "#3e4144",
  font: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
} as const;

export type Verdict = "build" | "risky" | "skip";

export const VERDICT_WORD: Record<Verdict, string> = {
  build: "Build",
  risky: "Risky",
  skip: "Skip",
};

export const VERDICT_COLOR: Record<Verdict, string> = {
  build: X.success,
  risky: X.warn,
  skip: X.danger,
};

/** Everything the @grokforge reply needs, from a capture or a live run. */
export interface ForgeReply {
  replyText: string;
  verdict: Verdict;
  score: number;
  name: string;
  tagline: string;
  /** whether a prototype exists — known before its HTML has been fetched */
  hasPrototype: boolean;
  /** archive key, when this reply came from a capture; null for live runs */
  slug: string | null;
  prototypeHtml: string | null;
  heroDataUri: string | null;
}

/**
 * A capture with its two heavy fields (`prototypeHtml`, `heroDataUri` — ~2MB
 * across the archive) stripped off. This is what crosses the server/client
 * boundary; the payloads arrive later through `loadCaptureAssets`.
 */
export interface CaptureLite {
  slug: string;
  post: { authorUsername: string; authorName: string; text: string };
  verdict: Verdict;
  score: number;
  name: string;
  tagline: string;
  replyText: string;
  hasPrototype: boolean;
}

/** Server-side only: strip the archive down to what the shell renders eagerly. */
export function toCaptureIndex(entries: readonly FoundryEntry[]): CaptureLite[] {
  return entries.map((entry) => ({
    slug: entry.slug,
    post: {
      authorUsername: entry.post.authorUsername,
      authorName: entry.post.authorName,
      text: entry.post.text,
    },
    verdict: entry.verdict,
    score: entry.score,
    name: entry.name,
    tagline: entry.tagline,
    replyText: entry.replyText ?? "",
    hasPrototype: Boolean(entry.prototypeHtml),
  }));
}

export interface TimelineItem {
  post: XPost;
  /** captured run for this post, when one exists */
  captured: ForgeReply | null;
  /** the URL points at a real, fetchable post — required to start a live run */
  runnable: boolean;
}

export const GROKFORGE = {
  name: "Grok Forge",
  handle: "grokforge",
} as const;

// ---------- adapters ----------

function fromCapture(capture: CaptureLite): ForgeReply {
  return {
    replyText: capture.replyText,
    verdict: capture.verdict,
    score: capture.score,
    name: capture.name,
    tagline: capture.tagline,
    hasPrototype: capture.hasPrototype,
    slug: capture.slug,
    prototypeHtml: null,
    heroDataUri: null,
  };
}

/** Snapshot a finished live run, or null when it produced nothing to show. */
export function fromRunState(state: ForgeRunState): ForgeReply | null {
  const validation = state.validation;
  if (!validation) return null;
  return {
    replyText: state.reply?.text ?? validation.mvpRecommendation ?? "",
    verdict: validation.verdict,
    score: validation.score,
    name: state.spec?.name ?? "Prototype",
    tagline: state.spec?.tagline ?? validation.demand.summary,
    hasPrototype: Boolean(state.prototype?.html),
    slug: null,
    prototypeHtml: state.prototype?.html ?? null,
    heroDataUri: state.heroImage?.dataUri ?? null,
  };
}

// ---------- timeline ----------

function hash(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Foundry captures keep only the author and text of their source post. The
 * remaining post shape is derived deterministically from the slug so the same
 * numbers render on the server and on the client.
 */
const CAPTURE_EPOCH = Date.parse("2026-08-06T15:20:00Z");

function syntheticPost(capture: CaptureLite, index: number): XPost {
  const h = hash(capture.slug);
  const likes = 40 + (h % 460);
  return {
    id: `20${String(h).padStart(10, "0")}0000000`,
    url: `https://x.com/${capture.post.authorUsername}/status/20${String(h).padStart(10, "0")}0000000`,
    text: capture.post.text,
    authorUsername: capture.post.authorUsername,
    authorName: capture.post.authorName,
    createdAt: new Date(CAPTURE_EPOCH - (index + 1) * 19 * 3600 * 1000).toISOString(),
    metrics: {
      likes,
      replies: 6 + ((h >>> 3) % 54),
      reposts: 3 + ((h >>> 7) % 37),
      impressions: likes * (90 + (h % 80)),
      bookmarks: 2 + ((h >>> 11) % 24),
    },
  };
}

const DEMO_BY_USER = new Map(
  DEMO_POSTS.map((post) => [post.authorUsername.toLowerCase(), post] as const),
);

export function buildTimeline(captures: readonly CaptureLite[]): TimelineItem[] {
  const claimed = new Set<string>();

  const captured = captures.map((capture, index) => {
    const key = capture.post.authorUsername.toLowerCase();
    const demo = DEMO_BY_USER.get(key);
    if (demo) claimed.add(key);
    // A matching demo post carries the real id/url/metrics; the capture carries
    // the author's real display name and the post text as X served it.
    const post: XPost = demo
      ? {
          ...demo,
          text: capture.post.text,
          authorName: capture.post.authorName,
        }
      : syntheticPost(capture, index);
    return { post, captured: fromCapture(capture), runnable: Boolean(demo) };
  });

  const rest = DEMO_POSTS.filter(
    (post) => !claimed.has(post.authorUsername.toLowerCase()),
  ).map((post) => ({ post, captured: null, runnable: true }));

  return [...rest, ...captured];
}

/** The one post with a captured pipeline stream available for instant replay. */
export const REPLAY_POST_ID = "2080775894235480461";

// ---------- formatting ----------

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/** Absolute short date, in UTC, so server and client always agree. */
export function postDate(iso: string): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return "";
  const date = new Date(at);
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

/**
 * X's timeline stamp: seconds under a minute, then minutes, then hours, then
 * the absolute date once the post is a day old — with the year appended only
 * when it is not the current one.
 *
 * `now` is passed in rather than read here: the caller takes it once, on the
 * client, so every row in a render agrees and no row needs a ticking timer.
 */
export function xTimeAgo(iso: string, now: number): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return "";

  const seconds = Math.floor((now - at) / 1000);
  if (seconds < 60) return `${Math.max(0, seconds)}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;

  const date = new Date(at);
  const short = `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
  const year = date.getUTCFullYear();
  return year === new Date(now).getUTCFullYear() ? short : `${short}, ${year}`;
}

/**
 * X's count format: exact under a thousand, then one decimal that is dropped
 * once the mantissa reaches three digits — 1,204 → 1.2K, 19,481 → 19.4K,
 * 104,000 → 104K. Truncated, never rounded: X does not inflate a count.
 * (`Intl`'s compact notation rounds — 19,481 would read 19.5K — so the
 * arithmetic is done here instead.)
 */
export function xCount(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "0";
  const value = Math.floor(n);
  if (value < 1000) return String(value);

  for (const [scale, suffix] of [
    [1e9, "B"],
    [1e6, "M"],
    [1e3, "K"],
  ] as const) {
    if (value < scale) continue;
    const scaled = value / scale;
    if (scaled >= 100) return `${Math.floor(scaled)}${suffix}`;
    const tenths = Math.floor(scaled * 10) / 10;
    return `${Number.isInteger(tenths) ? tenths : tenths.toFixed(1)}${suffix}`;
  }
  return String(value);
}

/** Latin-1, plus the general punctuation block every system font covers. */
function coveredCodePoint(cp: number): boolean {
  return cp <= 0x00ff || (cp >= 0x2000 && cp <= 0x206f);
}

/**
 * X display names are free text, and a real slice of the timeline is written in
 * decorated Unicode ("ⱤɆ₳Ⱡ ฿Ɇ₦"). No installed font covers those code points,
 * so the browser assembles the name out of three fallback faces at three
 * different weights and it reads as damage. When most of a name sits outside
 * the covered range we show the handle instead — the only other identity X
 * guarantees — carrying the handle's own casing.
 */
export function displayName(name: string, handle: string): string {
  const trimmed = name.trim();
  const fallback = `@${handle}`;
  if (!trimmed) return fallback;

  let total = 0;
  let uncovered = 0;
  for (const char of trimmed) {
    const cp = char.codePointAt(0) ?? 0;
    if (cp <= 0x20) continue; // whitespace has no letterform to collide
    total += 1;
    if (!coveredCodePoint(cp)) uncovered += 1;
  }

  if (total === 0) return fallback;
  return uncovered / total > 0.4 ? fallback : trimmed;
}

/** True when `displayName` fell back, so a row can drop the duplicate handle. */
export function isHandleFallback(label: string, handle: string): boolean {
  return label === `@${handle}`;
}

const AVATAR_TINTS = [
  "#5b7083",
  "#7856a5",
  "#1d6f9c",
  "#8c6d3f",
  "#3f7d5a",
  "#9c4a5f",
  "#4a5b9c",
  "#6b6b3f",
];

export function avatarTint(seed: string): string {
  return AVATAR_TINTS[hash(seed) % AVATAR_TINTS.length];
}

/**
 * Initials for an avatar disc. X display names are full of emoji and decorated
 * letterforms, and slicing those by UTF-16 unit splits surrogate pairs — which
 * the server and the client then render differently. Letters and digits only,
 * counted by code point, with the handle as the fallback.
 */
export function xInitials(name: string, handle: string): string {
  const words = name
    .replace(/[^A-Za-z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return handle.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || "X";
}

export function clampScore(score: number): number {
  return Math.max(0, Math.min(100, Math.round(score)));
}
