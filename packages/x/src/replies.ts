import type { XPost } from "@forge/artifact-schema";
import type { RawIncludes, RawTweet, TweetSearchResponse } from "./api-types";

/**
 * The replies under one post, read as a conversation.
 *
 * This is the community half of the product: the thread under a forged build is
 * where the next version gets specified, so the roadmap reader needs the whole
 * conversation rather than the single post that started it. Every failure path
 * returns an empty list — a thread with no readable replies is a panel that
 * stays quiet, never a run that falls over.
 *
 * Two endpoints, in order. Recent search covers the last seven days and is the
 * one every access tier can call; the full archive answers for anything older,
 * which is most of what a shipped build points back at. Nothing here is cached —
 * the caller owns that.
 */

const API_BASE = "https://api.x.com/2";
const TWEET_FIELDS = "public_metrics,created_at";
const EXPANSIONS = "author_id";
const USER_FIELDS = "username,name";

const DEFAULT_CAP = 40;
/** Both search endpoints reject a max_results outside this band. */
const MIN_PAGE = 10;
const MAX_PAGE = 100;

function bearer(): string {
  const token = process.env.X_BEARER_TOKEN;
  if (!token) throw new Error("X_BEARER_TOKEN is not set");
  return token;
}

function usersById(
  includes: RawIncludes | undefined,
): Map<string, { username: string; name: string }> {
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

async function search(
  window: "recent" | "all",
  conversationId: string,
  page: number,
): Promise<TweetSearchResponse | null> {
  const url =
    `${API_BASE}/tweets/search/${window}` +
    `?query=${encodeURIComponent(`conversation_id:${conversationId}`)}` +
    `&max_results=${page}` +
    `&tweet.fields=${encodeURIComponent(TWEET_FIELDS)}` +
    `&expansions=${encodeURIComponent(EXPANSIONS)}` +
    `&user.fields=${encodeURIComponent(USER_FIELDS)}`;

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${bearer()}`,
      Accept: "application/json",
    },
  });
  // 429 and 403 are both routine here — one is the quota, the other is an
  // access tier without the archive. Either way the caller gets what the other
  // window returned, or nothing.
  if (!res.ok) return null;
  return (await res.json()) as TweetSearchResponse;
}

/**
 * Up to `cap` replies in `conversationId`, loudest first. The root post rides
 * along in its own conversation and is dropped; ordering is by the engagement
 * the thread itself gave each reply, so a request the crowd already agreed with
 * is read before the rest.
 */
export async function fetchThreadReplies(
  conversationId: string,
  cap: number = DEFAULT_CAP,
): Promise<XPost[]> {
  const id = conversationId.trim();
  if (!/^\d{5,25}$/.test(id)) return [];

  const wanted = Math.min(Math.max(1, Math.floor(cap)), MAX_PAGE);
  const page = Math.min(MAX_PAGE, Math.max(MIN_PAGE, wanted));

  try {
    let json = await search("recent", id, page);
    if (!json || (json.data ?? []).length === 0) {
      json = await search("all", id, page);
    }
    if (!json) return [];

    const users = usersById(json.includes);
    const out: XPost[] = [];
    const seen = new Set<string>();

    for (const tweet of json.data ?? []) {
      if (!tweet?.id || typeof tweet.text !== "string") continue;
      if (tweet.id === id || seen.has(tweet.id)) continue;
      seen.add(tweet.id);
      out.push(toXPost(tweet, users));
    }

    out.sort(
      (a, b) =>
        b.metrics.likes + b.metrics.replies - (a.metrics.likes + a.metrics.replies),
    );
    return out.slice(0, wanted);
  } catch {
    return [];
  }
}
