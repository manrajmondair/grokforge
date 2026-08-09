import type { XPost } from "@forge/artifact-schema";

import { callGrokJson } from "./grok";
import { asBag, asText, asTextList } from "./normalize";

/**
 * Consensus: a thread of replies read as a roadmap.
 *
 * A build's replies are already a feature list — scattered across sixty people
 * who each said one thing once. Grok does the clustering; this module does the
 * counting, because a supporter number the model invented is worth nothing. The
 * model returns which replies belong to which request, and the distinct authors
 * behind those replies are the count. Two posts from the same person are one
 * supporter.
 *
 * Deliberately not exported from index.ts: the roadmap is a side surface, and
 * pulling it into the pipeline barrel would drag its prompt into every run.
 * Callers deep-import.
 */

export interface RoadmapItem {
  /** the request, phrased as a change someone could act on */
  title: string;
  /** distinct reply authors whose reply landed in this cluster */
  supporters: number;
  /** one real line from the thread, verbatim */
  sampleQuote: string;
}

/** Below this the thread is chatter, not a roadmap, and we say nothing. */
const MIN_REPLIES = 5;
const MAX_ITEMS = 5;
/**
 * The bound on how much thread one call reasons over, and the only real lever on
 * how long a user waits: measured against a live thread, 8 replies clustered in
 * ~19s and 24 in ~38s, all of it reasoning tokens. 24 is where the supporter
 * counts stop being anecdotes without pushing the call toward the client's
 * patience. `fetchThreadReplies` hands them over loudest-first, so the ones that
 * survive this cut are the ones the thread already agreed with.
 */
const MAX_CONSIDERED = 24;

const MIN_SUBSTANCE_CHARS = 24;
const MIN_SUBSTANCE_WORDS = 4;
const TITLE_MAX_CHARS = 60;
const QUOTE_MAX_CHARS = 140;
/** Long enough to carry the ask, short enough to keep the call cheap. */
const REPLY_MAX_CHARS = 180;
/**
 * A quote has to read as somebody talking. The model will happily return a
 * two-word fragment that is technically verbatim — "FlockHopper" — and it lands
 * under the item as a non-sequitur, so anything this short is replaced with the
 * reply it came from.
 */
const QUOTE_MIN_CHARS = 24;

/** Leading @handles are addressing, not content — X prepends them on every reply. */
const LEADING_HANDLES = /^(?:\s*@[A-Za-z0-9_]{1,15})+/;
const LINK = /https?:\/\/\S+/g;

/** What a reply actually says, once the addressing and the links come off. */
function substance(text: string): string {
  return text
    .replace(LEADING_HANDLES, "")
    .replace(LINK, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Short on purpose. This is a reasoning model and someone is watching a spinner
 * for the answer: an earlier, chattier version of this prompt — same task, same
 * thread — ran 70-180s and timed out outright on one run in three, because every
 * extra rule buys another round of deliberation. Ranking is not asked for at
 * all. The sort happens below, off the supporter counts, which is the one number
 * the model was never going to be trusted with anyway.
 */
const ROADMAP_SYSTEM = `Cluster a reply thread into the product requests it makes.
At most 5 clusters. Replies wanting the same thing are one cluster — prefer few broad clusters over many narrow ones, and a cluster of one is a last resort. Jokes, insults, bare agreement, and replies asking for nothing belong to no cluster.
title: the request as an actionable change, 2-6 words, sentence case, no emoji.
replyIds: every reply reference in this cluster, as given (r1, r2, …).
sampleQuote: one short fragment copied verbatim from a reply in this cluster.
Respond with a single JSON object and nothing else:
{"items": [{"title": string, "replyIds": string[], "sampleQuote": string}]}
An empty items array is valid when the thread asks for nothing.`;

function roadmapUser(post: XPost, pool: Array<{ post: XPost; text: string }>): string {
  const lines = pool
    .map(
      (entry, index) =>
        `r${index + 1} @${entry.post.authorUsername}: ${clip(entry.text, REPLY_MAX_CHARS)}`,
    )
    .join("\n");

  return `SOURCE POST
@${post.authorUsername}: ${post.text}

REPLY THREAD (${pool.length} replies)
${lines}

Return the roadmap.`;
}

/** "r3", "R3", "3" and " r3 " all name the same reply. */
function refKey(raw: string): string {
  const token = raw.trim().toLowerCase();
  return /^\d+$/.test(token) ? `r${token}` : token;
}

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

/**
 * The quote has to be from the thread. A paraphrase reads as a quote and is a
 * fabricated one, so a proposal that does not appear in any member reply is
 * dropped in favor of a member's own words.
 */
function pickQuote(proposed: string, members: string[]): string {
  const clean = proposed
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^["“”'']+|["“”'']+$/g, "");

  if (clean.length >= QUOTE_MIN_CHARS) {
    const probe = clean.toLowerCase().slice(0, 40);
    if (members.some((m) => m.toLowerCase().includes(probe))) {
      return clip(clean, QUOTE_MAX_CHARS);
    }
  }

  const fallback =
    members
      .filter((m) => m.length >= QUOTE_MIN_CHARS)
      .sort((a, b) => a.length - b.length)[0] ??
    members[0] ??
    "";
  return clip(fallback, QUOTE_MAX_CHARS);
}

/**
 * The thread's roadmap, or an empty list. Empty is the honest answer far more
 * often than not: a thread under five substantive replies has no consensus to
 * read, and a failed call is not a reason to show a made-up one.
 */
export async function extractRoadmap(
  post: XPost,
  replies: XPost[],
): Promise<RoadmapItem[]> {
  const author = post.authorUsername.toLowerCase();
  const pool: Array<{ post: XPost; text: string }> = [];

  for (const reply of replies) {
    if (reply.id === post.id) continue;
    // The poster answering their own thread is the creator, not a supporter.
    if (reply.authorUsername.toLowerCase() === author) continue;
    const text = substance(reply.text);
    if (text.length < MIN_SUBSTANCE_CHARS) continue;
    if (text.split(" ").length < MIN_SUBSTANCE_WORDS) continue;
    pool.push({ post: reply, text });
    if (pool.length >= MAX_CONSIDERED) break;
  }

  if (pool.length < MIN_REPLIES) return [];

  let raw: unknown;
  try {
    raw = await callGrokJson({
      label: "extract_roadmap",
      system: ROADMAP_SYSTEM,
      user: roadmapUser(post, pool),
      temperature: 0.2,
    });
  } catch {
    return [];
  }

  const entries = asBag(raw)["items"];
  if (!Array.isArray(entries)) return [];

  const byRef = new Map(pool.map((entry, index) => [`r${index + 1}`, entry]));
  const out: RoadmapItem[] = [];
  const titles = new Set<string>();

  for (const entry of entries) {
    const bag = asBag(entry);
    const title = clip(asText(bag["title"], ""), TITLE_MAX_CHARS);
    if (title.length === 0) continue;

    const key = title.toLowerCase();
    if (titles.has(key)) continue;

    const authors = new Set<string>();
    const texts: string[] = [];
    for (const ref of asTextList(bag["replyIds"] ?? bag["reply_ids"], MAX_CONSIDERED)) {
      const member = byRef.get(refKey(ref));
      if (!member) continue;
      authors.add(member.post.authorUsername.toLowerCase());
      texts.push(member.text);
    }
    // A cluster nobody is in is a cluster the model imagined.
    if (authors.size === 0) continue;

    titles.add(key);
    out.push({
      title,
      supporters: authors.size,
      sampleQuote: pickQuote(asText(bag["sampleQuote"] ?? bag["sample_quote"], ""), texts),
    });
  }

  out.sort((a, b) => b.supporters - a.supporters);
  return out.slice(0, MAX_ITEMS);
}
