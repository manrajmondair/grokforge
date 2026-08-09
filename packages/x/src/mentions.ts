import type { XPost } from "@forge/artifact-schema";
import type { RawIncludes, RawTweet } from "./api-types";

/**
 * Live @handle mention watching via recent search.
 *
 * This is the inbound half of the product: someone tags the bot on a post and
 * the forge picks up the *parent* of that mention (the actual idea), not the
 * summons itself. Every failure path returns an empty batch and carries the
 * caller's cursor forward — a mention feed that throws would take a polling UI
 * down with it, and the search endpoint is the most rate-limited surface we
 * touch. The caller owns cadence; nothing here is cached or memoized.
 */

const API_BASE = "https://api.x.com/2";
const TWEET_FIELDS = "public_metrics,created_at,referenced_tweets";
const EXPANSIONS = "referenced_tweets.id,author_id";
const USER_FIELDS = "username,name";
const MAX_RESULTS = 10;

export interface XMention {
  /** the post that tagged the handle */
  mention: XPost;
  /** the post it replied to / quoted — the thing worth forging */
  parent: XPost | null;
}

interface RawReference {
  type: string;
  id: string;
}

interface RawMentionTweet extends RawTweet {
  referenced_tweets?: RawReference[];
}

interface RawMentionIncludes extends RawIncludes {
  tweets?: RawMentionTweet[];
}

interface MentionSearchResponse {
  data?: RawMentionTweet[];
  includes?: RawMentionIncludes;
  meta?: { newest_id?: string; result_count?: number };
}

function bearer(): string {
  const token = process.env.X_BEARER_TOKEN;
  if (!token) throw new Error("X_BEARER_TOKEN is not set");
  return token;
}

function usersById(
  includes: RawMentionIncludes | undefined,
): Map<string, { username: string; name: string }> {
  const map = new Map<string, { username: string; name: string }>();
  for (const user of includes?.users ?? []) {
    map.set(user.id, { username: user.username, name: user.name });
  }
  return map;
}

function toXPost(
  tweet: RawMentionTweet,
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

/** Snowflake ids are numeric strings: longer wins, else lexical compare. */
function isNewer(candidate: string, current: string | null): boolean {
  if (!current) return true;
  if (candidate.length !== current.length) return candidate.length > current.length;
  return candidate > current;
}

/**
 * One poll of `@handle -is:retweet`. Never throws: on a 429, a transport
 * failure, or a malformed payload it yields no mentions and the cursor the
 * caller passed in, so the next poll asks for the same window again.
 */
export async function searchMentions(
  handle: string,
  sinceId?: string,
): Promise<{ mentions: XMention[]; newestId: string | null }> {
  // Accepts a single handle or a comma-separated list — the query ORs them so
  // the watcher hears every name the forge has answered to.
  const handles = handle
    .split(",")
    .map((h) => h.trim().replace(/^@+/, ""))
    .filter(Boolean);
  const clean = handles[0] ?? "";
  const cursor = sinceId && /^\d{5,25}$/.test(sinceId) ? sinceId : undefined;
  const quiet: { mentions: XMention[]; newestId: string | null } = {
    mentions: [],
    newestId: cursor ?? null,
  };
  if (!clean) return quiet;

  try {
    const tag =
      handles.length > 1
        ? `(${handles.map((h) => `@${h}`).join(" OR ")})`
        : `@${clean}`;
    const query = `${tag} -is:retweet`;
    const url =
      `${API_BASE}/tweets/search/recent` +
      `?query=${encodeURIComponent(query)}` +
      `&max_results=${MAX_RESULTS}` +
      `&tweet.fields=${encodeURIComponent(TWEET_FIELDS)}` +
      `&expansions=${encodeURIComponent(EXPANSIONS)}` +
      `&user.fields=${encodeURIComponent(USER_FIELDS)}` +
      (cursor ? `&since_id=${cursor}` : "");

    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${bearer()}`,
        Accept: "application/json",
      },
    });
    // 429 is the expected steady-state failure at poll cadence; treat every
    // non-OK status the same way and let the next tick retry.
    if (!res.ok) return quiet;

    const json = (await res.json()) as MentionSearchResponse;
    const users = usersById(json.includes);

    const referenced = new Map<string, RawMentionTweet>();
    for (const tweet of json.includes?.tweets ?? []) referenced.set(tweet.id, tweet);

    const data = json.data ?? [];
    let newestId: string | null = cursor ?? null;
    const mentions: XMention[] = [];

    for (const tweet of data) {
      if (!tweet?.id || typeof tweet.text !== "string") continue;
      const ref = (tweet.referenced_tweets ?? []).find(
        (r) => r.type === "replied_to" || r.type === "quoted",
      );
      const parentRaw = ref ? referenced.get(ref.id) : undefined;
      mentions.push({
        mention: toXPost(tweet, users),
        parent: parentRaw ? toXPost(parentRaw, users) : null,
      });
      if (isNewer(tweet.id, newestId)) newestId = tweet.id;
    }

    // Newest first, regardless of the order the endpoint hands back.
    mentions.sort((a, b) => (isNewer(a.mention.id, b.mention.id) ? -1 : 1));

    const metaNewest = json.meta?.newest_id;
    if (metaNewest && isNewer(metaNewest, newestId)) newestId = metaNewest;

    return { mentions, newestId };
  } catch {
    return quiet;
  }
}
