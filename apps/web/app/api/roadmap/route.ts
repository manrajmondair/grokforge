import { fetchPost } from "@forge/x";
// Deep paths on purpose: neither module is in its package barrel. The roadmap
// is a side surface and its prompt has no business loading with the pipeline.
import { fetchThreadReplies } from "@forge/x/src/replies";
import {
  extractRoadmap,
  type RoadmapItem,
} from "@forge/orchestrator/src/consensus";
import { clientId, takeToken } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The community roadmap for one post: its reply thread, clustered into the
 * handful of things the thread is actually asking for.
 *
 * Two upstream calls sit behind this — a conversation search and a Grok
 * completion — and the panel that calls it opens on a click, so the throttle is
 * tight and the cache is generous. Failures are quiet: an empty list renders as
 * "no consensus yet", which is the truthful reading of a thread we could not
 * read.
 */

// One expand per build. Held well clear of demo pace — a room driving the
// surface live opens far more roadmaps a minute than one operator does, and a
// throttled expand renders as "no consensus yet", which reads as a bug. The
// ceiling still stops a script: each call past it costs an archive search and a
// completion, and the ten-minute cache absorbs repeats of the same thread.
const PER_IP = { limit: 60, windowMs: 60_000 };

/** A thread's replies do not turn over inside ten minutes. */
const TTL_MS = 600_000;
/**
 * An empty answer is usually permanent (a quiet thread) but sometimes transient
 * (a throttled search, a failed completion), so it is held briefly rather than
 * for the full window — long enough to absorb a double click, short enough that
 * a retry is a page refresh away.
 */
const EMPTY_TTL_MS = 60_000;
/** Per-instance memory; drop the coldest entry rather than grow without bound. */
const CACHE_MAX = 40;

interface Cached {
  at: number;
  items: RoadmapItem[];
}

const cache = new Map<string, Cached>();

function cached(postId: string): RoadmapItem[] | null {
  const hit = cache.get(postId);
  if (!hit) return null;
  const ttl = hit.items.length > 0 ? TTL_MS : EMPTY_TTL_MS;
  if (Date.now() - hit.at > ttl) {
    cache.delete(postId);
    return null;
  }
  return hit.items;
}

function remember(postId: string, items: RoadmapItem[]): void {
  cache.delete(postId);
  cache.set(postId, { at: Date.now(), items });
  while (cache.size > CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

function answer(items: RoadmapItem[]): Response {
  return Response.json({ items }, { headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request): Promise<Response> {
  const postId = new URL(request.url).searchParams.get("postId")?.trim() ?? "";
  if (!/^\d{5,25}$/.test(postId)) {
    return Response.json(
      { error: "A numeric X post id is required." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const hit = cached(postId);
  if (hit) return answer(hit);

  const gate = takeToken("roadmap", clientId(request), PER_IP);
  if (!gate.ok) {
    return Response.json(
      {
        error: "Too many roadmap reads. Try again shortly.",
        retryAfterSec: gate.retryAfterSec,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(gate.retryAfterSec),
          "Cache-Control": "no-store",
        },
      },
    );
  }

  try {
    // A reply's conversation_id is the root post's id, so the post being read is
    // the conversation. Both calls are independent — the thread does not depend
    // on the post's text, and the clustering needs both.
    const [post, replies] = await Promise.all([
      fetchPost(postId),
      fetchThreadReplies(postId),
    ]);

    const items = await extractRoadmap(post, replies);
    remember(postId, items);
    return answer(items);
  } catch {
    // fetchPost is the only throwing call in the chain, and a post we cannot
    // fetch is a thread we cannot read. Not cached: it is worth retrying.
    return answer([]);
  }
}
