// Data layer for the /x surface: X's measured palette, the timeline model, and
// the adapters that turn either a captured foundry run or a live pipeline run
// into the same reply payload the thread renders.
//
// xAI design language: pure black ground, #FCFCFC text, #FF6B35 orange accent,
// #2196F3 blue accent. The X chrome keeps its native palette; Forge-owned
// surfaces use the xAI orange.

import type { XPost } from "@forge/artifact-schema";
import type { FoundryEntry } from "@/lib/foundry";
import { DEMO_POSTS } from "@/components/demo-posts";
import type { ForgeRunState } from "@/components/useForgeRun";

/** Measured from x.com — every color on the X chrome comes from here. */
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
  white: "#ffffff",
  onWhite: "#0f1419",
  avatar: "#333639",
  avatarInk: "#8b98a5",
  switchOff: "#3e4144",
  font: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  /** xAI orange — the Forge accent inside the X shell */
  xaiOrange: "#ff6b35",
  xaiOrangeWash: "rgba(255,107,53,0.1)",
} as const;

export type Verdict = "build" | "risky" | "skip";

export const VERDICT_WORD: Record<Verdict, string> = {
  build: "Build",
  risky: "Risky",
  skip: "Skip",
};

export const VERDICT_COLOR: Record<Verdict, string> = {
  build: X.success,
  risky: X.xaiOrange,
  skip: X.danger,
};

/** Everything the @grokforge reply needs, from a capture or a live run. */
export interface ForgeReply {
  replyText: string;
  verdict: Verdict;
  score: number;
  name: string;
  tagline: string;
  hasPrototype: boolean;
  slug: string | null;
  prototypeHtml: string | null;
  heroDataUri: string | null;
}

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
  captured: ForgeReply | null;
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

export const REPLAY_POST_ID = "2080775894235480461";

// ---------- formatting ----------

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export function postDate(iso: string): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return "";
  const date = new Date(at);
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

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

function coveredCodePoint(cp: number): boolean {
  return cp <= 0x00ff || (cp >= 0x2000 && cp <= 0x206f);
}

export function displayName(name: string, handle: string): string {
  const trimmed = name.trim();
  const fallback = `@${handle}`;
  if (!trimmed) return fallback;

  let total = 0;
  let uncovered = 0;
  for (const char of trimmed) {
    const cp = char.codePointAt(0) ?? 0;
    if (cp <= 0x20) continue;
    total += 1;
    if (!coveredCodePoint(cp)) uncovered += 1;
  }

  if (total === 0) return fallback;
  return uncovered / total > 0.4 ? fallback : trimmed;
}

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
