import type { XPost } from "@forge/artifact-schema";

/**
 * Curated launch pad. These are real posts; metrics on every entry except
 * @brian_lovin are rounded approximations, since the X search endpoint is
 * aggressively rate limited and exact counts may not be retrievable at demo time.
 */
export const DEMO_POSTS: XPost[] = [
  {
    id: "2085516343911305301",
    url: "https://x.com/brian_lovin/status/2085516343911305301",
    text: "Someone should make an app that's only sidebars.",
    authorUsername: "brian_lovin",
    authorName: "Brian Lovin",
    createdAt: "2026-08-07T00:00:18Z",
    metrics: {
      likes: 91,
      replies: 18,
      reposts: 4,
      impressions: 19481,
      bookmarks: 11,
    },
  },
  {
    id: "2081017285829861502",
    url: "https://x.com/iamnotstatic/status/2081017285829861502",
    text: "startup employees are sitting on billions in equity they can't touch for a decade\nsomeone should build an app that lets you spend it instantly. rent, flights, groceries, straight from your cap table\ntell me why this wouldn't work",
    authorUsername: "iamnotstatic",
    authorName: "Abdulfatai | Blockradar",
    createdAt: "2026-07-28T00:00:00Z",
    metrics: {
      likes: 120,
      replies: 30,
      reposts: 10,
      impressions: 24000,
      bookmarks: 20,
    },
  },
  {
    id: "2082320971848208688",
    url: "https://x.com/sockspuns/status/2082320971848208688",
    text: "Someone should make an app/plugin that lets you use the back camera to take a photo and the front camera for your face tracking so you can take travel photos with your model.",
    authorUsername: "sockspuns",
    authorName: "SVA Social Bun",
    createdAt: "2026-07-31T00:00:00Z",
    metrics: {
      likes: 80,
      replies: 15,
      reposts: 6,
      impressions: 17000,
      bookmarks: 14,
    },
  },
  {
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
  },
];

export function initialsOf(name: string): string {
  const parts = name
    .replace(/[|·].*$/, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "??";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[1]![0]!).toUpperCase();
}

const COMPACT = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

export function compactNumber(n: number): string {
  if (!Number.isFinite(n)) return "0";
  return COMPACT.format(n);
}
