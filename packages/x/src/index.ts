import type { XPost } from "@forge/artifact-schema";
import type {
  RawIncludes,
  RawTweet,
  TweetLookupResponse,
  TweetSearchResponse,
} from "./api-types";
import { DEMO_POSTS, findDemoPost } from "./demo";

export { DEMO_POSTS };
export type { XPost };
export { searchMentions, type XMention } from "./mentions";
export { postReply, postingConfigured, type PostReplyResult } from "./post";
export { uploadVideo, type UploadPhase, type UploadVideoResult } from "./media";

const API_BASE = "https://api.x.com/2";
const TWEET_FIELDS = "public_metrics,created_at";
const USER_FIELDS = "username,name";

const searchCache = new Map<string, XPost[]>();

class RateLimitedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RateLimitedError";
  }
}

function bearer(): string {
  const token = process.env.X_BEARER_TOKEN;
  if (!token) throw new Error("X_BEARER_TOKEN is not set");
  return token;
}

/**
 * Accepts an x.com/twitter.com status URL (with or without scheme, query
 * string, or trailing segments) or a bare numeric id.
 */
export function parsePostUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (/^\d{5,25}$/.test(trimmed)) return trimmed;

  const match = trimmed.match(
    /(?:^|\/\/|\s)(?:www\.|mobile\.)?(?:x|twitter)\.com\/[^/\s]+\/(?:status|statuses)\/(\d{5,25})/i,
  );
  if (match && match[1]) return match[1];

  return null;
}

function usersById(includes: RawIncludes | undefined): Map<string, { username: string; name: string }> {
  const map = new Map<string, { username: string; name: string }>();
  for (const user of includes?.users ?? []) {
    map.set(user.id, { username: user.username, name: user.name });
  }
  return map;
}

function toXPost(
  tweet: RawTweet,
  users: Map<string, { username: string; name: string }>,
): XPost {
  const author = tweet.author_id ? users.get(tweet.author_id) : undefined;
  const username = author?.username ?? "unknown";
  const metrics = tweet.public_metrics ?? {};
  return {
    id: tweet.id,
    url: `https://x.com/${username}/status/${tweet.id}`,
    text: tweet.text,
    authorUsername: username,
    authorName: author?.name ?? username,
    createdAt: tweet.created_at ?? new Date().toISOString(),
    metrics: {
      likes: metrics.like_count ?? 0,
      replies: metrics.reply_count ?? 0,
      reposts: metrics.retweet_count ?? 0,
      impressions: metrics.impression_count ?? 0,
      bookmarks: metrics.bookmark_count ?? 0,
    },
  };
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${bearer()}`,
      Accept: "application/json",
    },
  });

  if (res.status === 429) {
    throw new RateLimitedError("X API rate limit reached");
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`X API ${res.status} ${res.statusText}${body ? `: ${body.slice(0, 300)}` : ""}`);
  }
  return (await res.json()) as T;
}

export async function fetchPost(urlOrId: string): Promise<XPost> {
  const id = parsePostUrl(urlOrId);
  if (!id) {
    throw new Error(`Could not parse an X post id from "${urlOrId}"`);
  }

  try {
    const url =
      `${API_BASE}/tweets/${id}` +
      `?tweet.fields=${encodeURIComponent(TWEET_FIELDS)}` +
      `&expansions=author_id&user.fields=${encodeURIComponent(USER_FIELDS)}`;
    const json = await getJson<TweetLookupResponse>(url);
    if (!json.data) {
      const detail = json.errors?.[0]?.detail ?? json.errors?.[0]?.title;
      throw new Error(detail ? `X API returned no post: ${detail}` : "X API returned no post");
    }
    return toXPost(json.data, usersById(json.includes));
  } catch (err) {
    const fallback = findDemoPost(id);
    if (fallback) return fallback;
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(`Failed to fetch X post ${id}: ${reason}`);
  }
}

export async function searchDemand(query: string, maxResults = 10): Promise<XPost[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const fullQuery = /-is:retweet/.test(trimmed) ? trimmed : `${trimmed} -is:retweet lang:en`;
  const capped = Math.min(Math.max(maxResults, 10), 100);
  const cacheKey = `${fullQuery}::${capped}`;

  const cached = searchCache.get(cacheKey);
  if (cached) return cached;

  try {
    const url =
      `${API_BASE}/tweets/search/recent` +
      `?query=${encodeURIComponent(fullQuery)}` +
      `&max_results=${capped}` +
      `&tweet.fields=${encodeURIComponent(TWEET_FIELDS)}` +
      `&expansions=author_id&user.fields=${encodeURIComponent(USER_FIELDS)}`;
    const json = await getJson<TweetSearchResponse>(url);
    const users = usersById(json.includes);
    const posts = (json.data ?? []).slice(0, maxResults).map((t) => toXPost(t, users));
    searchCache.set(cacheKey, posts);
    return posts;
  } catch (err) {
    // Demand evidence is supplemental: a failed search degrades the run, it
    // must not abort it. Only rate limits are cached, so transient failures
    // can be retried.
    if (err instanceof RateLimitedError) searchCache.set(cacheKey, []);
    return [];
  }
}
