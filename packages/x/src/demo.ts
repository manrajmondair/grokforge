import type { XPost } from "@forge/artifact-schema";

/**
 * Embedded fallback posts. The recent-search and lookup endpoints rate-limit
 * aggressively on the free tier, so the demo path must work without network.
 * Metrics for every post except brian_lovin are rounded approximations.
 */
export const DEMO_POSTS: XPost[] = [
  {
    id: "2081017285829861502",
    url: "https://x.com/iamnotstatic/status/2081017285829861502",
    text:
      "startup employees are sitting on billions in equity they can't touch for a decade\n" +
      "someone should build an app that lets you spend it instantly. rent, flights, groceries, straight from your cap table\n" +
      "tell me why this wouldn't work",
    authorUsername: "iamnotstatic",
    authorName: "Abdulfatai | Blockradar",
    createdAt: "2026-08-03T09:12:00Z",
    metrics: {
      likes: 120,
      replies: 30,
      reposts: 10,
      impressions: 25000,
      bookmarks: 20,
    },
  },
  {
    id: "2082320971848208688",
    url: "https://x.com/sockspuns/status/2082320971848208688",
    text:
      "Someone should make an app/plugin that lets you use the back camera to take a photo " +
      "and the front camera for your face tracking so you can take travel photos with your model.",
    authorUsername: "sockspuns",
    authorName: "SVA Social Bun",
    createdAt: "2026-08-04T17:40:00Z",
    metrics: {
      likes: 80,
      replies: 15,
      reposts: 5,
      impressions: 18000,
      bookmarks: 10,
    },
  },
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
    id: "2080775894235480461",
    url: "https://x.com/AtRealBen/status/2080775894235480461",
    text:
      "Someone should make an app that shows where all these flock cameras are going up " +
      "so that we can make sure nobody damages them…",
    authorUsername: "AtRealBen",
    authorName: "Ben",
    createdAt: "2026-08-02T21:05:00Z",
    metrics: {
      likes: 200,
      replies: 40,
      reposts: 25,
      impressions: 40000,
      bookmarks: 15,
    },
  },
];

export function findDemoPost(id: string): XPost | undefined {
  return DEMO_POSTS.find((p) => p.id === id);
}
