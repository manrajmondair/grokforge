#!/usr/bin/env node
// @ts-check
/**
 * Mention daemon — the autonomous half of the product.
 *
 * Someone tags @forgegrok on X. The daemon answers immediately with an
 * acknowledgment so the thread never sits silent while a multi-minute pipeline
 * runs, forges the *parent* post (the actual idea, not the summons), then
 * posts the finished verdict threaded UNDER ITS OWN ACK. A reader scrolling the
 * thread sees: summons -> ack -> result, in that order, always.
 *
 * Everything it writes to X goes through the app's own /api/reply route, which
 * keeps the OAuth credentials on the server and enforces the 280-code-point
 * limit on raw text. This process holds one secret only: the read-only bearer
 * token used to search for mentions.
 *
 * Modes:
 *   --dry-run     log every decision, touch no write endpoint, persist nothing
 *   --once        one poll cycle, drain the queue, exit
 *   --self-test   run decide()/compose() against a fixture, no network at all
 *   (default)     poll every 15s until SIGINT
 */

import { readFileSync, writeFileSync, renameSync, existsSync, unlinkSync } from "node:fs";
import { pathToFileURL, fileURLToPath } from "node:url";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";

// ---------------------------------------------------------------- constants

const HANDLE = "forgegrok";
const APP = "https://forgegrok.vercel.app";
const SEARCH_BASE = "https://api.x.com/2/tweets/search/recent";
const ENV_FILE = process.env.MENTION_DAEMON_ENV
  ?? resolve(fileURLToPath(new URL("../apps/web/.env", import.meta.url)));

/**
 * The processed ledger. Losing this file is what makes a bot reply twice, so
 * it lives outside the repo and survives restarts. Point MENTION_DAEMON_STATE
 * at a durable path in deployment — the default is scoped to the temp dir.
 */
const STATE_FILE = process.env.MENTION_DAEMON_STATE
  ?? join(tmpdir(), "forgegrok-mention-daemon-state.json");

const ACK_TEXT =
  "On it — forging this now. The verdict and build will land in this thread.";
const STALL_TEXT = "This one stalled in the forge — try tagging me again.";

/** X counts code points, and so does the reply route. So do we. */
const CHAR_LIMIT = 280;

/**
 * The one host a reply attachment may come from — our own blob store, mirrored
 * from apps/web/lib/media-source.ts. The route re-checks it, so this copy is
 * not the security boundary: it is how a run whose film ended up somewhere else
 * loses the attachment instead of losing the whole reply to a 400.
 */
const MEDIA_HOST = "ioliezcgafv1jtqw.public.blob.vercel-storage.com";
/** Where a per-build demo clip lands when one was rendered for that build. */
const DEMO_CLIP_DIR = "film/demos";

/**
 * A summons is a post, so the request carried inside it lives inside a post's
 * length. The floor exists so a stray character left over from stripping the
 * handles is never mistaken for an instruction.
 */
const INSTRUCTION_MIN = 3;
const INSTRUCTION_MAX = 280;

const POLL_MS = 15_000;
/** Recent search returns a sliding window; 25 gives headroom over a burst. */
const MAX_RESULTS = 25;
/**
 * The seeding poll pages: adopting history is the one moment where seeing
 * *everything* matters, and a single page of 25 is not everything. 8 pages is
 * 200 mentions, past which nobody is installing this quietly.
 */
const SEED_PAGES = 8;

/**
 * A mention acked but never answered (the process died mid-forge) is retried on
 * the next boot — but only so many times, or a forge that reliably crashes the
 * daemon becomes a boot loop that re-forges forever.
 */
const MAX_FORGE_ATTEMPTS = 2;

/**
 * X ids are snowflakes: the top 41 bits are the creation time. The seed floor
 * has to be derived from the id rather than `created_at`, because the id is the
 * one field that cannot be absent from a post we were just handed.
 */
const X_EPOCH_MS = 1_288_834_974_657;

// Throttles. These are product policy, not infrastructure limits: the point is
// that one person cannot monopolize the forge and the forge cannot run away.
// Sized for a live audience — the single-pipeline queue below is what actually
// paces the work, so these only stop a runaway, not a busy room.
const PER_AUTHOR_PER_HOUR = 50;
const GLOBAL_PER_HOUR = 60;
const HOUR_MS = 60 * 60_000;

// Network budgets. The forge is a two-phase SSE stream that legitimately runs
// for minutes, so it gets an idle watchdog rather than a wall-clock cap alone:
// a stream still emitting stage frames is healthy however long it takes.
const JSON_TIMEOUT_MS = 30_000;
/** A clip probe is one HEAD against a CDN; it must never hold up a reply. */
const HEAD_TIMEOUT_MS = 10_000;
const RUNS_TIMEOUT_MS = 120_000;
const STREAM_TOTAL_MS = 600_000;
const STREAM_IDLE_MS = 150_000;

// ---------------------------------------------------------------- arg parsing

/** @typedef {{dryRun: boolean, once: boolean, selfTest: boolean, help: boolean}} Options */

/** @returns {Options} */
function parseArgs(argv) {
  const opts = { dryRun: false, once: false, selfTest: false, help: false };
  for (const arg of argv) {
    switch (arg) {
      case "--dry-run": opts.dryRun = true; break;
      case "--once": opts.once = true; break;
      case "--self-test": opts.selfTest = true; break;
      case "-h":
      case "--help": opts.help = true; break;
      default:
        throw new Error(`unknown flag: ${arg}`);
    }
  }
  return opts;
}

const USAGE = `mention-daemon — watch @${HANDLE} mentions and forge their parents

  --dry-run    log decisions, post nothing, persist nothing
  --once       one poll cycle then exit
  --self-test  decide/compose against a fixture, no network
  --help       this text

env:
  MENTION_DAEMON_STATE  processed-ledger path (default: temp dir)
  MENTION_DAEMON_ENV    .env holding X_BEARER_TOKEN (default: apps/web/.env)
`;

// ---------------------------------------------------------------- logging

function stamp() {
  return new Date().toISOString().replace("T", " ").slice(0, 19);
}

/**
 * Creation time of a post from its id alone, or null if the id is not a
 * snowflake. Used for the seed floor and for ordering a batch.
 */
function postTimeMs(id) {
  const s = String(id ?? "");
  if (!/^\d{5,25}$/.test(s)) return null;
  return Number(BigInt(s) >> 22n) + X_EPOCH_MS;
}

let DRY = false;

function log(tag, message) {
  const prefix = DRY ? "dry-run " : "";
  process.stdout.write(`${stamp()} ${prefix}[${tag}] ${message}\n`);
}

// ---------------------------------------------------------------- env

/**
 * Minimal .env reader. Zero deps is a hard requirement here, and the file only
 * ever holds `KEY=value` lines — no export prefixes, no multiline values.
 */
function readEnvFile(path) {
  const out = {};
  let raw;
  try {
    raw = readFileSync(path, "utf8");
  } catch {
    return out;
  }
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

function bearerToken() {
  const token = process.env.X_BEARER_TOKEN || readEnvFile(ENV_FILE).X_BEARER_TOKEN;
  if (!token) throw new Error(`X_BEARER_TOKEN not found in env or ${ENV_FILE}`);
  return token;
}

// ---------------------------------------------------------------- state I/O

/**
 * @typedef {{
 *   version: number,
 *   handle: string,
 *   seededAt: string | null,
 *   processed: Record<string, {at: string, outcome: string, ackId?: string, runId?: string}>,
 *   forges: Array<{id: string, author: string, at: number}>
 * }} State
 */

/** @returns {State} */
function emptyState() {
  return { version: 1, handle: HANDLE, seededAt: null, processed: {}, forges: [] };
}

/** @returns {{state: State, fresh: boolean}} */
function loadState() {
  if (!existsSync(STATE_FILE)) return { state: emptyState(), fresh: true };
  try {
    const parsed = JSON.parse(readFileSync(STATE_FILE, "utf8"));
    if (!parsed || typeof parsed !== "object") return { state: emptyState(), fresh: true };
    const state = emptyState();
    state.seededAt = typeof parsed.seededAt === "string" ? parsed.seededAt : null;
    if (parsed.processed && typeof parsed.processed === "object") {
      state.processed = parsed.processed;
    }
    if (Array.isArray(parsed.forges)) state.forges = parsed.forges;

    // A state file with no seed marker has never completed a first run. Treat it
    // as fresh so the seeding rule still applies — the alternative is a daemon
    // that retro-replies to a week of history because a write got truncated.
    //
    // The same reasoning covers a subtler shape: an old seed stamp above an
    // empty ledger. That is a file that claims to have been watching for days
    // and to have never seen a thing — either the ledger was lost, or the
    // account really is that quiet. Re-seeding costs the quiet account nothing
    // and costs the lost ledger only mentions it was going to answer twice.
    const empty = Object.keys(state.processed).length === 0;
    const stamped = state.seededAt ? Date.parse(state.seededAt) : NaN;
    const stale = Number.isFinite(stamped) && Date.now() - stamped > HOUR_MS;
    if (empty && stale) {
      state.seededAt = null;
      return { state, fresh: true, resealed: true };
    }

    return { state, fresh: state.seededAt === null };
  } catch (err) {
    // A corrupt state file is the one failure that could cause retro-replies, so
    // it is fatal rather than silently reset.
    throw new Error(`state file unreadable (${err.message}); refusing to run blind`);
  }
}

/**
 * Atomic write: a torn state file is how a daemon forgets what it already
 * answered and replies twice. Write beside the target, then rename over it.
 */
function saveState(state) {
  if (DRY) {
    log("state", "write skipped (dry run)");
    return;
  }
  const cutoff = Date.now() - HOUR_MS;
  state.forges = state.forges.filter((f) => f.at >= cutoff);

  // Keep the processed ledger bounded without ever dropping something recent:
  // recent search only looks back 7 days, so 500 ids is far more than the
  // window can ever surface.
  const ids = Object.keys(state.processed);
  if (ids.length > 500) {
    const keep = ids
      .sort((a, b) => (a.length !== b.length ? a.length - b.length : a < b ? -1 : 1))
      .slice(-500);
    const trimmed = {};
    for (const id of keep) trimmed[id] = state.processed[id];
    state.processed = trimmed;
  }

  const tmp = `${STATE_FILE}.tmp-${process.pid}`;
  writeFileSync(tmp, `${JSON.stringify(state, null, 2)}\n`, "utf8");
  try {
    renameSync(tmp, STATE_FILE);
  } catch (err) {
    try { unlinkSync(tmp); } catch { /* nothing to clean */ }
    throw err;
  }
}

function markProcessed(state, id, outcome, extra = {}) {
  state.processed[id] = { at: new Date().toISOString(), outcome, ...extra };
}

// ---------------------------------------------------------------- http

class HttpError extends Error {
  constructor(status, body, retryAfterSec) {
    super(`HTTP ${status}${body ? `: ${String(body).slice(0, 200)}` : ""}`);
    this.status = status;
    this.retryAfterSec = retryAfterSec;
    // The reply route names its failure in the body. It is the only thing that
    // distinguishes "X refused this" from "we never heard back from X", and
    // that distinction decides whether repeating the call is safe.
    try {
      this.reason = JSON.parse(String(body))?.reason;
    } catch {
      this.reason = undefined;
    }
  }
}

/**
 * Failures the reply route raises *before* it calls X, so the timeline is
 * provably untouched and the call may be repeated. Everything else at 5xx —
 * `timeout`, `network_error`, `malformed_response`, the `http_error` catch-all —
 * means the request reached X and the answer got lost, which is the one shape
 * that turns a retry into a duplicate post.
 */
const PRE_PUBLISH_REASONS = new Set([
  "media_too_large",
  "unsupported_media_type",
  "empty_media",
  "processing_failed",
  "processing_timeout",
  "not_configured",
]);

/** Is it safe to send this reply again? */
function provablyUnpublished(err) {
  if (!(err instanceof HttpError)) return false;
  if (err.status < 500) return true; // validation, confirmation, rate limit
  return PRE_PUBLISH_REASONS.has(err.reason);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * One fetch with a timeout and, for idempotent calls only, one retry on a
 * *transport* error.
 *
 * The distinction that matters is not response-vs-no-response — it is whether
 * repeating the call can duplicate an effect. A publish that times out may well
 * have been delivered and posted; the reply route has no idempotency key, so a
 * "helpful" retry is how a bot posts the same tweet twice. Searching and saving
 * a run are safe to repeat. Publishing is not, and passes attempts = 1.
 */
async function request(url, init, timeoutMs, label, attempts = 2) {
  let lastErr;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    } catch (err) {
      lastErr = err;
      if (attempt < attempts) {
        log("net", `${label} transport error (${err.name}); one retry`);
        await sleep(1_000);
      }
    }
  }
  throw lastErr;
}

async function requestJson(url, init, timeoutMs, label, attempts = 2) {
  const res = await request(url, init, timeoutMs, label, attempts);
  const text = await res.text();
  if (!res.ok) {
    const retryAfter = Number(res.headers.get("retry-after"));
    throw new HttpError(res.status, text, Number.isFinite(retryAfter) ? retryAfter : undefined);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${label}: response was not JSON`);
  }
}

// ---------------------------------------------------------------- poll

/**
 * One poll of `@handle -is:retweet`, resolving each mention's parent from
 * referenced_tweets + includes.
 *
 * Deliberately queries without `since_id`: the processed ledger is the real
 * de-dupe, and a cursor that advances past a mention still waiting in the queue
 * would drop it silently. Re-reading the same window costs one request.
 *
 * `referenced_tweets.id.author_id` is not decoration. Without it the *parent's*
 * author is absent from `includes.users` — verified live — which both mislabels
 * the URL we forge and blinds the rail that refuses to forge our own posts.
 *
 * @param {number} pages how many pages to follow; >1 only while seeding, where
 * missing a mention means answering it later as if it were new.
 * @returns {Promise<Array<{mention: any, parent: any}>>}
 */
async function poll(token, pages = 1) {
  const query = `@${HANDLE} -is:retweet`;
  const base =
    `${SEARCH_BASE}?query=${encodeURIComponent(query)}` +
    `&max_results=${MAX_RESULTS}` +
    `&tweet.fields=${encodeURIComponent("public_metrics,created_at,referenced_tweets")}` +
    `&expansions=${encodeURIComponent("referenced_tweets.id,author_id,referenced_tweets.id.author_id")}` +
    `&user.fields=${encodeURIComponent("username,name")}`;

  const out = [];
  const seen = new Set();
  let next;

  for (let page = 0; page < pages; page++) {
    const json = await requestJson(
      next ? `${base}&next_token=${encodeURIComponent(next)}` : base,
      { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } },
      JSON_TIMEOUT_MS,
      "search",
    );

    const users = new Map();
    for (const u of json.includes?.users ?? []) users.set(u.id, u);
    const referenced = new Map();
    for (const t of json.includes?.tweets ?? []) referenced.set(t.id, t);

    const toPost = (tweet) => {
      const author = tweet.author_id ? users.get(tweet.author_id) : undefined;
      const username = author?.username ?? "unknown";
      return {
        id: tweet.id,
        url: `https://x.com/${username}/status/${tweet.id}`,
        text: tweet.text ?? "",
        authorUsername: username,
        authorName: author?.name ?? username,
        // Whether the handle is real or a placeholder, kept explicit: the
        // self-authored rail compares handles, so an unresolved author is a
        // rail that cannot fire and must not be treated as a stranger.
        authorResolved: Boolean(author?.username),
        createdAt: tweet.created_at ?? new Date(postTimeMs(tweet.id) ?? Date.now()).toISOString(),
      };
    };

    for (const tweet of json.data ?? []) {
      if (!tweet?.id || typeof tweet.text !== "string") continue;
      if (seen.has(tweet.id)) continue; // pages can overlap; the batch must not
      seen.add(tweet.id);
      const ref = (tweet.referenced_tweets ?? []).find(
        (r) => r.type === "replied_to" || r.type === "quoted",
      );
      const parentRaw = ref ? referenced.get(ref.id) : undefined;
      out.push({ mention: toPost(tweet), parent: parentRaw ? toPost(parentRaw) : null });
    }

    next = json.meta?.next_token;
    if (!next) break;
  }

  // Oldest first: when several land in one window, the queue should serve them
  // in the order they were sent.
  out.sort((a, b) => (postTimeMs(a.mention.id) ?? 0) - (postTimeMs(b.mention.id) ?? 0));
  return out;
}

// ---------------------------------------------------------------- intent

/**
 * The tagger's own words, with the summons stripped out — or null when the
 * mention was nothing but a summons.
 *
 * This is the difference between "forge whatever this post is" and a formal
 * request: "@forgegrok make a video of this" is an explicit ask for a
 * capability, and it only reaches the router if the daemon carries it across.
 *
 * What comes out is the whole remainder, not a keyword match. Deciding which
 * capability an instruction names is the analyze phase's job, and it is far
 * better at it than a regex here would be; this function's only job is to hand
 * over a faithful copy of what the human typed.
 *
 * Removed:
 *   every @handle — addressing, not intent, and a thread that tags three
 *     accounts is still one request. Not just ours: leaving the others in
 *     would read as part of the instruction.
 *   bare links — a quote-tweet carries a t.co that means "this post", which the
 *     parent URL already says, and a stray URL in an instruction is noise at
 *     best and a redirect at worst.
 */
function instructionFrom(text) {
  const stripped = String(text ?? "")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/(^|[^\w@])@\w{1,15}\b/g, "$1 ")
    .replace(/\s+/g, " ")
    // A summons that was only handles leaves its punctuation behind.
    .replace(/^[\s,.:;!?—–-]+/, "")
    .replace(/[\s,:;—–-]+$/, "")
    .trim();

  if (cp(stripped) < INSTRUCTION_MIN) return null;
  return cp(stripped) > INSTRUCTION_MAX ? clip(stripped, INSTRUCTION_MAX) : stripped;
}

/**
 * The analyze-phase body. An absent instruction is an absent key rather than a
 * null: the route reads `url` and whatever intent came with it, and sending an
 * empty instruction would assert the tagger asked for something when they
 * asked for nothing.
 */
function analyzeBody(postUrl, instruction = null) {
  return instruction ? { url: postUrl, instruction } : { url: postUrl };
}

// ---------------------------------------------------------------- media

/**
 * The URL if it is one the reply route will accept, else null.
 *
 * A mirror of parseMediaUrl in apps/web/lib/media-source.ts, and deliberately
 * as strict: an exact hostname match, https only, no port and no credentials.
 * The route enforces this for real — the check here exists so a film parked on
 * an unexpected host costs the reply its attachment instead of costing the
 * whole reply a 400.
 */
function allowedMediaUrl(value) {
  let parsed;
  try {
    parsed = new URL(String(value ?? "").trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (parsed.hostname.toLowerCase() !== MEDIA_HOST) return null;
  if (parsed.port !== "" || parsed.username !== "" || parsed.password !== "") return null;
  return parsed.href;
}

/**
 * Where a demo clip for this build would live if one was ever rendered.
 *
 * The slug rules are toFilename's, character for character — the clip is named
 * after the same product as the prototype file, so the two have to agree or
 * every probe misses.
 */
function demoClipUrl(result) {
  const slug = String(result?.spec?.name ?? "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug ? `https://${MEDIA_HOST}/${DEMO_CLIP_DIR}/${slug}.mp4` : null;
}

/** Does that clip actually exist? One HEAD, and a failure means "no". */
async function clipExists(url) {
  try {
    const res = await request(url, { method: "HEAD", redirect: "error" }, HEAD_TIMEOUT_MS, "clip");
    return res.ok;
  } catch (err) {
    log("media", `clip probe failed (${err.message}); replying without it`);
    return false;
  }
}

/**
 * The video this reply should carry natively, or null.
 *
 * Order is by what the run is *about*. A run whose primary artifact is the film
 * attaches the film — that is the deliverable, not a garnish. Only when there
 * is no film does it look for a per-build demo clip, which is a bonus on top of
 * a prototype and is allowed to be absent.
 */
async function attachmentFor(result) {
  if (result?.media?.kind === "video") {
    const url = allowedMediaUrl(result.media.url);
    if (url) return url;
    log("media", "the run's film is not on our media host; replying without it");
  }

  const candidate = demoClipUrl(result);
  if (!candidate) return null;
  return (await clipExists(candidate)) ? candidate : null;
}

// ---------------------------------------------------------------- decide

/**
 * The gatekeeper. Every safety rail lives here and nowhere else, so there is
 * exactly one place to read to know what the bot will and will not answer.
 *
 * Actions:
 *   seed    — first ever run: record it, never reply to it
 *   skip    — refused; `sticky` says whether the refusal is permanent
 *   defer   — interesting but throttled right now; re-evaluated next poll
 *   resume  — acked before a crash, forge never finished; retry without re-acking
 *   process — ack it and queue the forge
 *
 * `sticky` distinguishes "this can never be answered" (write it to the ledger
 * and stop looking) from "not answerable right now" (an unresolved author, a
 * parent the payload did not carry). Persisting the second kind would let one
 * bad payload blacklist a real mention forever.
 *
 * @param {Set<string>} [claimed] ids this process has already acked — queued,
 * being forged, or finished. The ledger cannot answer this question: it says
 * "acked" for both a mention we are forging right now and one we died holding,
 * and those two need opposite treatment.
 *
 * @returns {{action: "seed"|"skip"|"defer"|"resume"|"process", reason: string, sticky?: boolean}}
 */
function decide(entry, state, { seeding, claimed, now = Date.now() }) {
  const { mention, parent } = entry;

  // Rail 1: never answer ourselves. A bot replying to its own replies is an
  // infinite thread, and its own acks match the search query.
  if (mention.authorUsername.toLowerCase() === HANDLE.toLowerCase()) {
    return { action: "skip", reason: "self-authored", sticky: true };
  }

  // Rail 2: one claim per run. Two copies of a mention in one batch, or a
  // mention re-appearing in the window while its forge is still running, are
  // the same event seen twice.
  if (claimed?.has(mention.id)) {
    return { action: "skip", reason: "already claimed by this run", sticky: true };
  }

  // Rail 3: exactly once, ever — except for a mention we acked and then died
  // holding, which is owed the reply it was promised.
  const seen = state.processed[mention.id];
  if (seen?.outcome === "acked") {
    const attempts = Number(seen.attempts ?? 1);
    if (attempts >= MAX_FORGE_ATTEMPTS) {
      return { action: "skip", reason: "acked but out of forge retries", sticky: true };
    }
    return {
      action: "resume",
      reason: `acked and unfinished; attempt ${attempts + 1} without a second ack`,
      sticky: true,
    };
  }
  if (seen) return { action: "skip", reason: `already ${seen.outcome}`, sticky: true };

  // Rail 4: an author we could not resolve is a rail we could not run. Rail 1
  // compared a handle against a placeholder, so the only safe reading of an
  // unresolved author is "not now" — never "some stranger". It sits below the
  // ledger checks because those are decided by id alone and a mention we have
  // already answered should say so.
  if (mention.authorResolved === false) {
    return { action: "skip", reason: "author unresolved in payload", sticky: false };
  }

  // Rail 5: the first ever run adopts history without answering it. Mentions
  // visible at install time were handled by a human; retro-replying to them is
  // the single worst thing this daemon could do.
  if (seeding) return { action: "seed", reason: "visible at first run" };

  // Rail 6: the seed floor. Rail 5 only protects what the seeding poll actually
  // saw — an empty first page, a truncated window or a search blip would let
  // history through as if it were new. Ids carry their own creation time, so
  // "older than the moment we adopted history" is checkable without trusting
  // the ledger to be complete.
  const floor = state.seededAt ? Date.parse(state.seededAt) : NaN;
  if (Number.isFinite(floor)) {
    const born = postTimeMs(mention.id);
    if (born === null) {
      return { action: "skip", reason: "unreadable post id", sticky: true };
    }
    if (born <= floor) {
      return { action: "skip", reason: "predates seeding; history is never answered", sticky: true };
    }
  }

  // Nothing to forge: the mention must hang off a post carrying the idea. Not
  // sticky — an expansion the payload dropped can be there next poll.
  if (!parent) return { action: "skip", reason: "no parent post to forge", sticky: false };

  // Rail 7: never forge our own words. Someone replying to the ack with another
  // tag would otherwise send "On it — forging this now" through the pipeline.
  if (parent.authorUsername.toLowerCase() === HANDLE.toLowerCase()) {
    return { action: "skip", reason: "parent is our own post", sticky: true };
  }

  const cutoff = now - HOUR_MS;
  const recent = state.forges.filter((f) => f.at >= cutoff);
  const byAuthor = recent.filter(
    (f) => f.author.toLowerCase() === mention.authorUsername.toLowerCase(),
  ).length;
  if (byAuthor >= PER_AUTHOR_PER_HOUR) {
    return { action: "defer", reason: `author cap ${byAuthor}/${PER_AUTHOR_PER_HOUR} per hour` };
  }
  if (recent.length >= GLOBAL_PER_HOUR) {
    return { action: "defer", reason: `global cap ${recent.length}/${GLOBAL_PER_HOUR} per hour` };
  }

  return { action: "process", reason: "queued for forge" };
}

// ---------------------------------------------------------------- posting

/**
 * The exact body sent to /api/reply.
 *
 * Split out from the call so the payload can be asserted without a network:
 * `confirm` and `mediaUrl` are the two fields whose absence or presence changes
 * what lands on the timeline, and both are easy to lose in a refactor.
 *
 * `mediaUrl` is omitted entirely rather than sent as null — the route treats an
 * empty value as "no media", but an explicitly absent key is the honest shape
 * for a text-only reply.
 */
function replyBody(text, inReplyToId, mediaUrl = null) {
  const body = { text, inReplyToId, confirm: true };
  if (mediaUrl) body.mediaUrl = mediaUrl;
  return body;
}

/**
 * Publish through the app's reply route. `confirm: true` is required by the
 * route by design — nothing can publish by replaying a request.
 *
 * A `mediaUrl` is attached, not appended: the route fetches those bytes and
 * uploads them under the bot's credentials before it posts, so a reply that
 * carries one either lands with the video or does not land at all.
 *
 * @returns {Promise<{id: string, url: string}>}
 */
async function postReply(text, inReplyToId, label, mediaUrl = null) {
  const raw = Array.from(text).length;
  if (raw > CHAR_LIMIT) throw new Error(`${label}: ${raw} code points exceeds ${CHAR_LIMIT}`);
  const attached = mediaUrl ? ` +video` : "";
  if (DRY) {
    log("post", `would reply to ${inReplyToId} (${label}${attached}, ${raw} cp): ${text}`);
    if (mediaUrl) log("post", `would attach ${mediaUrl}`);
    return { id: `dry-${inReplyToId}`, url: "dry-run" };
  }
  const json = await requestJson(
    `${APP}/api/reply`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(replyBody(text, inReplyToId, mediaUrl)),
    },
    JSON_TIMEOUT_MS,
    `reply:${label}${attached}`,
    1, // never retried: a timed-out publish may already be on the timeline
  );
  if (!json?.id) throw new Error(`${label}: reply route returned no id`);
  return { id: json.id, url: json.url ?? `https://x.com/i/status/${json.id}` };
}

/**
 * The ack. Fired the moment a mention is accepted, before any forge work, so
 * the thread shows a heartbeat within one poll interval.
 *
 * @returns {Promise<{id: string, url: string} | null>} null when it failed —
 * the caller forges anyway. A missing ack is a cosmetic loss; a skipped forge
 * is the product not working.
 */
async function ack(mentionId) {
  try {
    const posted = await postReply(ACK_TEXT, mentionId, "ack");
    log("ack", `posted ${posted.id} under mention ${mentionId}`);
    return posted;
  } catch (err) {
    log("ack", `FAILED for ${mentionId}: ${err.message} — forging anyway`);
    return null;
  }
}

/**
 * The final reply, which lands under the ack so the thread reads ack -> result.
 *
 * Two recoveries, each used at most once, and both resting on the same fact:
 * the failure has to be one the route raised *before* it called X. A status in
 * hand is not enough — a 504 means the route gave up waiting for X, and X may
 * have posted anyway. `provablyUnpublished` is the whole test; everything else,
 * transport failures included, is rethrown untouched and becomes a stall notice
 * rather than a second copy of the same reply.
 *
 *   429  — the route rate-limits per address and a burst of forges can hit it.
 *   any  — with a video attached: the clip is the part that can be given up.
 *          A reply that says "rendered a concept film" without the film is a
 *          poorer post; no reply at all is a broken product.
 */
async function finalReply(text, inReplyToId, mediaUrl = null) {
  let media = mediaUrl;
  let waited = false;
  let dropped = false;

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await postReply(text, inReplyToId, attempt === 1 ? "final" : "final-retry", media);
    } catch (err) {
      if (!provablyUnpublished(err)) throw err;

      if (err.status === 429 && !waited) {
        waited = true;
        const wait = Math.min(Math.max(err.retryAfterSec ?? 60, 5), 120);
        log("final", `rate limited; retrying once in ${wait}s`);
        await sleep(wait * 1_000);
        continue;
      }
      if (media && !dropped) {
        dropped = true;
        media = null;
        log("final", `route refused the reply with its video (${err.message}); retrying text-only`);
        continue;
      }
      throw err;
    }
  }
  throw new Error("final: exhausted reply attempts");
}

// ---------------------------------------------------------------- forge

/**
 * Read an SSE body and yield each `data:` frame as parsed JSON.
 *
 * Frames are separated by a blank line; a frame may carry several lines and
 * only `data: ` ones matter. The idle watchdog aborts a stream that has gone
 * quiet — a hung connection otherwise pins the single pipeline slot forever.
 */
async function* sseFrames(res, controller) {
  const decoder = new TextDecoder();
  let buf = "";
  let idle = setTimeout(() => controller.abort(new Error("stream idle")), STREAM_IDLE_MS);
  try {
    for await (const chunk of res.body) {
      clearTimeout(idle);
      idle = setTimeout(() => controller.abort(new Error("stream idle")), STREAM_IDLE_MS);
      buf += decoder.decode(chunk, { stream: true });
      let split;
      while ((split = buf.indexOf("\n\n")) !== -1) {
        const frame = buf.slice(0, split);
        buf = buf.slice(split + 2);
        for (const line of frame.split("\n")) {
          if (!line.startsWith("data: ")) continue;
          try {
            yield JSON.parse(line.slice(6));
          } catch {
            // A frame we cannot parse is not a reason to kill a live run.
          }
        }
      }
    }
  } finally {
    clearTimeout(idle);
  }
}

/**
 * One phase of the pipeline.
 *
 * Grammar (mirrors the route): `{stage:"done", status:"progress"}` is the
 * handoff — phase 1 finished analysis and phase 2 must be chained with its
 * payload. `{stage:"done", status:"complete"}` is terminal and carries the
 * ForgeRunResult. `{stage:"error", status:"complete"}` is terminal failure.
 *
 * @returns {Promise<{handoff: any|null, result: any|null}>}
 */
async function runPhase(body, label) {
  // Retried only when the stream failed before producing a frame. A mid-stream
  // retry would re-run model work that already partly happened; better to fail
  // the run and let the thread say so.
  for (let attempt = 1; attempt <= 2; attempt++) {
    const controller = new AbortController();
    const total = setTimeout(() => controller.abort(new Error("stream timeout")), STREAM_TOTAL_MS);
    let frames = 0;
    try {
      const res = await fetch(`${APP}/api/forge`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const text = res.body ? await res.text() : "";
        throw new HttpError(res.status, text);
      }

      let handoff = null;
      for await (const event of sseFrames(res, controller)) {
        frames++;
        if (event.stage === "error" && event.status === "complete") {
          throw new Error(`forge error: ${event.message ?? "unknown"}`);
        }
        if (event.status === "start") log("forge", `${label} ${event.stage}: ${event.message ?? ""}`);
        if (event.stage === "done" && event.status === "progress") handoff = event.data ?? null;
        if (event.stage === "done" && event.status === "complete") {
          return { handoff: null, result: event.data ?? null };
        }
      }
      // Phase 1 normally ends here, holding the handoff for phase 2.
      if (handoff) return { handoff, result: null };
      throw new Error(`${label}: stream ended without a terminal frame`);
    } catch (err) {
      const transport = frames === 0 && (err.name === "TypeError" || err.name === "AbortError");
      if (transport && attempt === 1) {
        log("forge", `${label} transport error before first frame (${err.name}); one retry`);
        await sleep(2_000);
        continue;
      }
      throw err;
    } finally {
      clearTimeout(total);
    }
  }
  throw new Error(`${label}: exhausted retries`);
}

/**
 * Full pipeline for one post URL: analyze, chain the build when the route hands
 * off, and return the finished ForgeRunResult.
 *
 * `instruction` is the tagger's request when the summons carried one. It goes
 * to the analyze phase only — phase 2 is chained with the whole handoff, which
 * already carries whatever the router decided the instruction meant.
 */
async function forge(postUrl, instruction = null) {
  log("forge", `analyzing ${postUrl}`);
  if (instruction) log("intent", `tagger asked: ${instruction}`);
  const first = await runPhase(analyzeBody(postUrl, instruction), "analyze");
  if (first.result) {
    log("forge", "analyze produced a terminal result (no build phase)");
    return first.result;
  }
  log("forge", "handoff received; chaining build phase");
  const second = await runPhase({ phase: "build", result: first.handoff }, "build");
  if (!second.result) throw new Error("build phase ended without a result");
  return second.result;
}

/**
 * Persist the run and return its share link, or null when storage declines.
 * A missing link is survivable — the reply just carries the verdict.
 */
async function persist(result) {
  if (DRY) {
    log("runs", "would persist run and mint a share link");
    return null;
  }
  try {
    const json = await requestJson(
      `${APP}/api/runs`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(result),
      },
      RUNS_TIMEOUT_MS,
      "runs",
    );
    if (!json?.id) {
      log("runs", "no share id returned; replying without a link");
      return null;
    }
    return { id: json.id, link: `${APP}/run/${json.id}` };
  } catch (err) {
    log("runs", `persist failed (${err.message}); replying without a link`);
    return null;
  }
}

// ---------------------------------------------------------------- compose

const cp = (s) => Array.from(s).length;

/** Truncate to `limit` code points on a word boundary, with an ellipsis. */
function clip(text, limit) {
  const chars = Array.from(text);
  if (chars.length <= limit) return text;
  if (limit <= 1) return "…";
  let out = chars.slice(0, limit - 1).join("");
  const space = out.lastIndexOf(" ");
  if (space > limit * 0.5) out = out.slice(0, space);
  return `${out.replace(/[\s,;:—-]+$/, "")}…`;
}

/** Strip a trailing period so the template controls its own punctuation. */
const unpunct = (s) => String(s ?? "").trim().replace(/\s+/g, " ").replace(/[.\s]+$/, "");

function splitSentences(text) {
  return String(text ?? "")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Is this a whole sentence we can quote standalone?
 *
 * The splitter above is naive on purpose, and an abbreviation or a "(e.g. x)"
 * aside makes it cut mid-clause. The tell is always one of two things: the
 * piece starts lowercase, or its brackets do not balance. Publishing "proper
 * EEG-to-intent models) cannot be done in a weekend" would be worse than
 * publishing the next candidate.
 */
function isWholeSentence(sentence) {
  if (!/^["'“]?[A-Z]/.test(sentence)) return false;
  const opens = (sentence.match(/[(\[]/g) ?? []).length;
  const closes = (sentence.match(/[)\]]/g) ?? []).length;
  return opens === closes;
}

/**
 * The shortest honest sentence from the validation prose.
 *
 * Hard product rule: no numeric scores leave this daemon. Sentences carrying
 * digits are dropped outright rather than scrubbed — a half-erased "35/100" is
 * worse than picking the next sentence. Among what survives, shortest wins:
 * it is the one most likely to fit and the least likely to trail off.
 */
function shortestReason(validation, verdict = validation?.verdict) {
  // Tiered, because a risk is not a reason. The assessment prose explains the
  // verdict; the risk list explains what could go wrong afterwards. Quoting a
  // risk under "Verdict: build" reads as a contradiction, so risks are only
  // reached when nothing in the assessment survives the number filter.
  //
  // The order flips on a skip. Feasibility prose is written about *building*
  // the thing, so under "Verdict: skip" the shortest feasible-sounding sentence
  // lands as "don't build it — one developer could ship this in a weekend",
  // which reads as the bot arguing with itself. A skip is a demand call, so
  // demand and the risks speak first and feasibility is the last resort.
  const assessment = [validation?.demand?.summary, validation?.feasibility?.summary];
  const risks = Array.isArray(validation?.risks) ? validation.risks : [];
  const tiers = verdict === "skip"
    ? [[validation?.demand?.summary], risks, [validation?.feasibility?.summary]]
    : [[...assessment, validation?.mvpRecommendation], risks];

  for (const tier of tiers) {
    const candidates = [];
    for (const block of tier) {
      for (const sentence of splitSentences(block)) {
        if (/\d/.test(sentence)) continue;        // no scores, no metrics, no dates
        if (cp(sentence) < 25) continue;          // fragments read as noise
        if (!isWholeSentence(sentence)) continue; // never quote a split clause
        candidates.push(unpunct(sentence));
      }
    }
    if (candidates.length) {
      candidates.sort((a, b) => cp(a) - cp(b));
      return candidates[0];
    }
  }

  // Everything quotable had a number in it, or there was no prose at all. Fall
  // back to something score-free that matches the verdict actually being
  // printed — the caller passes it in, so a run with no validation block cannot
  // print "Verdict: risky — the evidence does not support building it".
  return verdict === "build"
    ? "demand and feasibility both hold up"
    : verdict === "skip"
      ? "the evidence does not support building it"
      : "the signal is thin but the build is cheap";
}

/** The product name, or null when the run never got as far as a spec. */
function specName(result) {
  const name = unpunct(result?.spec?.name ?? "");
  return name ? clip(name, 40) : null;
}

/** One-line essence: the tagline, else the leading core features. */
function essenceOf(result) {
  const spec = result?.spec;
  if (spec?.tagline) return unpunct(spec.tagline);
  const features = Array.isArray(spec?.coreFeatures) ? spec.coreFeatures : [];
  if (features.length) return unpunct(features.slice(0, 2).map(unpunct).join("; "));
  return unpunct(result?.extraction?.idea ?? "");
}

/** A run whose primary artifact is the film rather than a clickable screen. */
function isVideoRun(result) {
  return result?.media?.kind === "video" && typeof result.media.url === "string";
}

/**
 * The reply for a run whose deliverable is the concept film.
 *
 * The film is attached natively, so the text must not spend its length
 * describing a link to a video the reader is already looking at — it names what
 * they are watching and gets out of the way. No quoted reason either: the
 * picture is the argument, and the run page carries the rest.
 *
 * Same guarantee as the prose composer: <= 280 raw code points including the
 * link, with the verdict and the link the last things to go.
 */
function composeVideoFinal(result, link) {
  const name = specName(result);
  const essence = essenceOf(result);
  const verdict = result?.validation?.verdict ?? "risky";
  const tail = link ? ` Full run: ${link}` : "";
  const lead = "Rendered a concept film for this one";
  const stop = (clause) => (clause.endsWith("…") ? "" : ".");

  const attempts = [];
  if (name && essence) {
    attempts.push(`${lead} — ${name}: ${essence}. Verdict: ${verdict}.${tail}`);
    const room = CHAR_LIMIT - cp(`${lead} — ${name}: . Verdict: ${verdict}.${tail}`);
    if (room > 20) {
      const short = clip(essence, room);
      attempts.push(`${lead} — ${name}: ${short}${stop(short)} Verdict: ${verdict}.${tail}`);
    }
  }
  if (name) attempts.push(`${lead} — ${name}. Verdict: ${verdict}.${tail}`);
  attempts.push(`${lead}. Verdict: ${verdict}.${tail}`);
  attempts.push(`Verdict: ${verdict}.${tail}`);

  for (const attempt of attempts) {
    if (cp(attempt) <= CHAR_LIMIT) return attempt;
  }
  return clip(attempts[attempts.length - 1], CHAR_LIMIT);
}

/**
 * Compose the finished reply, guaranteed <= 280 raw code points *including* the
 * share URL — the route counts raw text, so there is no t.co discount to spend.
 *
 * Degradation is ordered by what a reader can least afford to lose: the link
 * and the verdict word survive to the last, the reason gives way before the
 * essence, and both are clipped before either is dropped.
 */
function composeFinal(result, link) {
  // A film run reads differently enough that it gets its own template rather
  // than a clause bolted onto this one. Note the test is the *run's* artifact,
  // not whether a video ended up attached: a demo clip riding along with a
  // prototype is still a prototype reply.
  if (isVideoRun(result)) return composeVideoFinal(result, link);

  const name = specName(result);
  const essence = essenceOf(result);
  const verdict = result?.validation?.verdict ?? "risky";
  const reason = shortestReason(result?.validation, verdict);
  const built = Boolean(result?.prototype?.html);

  // With no spec there is no product to name, and naming it after the idea just
  // repeats the essence clause a few words later.
  const lead = built && name
    ? `Built ${name} from this post`
    : name
      ? `Ran ${name} through the forge`
      : "Ran this post through the forge";
  const label = built ? "Prototype" : "Details";
  const tail = link ? ` ${label}: ${link}` : "";

  // A clipped clause already ends in an ellipsis; a period after it is noise.
  const stop = (clause) => (clause.endsWith("…") ? "" : ".");
  const fixed = cp(`${lead}: . Verdict: ${verdict} — .${tail}`);

  // Full form first; then clip the reason, then drop it; then clip the essence,
  // then drop it. Each attempt is measured raw before it is accepted.
  const attempts = [];
  if (essence) {
    attempts.push(`${lead}: ${essence}. Verdict: ${verdict} — ${reason}.${tail}`);

    const room = CHAR_LIMIT - fixed - cp(essence);
    if (room > 20) {
      const short = clip(reason, room);
      attempts.push(`${lead}: ${essence}. Verdict: ${verdict} — ${short}${stop(short)}${tail}`);
    }

    attempts.push(`${lead}: ${essence}. Verdict: ${verdict}.${tail}`);

    const essenceRoom = CHAR_LIMIT - cp(`${lead}: . Verdict: ${verdict}.${tail}`);
    if (essenceRoom > 20) {
      const short = clip(essence, essenceRoom);
      attempts.push(`${lead}: ${short}${stop(short)} Verdict: ${verdict}.${tail}`);
    }
  } else {
    // A run that produced neither a spec nor an extracted idea has nothing to
    // describe. Every form above would publish a stranded "forge: ." — so the
    // verdict clause carries the reply on its own.
    attempts.push(`${lead}. Verdict: ${verdict} — ${reason}.${tail}`);
    const room = CHAR_LIMIT - cp(`${lead}. Verdict: ${verdict} — .${tail}`);
    if (room > 20) {
      const short = clip(reason, room);
      attempts.push(`${lead}. Verdict: ${verdict} — ${short}${stop(short)}${tail}`);
    }
  }
  attempts.push(`${lead}. Verdict: ${verdict}.${tail}`);
  attempts.push(`Verdict: ${verdict}.${tail}`);
  // Last resort, reached only if the share URL alone is longer than a post: a
  // verdict with no link beats a verdict with half a link. Clipping is the one
  // thing that must never happen to a URL — a truncated link is a dead link
  // that still looks clickable.
  attempts.push(`Verdict: ${verdict}.`);

  for (const attempt of attempts) {
    if (cp(attempt) <= CHAR_LIMIT) return attempt;
  }
  return clip(attempts[attempts.length - 1], CHAR_LIMIT);
}

// ---------------------------------------------------------------- pipeline

/**
 * Serve one accepted mention end to end. Called only from the queue worker, so
 * only one of these is ever in flight.
 */
async function serve(job, state) {
  const { mention, parent, ackPost } = job;
  // Threading: under our own ack when we have one, under the mention itself
  // when the ack failed. Either way the result lands in the same thread.
  const target = ackPost?.id ?? mention.id;
  if (!ackPost) log("thread", `no ack id; threading result under mention ${mention.id}`);

  try {
    // The summons is not just a trigger — anything the tagger typed around the
    // handles is a request, and the router is the thing entitled to interpret
    // it. The ack stays generic on purpose: it goes out before any of this is
    // known, and promising a capability we have not chosen yet would be a lie.
    const result = await forge(parent.url, instructionFrom(mention.text));
    const verdict = result?.validation?.verdict ?? "unknown";
    log("forge", `complete for ${mention.id}: verdict ${verdict}`);

    const saved = await persist(result);
    if (saved) log("runs", `share link ${saved.link}`);

    const media = await attachmentFor(result);
    if (media) log("media", `attaching ${media}`);

    const text = composeFinal(result, saved?.link ?? null);
    log("compose", `${cp(text)} cp: ${text}`);

    const posted = await finalReply(text, target, media);
    log("final", `posted ${posted.id} under ${target}`);
    markProcessed(state, mention.id, "replied", { ackId: ackPost?.id, runId: saved?.id });
  } catch (err) {
    log("forge", `FAILED for ${mention.id}: ${err.message}`);
    // The stall notice exists to close a loop we opened. With no ack there is
    // no open loop, and an unprompted apology in a stranger's thread is spam.
    if (ackPost) {
      try {
        const posted = await finalReply(STALL_TEXT, target);
        log("final", `stall notice posted ${posted.id} under ${target}`);
      } catch (notifyErr) {
        log("final", `stall notice failed: ${notifyErr.message}`);
      }
    } else {
      log("final", "ack never landed; staying silent about the failure");
    }
    markProcessed(state, mention.id, "failed", { ackId: ackPost?.id });
  }
  saveState(state);
}

// ---------------------------------------------------------------- loop

/**
 * Ids already logged with an unchanging verdict this process. A daemon that
 * reprints "SKIPPED — already replied" for the same three mentions every 15
 * seconds buries the one line that matters, and the recent-search window holds
 * a week of them.
 */
const announced = new Set();

function announceOnce(key, tag, message) {
  if (announced.has(key)) return;
  announced.add(key);
  log(tag, message);
}

async function cycle(state, token, queue, claimed = new Set()) {
  const seeding = state.seededAt === null;
  let mentions;
  try {
    // Seeding is the one poll that must see everything: a mention left
    // unadopted here is a mention answered later as if it had just arrived.
    mentions = await poll(token, seeding ? SEED_PAGES : 1);
  } catch (err) {
    log("poll", `search failed: ${err.message}`);
    return;
  }

  if (seeding) {
    log("seed", `first run: adopting ${mentions.length} visible mention(s) without replying`);
  }
  log("poll", `${mentions.length} mention(s) in window`);

  for (const entry of mentions) {
    const { mention } = entry;
    const verdict = decide(entry, state, { seeding, claimed });
    const who = `@${mention.authorUsername}`;

    if (verdict.action === "seed") {
      log("decide", `SEEDED ${mention.id} ${who} — ${verdict.reason}`);
      markProcessed(state, mention.id, "seeded");
      continue;
    }
    if (verdict.action === "skip") {
      announceOnce(`skip:${mention.id}`, "decide", `SKIPPED ${mention.id} ${who} — ${verdict.reason}`);
      // Only permanent refusals go in the ledger. A missing parent or an
      // unresolved author is a payload that can be better next poll, and
      // writing those down would blacklist a real mention forever.
      if (verdict.sticky && !state.processed[mention.id]) {
        markProcessed(state, mention.id, "skipped", { reason: verdict.reason });
      }
      continue;
    }
    if (verdict.action === "defer") {
      // Deferrals do change — the cap ages out — so they are logged each pass.
      log("decide", `DEFERRED ${mention.id} ${who} — ${verdict.reason}`);
      continue;
    }

    const resuming = verdict.action === "resume";
    const prior = state.processed[mention.id];

    if (resuming) {
      log("decide", `RESUME ${mention.id} ${who} — ${verdict.reason}`);
    } else {
      log("decide", `PROCESS ${mention.id} ${who} — forging ${entry.parent.url}`);
    }

    // Ack first, and claim the mention before any long work: a poll that fires
    // mid-forge must not see this one as new. The rate-limit ledger is charged
    // here too, at the moment of commitment. A resumed mention was acked and
    // charged on its first attempt — doing either again would put a second
    // "on it" in the thread and bill the hour twice for one forge.
    claimed.add(mention.id);
    const ackPost = resuming
      ? (prior?.ackId ? { id: prior.ackId, url: `https://x.com/i/status/${prior.ackId}` } : null)
      : await ack(mention.id);
    const attempts = resuming ? Number(prior?.attempts ?? 1) + 1 : 1;

    markProcessed(state, mention.id, "acked", { ackId: ackPost?.id, attempts });
    if (!resuming) {
      state.forges.push({ id: mention.id, author: mention.authorUsername, at: Date.now() });
    }
    saveState(state);

    if (DRY) {
      log("queue", `would queue forge for ${mention.id} (dry run stops here)`);
      continue;
    }
    queue.push({ ...entry, ackPost });
    log("queue", `queued ${mention.id} (depth ${queue.length})`);
  }

  if (seeding) {
    state.seededAt = new Date().toISOString();
    log("seed", "seeding complete; anything posted after this instant is fair game");
  }
  saveState(state);
}

/** Drain the queue one job at a time — the forge is not safe to run in parallel. */
async function drain(state, queue, stopped) {
  while (queue.length && !stopped()) {
    const job = queue.shift();
    log("worker", `serving ${job.mention.id} (${queue.length} waiting)`);
    await serve(job, state);
  }
}

// ---------------------------------------------------------------- self test

/**
 * A snowflake id for a given instant. Fixtures have to sit on a real timeline
 * now that the seed floor reads creation time out of the id — a hand-typed id
 * would be "created" in whatever year its digits happen to encode.
 */
function idAt(ms) {
  return String((BigInt(Math.round(ms)) - BigInt(X_EPOCH_MS)) << 22n);
}

const NOW = Date.now();
/** The daemon adopted history an hour ago; the fixture mention arrived a minute ago. */
const SEEDED_AT = new Date(NOW - HOUR_MS).toISOString();

function mentionFixture(over = {}, parentOver = {}) {
  const id = over.id ?? idAt(NOW - 60_000);
  const parentId = parentOver?.id ?? idAt(NOW - 120_000);
  return {
    mention: {
      id,
      url: `https://x.com/curiousdev/status/${id}`,
      text: "@forgegrok can you build this?",
      authorUsername: "curiousdev",
      authorName: "Curious Dev",
      authorResolved: true,
      createdAt: new Date(postTimeMs(id)).toISOString(),
      ...over,
    },
    parent: parentOver === null ? null : {
      id: parentId,
      url: `https://x.com/idea_guy/status/${parentId}`,
      text: "someone should make an app that maps every public bookshelf in a city",
      authorUsername: "idea_guy",
      authorName: "Idea Guy",
      authorResolved: true,
      createdAt: new Date(postTimeMs(parentId)).toISOString(),
      ...parentOver,
    },
  };
}

const FIXTURE_MENTION = mentionFixture();

const FIXTURE_RESULT = {
  post: FIXTURE_MENTION.parent,
  extraction: {
    idea: "A crowdsourced map of public bookshelves and little free libraries",
    problem: "Street libraries are invisible unless you walk past them",
    targetUser: "City readers who swap books",
    category: "software",
    searchQueries: ["little free library", "public bookshelf map"],
  },
  validation: {
    verdict: "risky",
    score: 41,
    demand: {
      score: 38,
      summary:
        "The sole piece of evidence is one post from 2026-08-02 with 210 likes and 41 replies asking for exactly this. A 7-day search returned 3 further posts, which is thin but not nothing.",
      signals: [],
    },
    feasibility: {
      score: 72,
      summary:
        "A convincing prototype is a map with crowdsourced pins and photos on a small backend. Seeding real locations is the hard part. One developer could ship this in a weekend.",
      weekendBuildable: true,
    },
    risks: ["Nobody adds the first pins", "Listings go stale within a season"],
    mvpRecommendation:
      "A single-city map where anyone can drop a pin with a photo, preloaded with 10 known shelves.",
  },
  spec: {
    name: "ShelfMap",
    tagline: "Crowdsourced map of every public bookshelf in your city",
    coreFeatures: ["Interactive city map with photo pins", "Drop a shelf in two taps"],
    uiDescription: "",
    sampleData: "",
    styleDirection: "",
  },
  prototype: { html: "<!doctype html><title>ShelfMap</title>", filename: "shelfmap.html" },
  reply: null,
};

/**
 * The same idea, routed to the film capability instead: no prototype, a film on
 * our media host, and the instruction that sent it there recorded on the
 * extraction. This is what a run looks like after "make a video of this".
 */
function videoResultFixture(over = {}) {
  const result = structuredClone(FIXTURE_RESULT);
  result.extraction.capability = "imagine-video";
  result.extraction.instruction = "make a video of this";
  result.prototype = null;
  result.media = {
    kind: "video",
    url: `https://${MEDIA_HOST}/film/concepts/shelfmap-1a2b3c4d.mp4`,
    durationSec: 6,
  };
  return { ...result, ...over };
}

/**
 * The self-test is adversarial on purpose: every line is a way this daemon
 * could embarrass the account, asserted rather than printed. It exits non-zero
 * on any failure so it can gate a deploy.
 *
 * Async only because the media-attachment path is, and it is exercised on the
 * one input that reaches an answer without touching the network — a run that
 * carries its own film. Nothing here opens a socket.
 */
async function selfTest() {
  const failures = [];
  const check = (name, pass, detail) => {
    process.stdout.write(`  ${pass ? "PASS" : "FAIL"}  ${name.padEnd(38)} ${detail ?? ""}\n`);
    if (!pass) failures.push(name);
  };
  const seeded = () => {
    const s = emptyState();
    s.seededAt = SEEDED_AT;
    return s;
  };
  const verdictOf = (entry, state, seeding = false) => decide(entry, state, { seeding });
  const shows = (v) => `-> ${v.action.toUpperCase()} (${v.reason})`;

  process.stdout.write(`\nself-test — no network, no state file, no posting\n\nrails\n`);

  check("fresh mention is forged", (() => {
    const v = verdictOf(FIXTURE_MENTION, seeded());
    return v.action === "process";
  })(), shows(verdictOf(FIXTURE_MENTION, seeded())));

  const selfAuthored = mentionFixture({ authorUsername: "ForgeGrok" });
  check("mention by the bot refused",
    verdictOf(selfAuthored, seeded()).action === "skip",
    shows(verdictOf(selfAuthored, seeded())));

  check("first ever run only seeds",
    verdictOf(FIXTURE_MENTION, emptyState(), true).action === "seed",
    shows(verdictOf(FIXTURE_MENTION, emptyState(), true)));

  // The invariant that survives a deleted state file: seeding stamps an instant,
  // and nothing older than that instant is ever answerable again.
  const preSeed = mentionFixture({ id: idAt(NOW - 2 * HOUR_MS) });
  check("mention older than the seed refused",
    verdictOf(preSeed, seeded()).action === "skip",
    shows(verdictOf(preSeed, seeded())));

  const doneState = seeded();
  markProcessed(doneState, FIXTURE_MENTION.mention.id, "replied");
  check("mention already in state refused",
    verdictOf(FIXTURE_MENTION, doneState).action === "skip",
    shows(verdictOf(FIXTURE_MENTION, doneState)));

  // Two copies of one mention inside a single poll batch, exactly as cycle()
  // sees them: the claim the first copy takes is what refuses the second.
  const batchState = seeded();
  const batchClaims = new Set();
  const firstPass = decide(FIXTURE_MENTION, batchState, { seeding: false, claimed: batchClaims });
  batchClaims.add(FIXTURE_MENTION.mention.id);
  markProcessed(batchState, FIXTURE_MENTION.mention.id, "acked", { ackId: "ack1", attempts: 1 });
  const secondPass = decide(FIXTURE_MENTION, batchState, { seeding: false, claimed: batchClaims });
  check("duplicate in one batch refused",
    firstPass.action === "process" && secondPass.action === "skip",
    `1st PROCESS, 2nd ${secondPass.action.toUpperCase()} (${secondPass.reason})`);

  const unresolved = mentionFixture({ authorUsername: "unknown", authorResolved: false });
  check("unresolved author refused",
    verdictOf(unresolved, seeded()).action === "skip"
      && verdictOf(unresolved, seeded()).sticky === false,
    shows(verdictOf(unresolved, seeded())));

  const ownParent = mentionFixture({}, { authorUsername: "forgegrok", text: ACK_TEXT });
  check("forging our own post refused",
    verdictOf(ownParent, seeded()).action === "skip",
    shows(verdictOf(ownParent, seeded())));

  const orphan = mentionFixture({}, null);
  check("mention with no parent refused",
    verdictOf(orphan, seeded()).action === "skip"
      && verdictOf(orphan, seeded()).sticky === false,
    shows(verdictOf(orphan, seeded())));

  process.stdout.write(`\ncaps\n`);

  const authorCapped = seeded();
  authorCapped.forges = Array.from({ length: PER_AUTHOR_PER_HOUR }, (_, i) => ({
    id: `x${i}`, author: "CuriousDev", at: NOW - 60_000,
  }));
  check(`${PER_AUTHOR_PER_HOUR + 1}th from one author deferred`,
    verdictOf(FIXTURE_MENTION, authorCapped).action === "defer",
    shows(verdictOf(FIXTURE_MENTION, authorCapped)));

  const globalCapped = seeded();
  globalCapped.forges = Array.from({ length: GLOBAL_PER_HOUR }, (_, i) => ({
    id: `g${i}`, author: `other${i}`, at: NOW - 60_000,
  }));
  check(`${GLOBAL_PER_HOUR + 1}th forge in the hour deferred`,
    verdictOf(FIXTURE_MENTION, globalCapped).action === "defer",
    shows(verdictOf(FIXTURE_MENTION, globalCapped)));

  const staleCap = seeded();
  staleCap.forges = Array.from({ length: GLOBAL_PER_HOUR }, (_, i) => ({
    id: `s${i}`, author: `other${i}`, at: NOW - HOUR_MS - 1_000,
  }));
  check("caps release after an hour",
    verdictOf(FIXTURE_MENTION, staleCap).action === "process",
    shows(verdictOf(FIXTURE_MENTION, staleCap)));

  process.stdout.write(`\ncrash recovery\n`);

  const crashed = seeded();
  markProcessed(crashed, FIXTURE_MENTION.mention.id, "acked", { ackId: "9001", attempts: 1 });
  const resumed = verdictOf(FIXTURE_MENTION, crashed);
  check("acked-then-killed resumes", resumed.action === "resume", shows(resumed));
  check("resume reuses the recorded ack",
    crashed.processed[FIXTURE_MENTION.mention.id].ackId === "9001",
    "ack 9001 is threaded under, never reposted");

  const exhausted = seeded();
  markProcessed(exhausted, FIXTURE_MENTION.mention.id, "acked", {
    ackId: "9001", attempts: MAX_FORGE_ATTEMPTS,
  });
  check("resume budget is finite",
    verdictOf(FIXTURE_MENTION, exhausted).action === "skip",
    shows(verdictOf(FIXTURE_MENTION, exhausted)));

  process.stdout.write(`\ncomposition (limit ${CHAR_LIMIT} raw code points, link included)\n`);

  const link = `${APP}/run/mfk2p3-1a2b3c4d`;
  const texts = [];
  const compose = (name, result, l = link, extra) => {
    const text = composeFinal(result, l);
    texts.push(text);
    check(name, cp(text) <= CHAR_LIMIT && (!extra || extra(text)), `${cp(text)} cp`);
    return text;
  };

  const nominal = compose("nominal reply", FIXTURE_RESULT, link,
    (t) => t.includes(link) && t.includes("Verdict:"));

  const bloated = structuredClone(FIXTURE_RESULT);
  bloated.spec.tagline = "A ".repeat(120) + "very long tagline that cannot possibly fit";
  bloated.validation.feasibility.summary =
    "This is an extremely long feasibility sentence written purely to force the composer to clip and then drop it entirely so the guarantee can be observed rather than asserted";
  bloated.validation.demand.summary = bloated.validation.feasibility.summary;
  bloated.validation.mvpRecommendation = bloated.validation.feasibility.summary;
  bloated.validation.risks = [];
  compose("every clause bloated", bloated, link, (t) => t.includes(link));

  const tagline200 = structuredClone(FIXTURE_RESULT);
  tagline200.spec.tagline =
    "A neighbourhood map that shows every free bookshelf nearby, tells you roughly what is on "
    + "it right now, and lets any passer-by add a shelf, correct a listing or flag an empty one "
    + "in under two taps from the pavement";
  compose(`${cp(tagline200.spec.tagline)}-char tagline`, tagline200, link, (t) => t.includes(link));

  compose("no share link", FIXTURE_RESULT, null,
    (t) => !/Prototype:\s*$|Details:\s*$/.test(t));

  // The honest no-build reply: nothing was built, so nothing may claim it was.
  const noBuild = structuredClone(FIXTURE_RESULT);
  noBuild.validation.verdict = "skip";
  noBuild.validation.demand.summary =
    "Outside the original thread almost nobody has asked for a directory of street bookshelves.";
  noBuild.spec = null;
  noBuild.prototype = null;
  const skipText = compose("skip verdict, nothing built", noBuild, link,
    (t) => !/prototype|built/i.test(t) && t.includes("Verdict: skip") && t.includes(link));

  const empty = compose("run with no validation at all", { spec: { name: "Thing" } }, link,
    (t) => !t.includes(": .") && !/does not support/.test(t));

  // A film run gets the film template — and must never claim a prototype it
  // does not have, nor spend its length linking to a video already attached.
  const filmText = compose("film run names what is attached", videoResultFixture(), link,
    (t) =>
      t.startsWith("Rendered a concept film for this one — ShelfMap:")
      && t.includes("Verdict: risky")
      && t.includes(`Full run: ${link}`)
      && !/prototype|built/i.test(t));

  const filmBloated = videoResultFixture();
  filmBloated.spec = { ...filmBloated.spec, tagline: tagline200.spec.tagline };
  compose("film run with an overlong tagline", filmBloated, link,
    (t) => t.includes(`Full run: ${link}`) && t.includes("Verdict:"));

  compose("film run with no share link", videoResultFixture(), null,
    (t) => !/Full run:\s*$/.test(t) && t.startsWith("Rendered a concept film"));

  // A share link longer than a post is not a real case; a *truncated* link is
  // what makes it worth a check. Whatever comes back must still be clickable.
  const absurd = `${APP}/run/${"x".repeat(300)}`;
  const dropped = composeFinal(FIXTURE_RESULT, absurd);
  check("an unpostable link is dropped, not cut",
    cp(dropped) <= CHAR_LIMIT && !dropped.includes("xxx"),
    `${cp(dropped)} cp: ${dropped}`);

  const overLimit = texts.filter((t) => cp(t) > CHAR_LIMIT);
  check("no reply exceeds the limit", overLimit.length === 0, `${texts.length} composed`);
  check("no numeric score anywhere",
    !texts.some((t) => /\bscore\b|\d+\s*\/\s*100/i.test(t)) &&
    !texts.some((t) => /\d/.test(t.split(link)[0])),
    "digits only ever appear inside the share URL");
  check("ack and stall fit",
    cp(ACK_TEXT) <= CHAR_LIMIT && cp(STALL_TEXT) <= CHAR_LIMIT,
    `${cp(ACK_TEXT)} / ${cp(STALL_TEXT)} cp`);

  process.stdout.write(`\nwhat leaves this process\n`);

  // The retry rule that keeps one forge from becoming two posts. What the body
  // itself carries — the instruction that came in, the video going out — is
  // asserted in the two sections below.
  const refusal = (status, reason) =>
    provablyUnpublished(new HttpError(status, JSON.stringify({ reason })));
  check("only pre-publish failures retry",
    refusal(429, "rate_limited") && refusal(413, "media_too_large")
      && refusal(502, "processing_failed")
      && !refusal(504, "timeout") && !refusal(502, "network_error")
      && !provablyUnpublished(new TypeError("fetch failed")),
    "a lost answer is never re-sent");

  process.stdout.write(`\nintent (what the tagger actually asked for)\n`);

  // The headline case: an explicit ask has to survive the trip to the router,
  // or the whole capability toolkit is unreachable from X.
  const videoAsk = mentionFixture({
    text: "@forgegrok @a_friend make a video of this https://t.co/abc123XY",
  });
  const asked = instructionFrom(videoAsk.mention.text);
  check("explicit video ask survives stripping",
    asked === "make a video of this", JSON.stringify(asked));
  check("explicit ask reaches the analyze phase",
    JSON.stringify(analyzeBody(videoAsk.parent.url, asked))
      === JSON.stringify({ url: videoAsk.parent.url, instruction: "make a video of this" }),
    "{url, instruction}");

  check("a request in the default fixture carries too",
    instructionFrom(FIXTURE_MENTION.mention.text) === "can you build this?",
    JSON.stringify(instructionFrom(FIXTURE_MENTION.mention.text)));

  // A bare summons is the common case, and it must not invent an instruction:
  // an empty one would tell the router the tagger asked for something.
  const bare = ["@forgegrok", "@forgegrok!", " @ForgeGrok @someone_else ", "@forgegrok https://t.co/x"];
  check("a bare summons carries no instruction",
    bare.every((t) => instructionFrom(t) === null),
    `${bare.length} phrasings -> null`);
  check("no instruction means no key",
    !("instruction" in analyzeBody("https://x.com/a/status/1", null)),
    "{url}");

  check("an instruction can never exceed a post",
    cp(instructionFrom(`@${HANDLE} ${"build ".repeat(120)}`)) <= INSTRUCTION_MAX,
    `clipped to <= ${INSTRUCTION_MAX} cp`);

  // The one thing stripping must not do: eat words that are not addressing.
  check("an email-shaped word is not a handle",
    instructionFrom("@forgegrok mail hi@example please") === "mail hi@example please",
    JSON.stringify(instructionFrom("@forgegrok mail hi@example please")));

  process.stdout.write(`\nmedia attachment\n`);

  const filmUrl = videoResultFixture().media.url;
  check("the film is offered to the reply route",
    allowedMediaUrl(filmUrl) === filmUrl, filmUrl.slice(0, 52) + "…");

  // Exactly the shapes apps/web/lib/media-source.ts refuses. Sending one of
  // these would 400 the whole reply, so they are dropped here first.
  const refused = [
    `https://evil-${MEDIA_HOST}/clip.mp4`,
    `https://${MEDIA_HOST}.evil.com/clip.mp4`,
    `https://evil.com/${MEDIA_HOST}/clip.mp4`,
    `http://${MEDIA_HOST}/clip.mp4`,
    `https://${MEDIA_HOST}:8443/clip.mp4`,
    `https://user:pass@${MEDIA_HOST}/clip.mp4`,
    "not a url",
  ];
  check("a film off our host loses the attachment",
    refused.every((u) => allowedMediaUrl(u) === null),
    `${refused.length} look-alikes refused`);

  check("a per-build clip has a predictable address",
    demoClipUrl(FIXTURE_RESULT) === `https://${MEDIA_HOST}/${DEMO_CLIP_DIR}/shelfmap.mp4`,
    `${DEMO_CLIP_DIR}/shelfmap.mp4`);
  check("a run with no spec probes nothing",
    demoClipUrl({ spec: null }) === null, "no name, no probe");

  // No network: a run carrying its own film short-circuits before the probe.
  const attached = await attachmentFor(videoResultFixture());
  check("a film run attaches its film", attached === filmUrl, "no HEAD needed");
  const offHost = videoResultFixture();
  offHost.media = { kind: "video", url: "https://elsewhere.example/film.mp4" };
  offHost.spec = null; // nothing to probe for, so the check stays offline
  check("a film we cannot attach is dropped, not fatal",
    (await attachmentFor(offHost)) === null, "reply still goes out");

  const withMedia = replyBody(filmText, "1999000000000000001", filmUrl);
  const withoutMedia = replyBody(nominal, "1999000000000000001", null);
  check("the reply body carries the video",
    withMedia.mediaUrl === filmUrl && withMedia.confirm === true
      && withMedia.text === filmText && withMedia.inReplyToId === "1999000000000000001",
    "{text, inReplyToId, confirm, mediaUrl}");
  check("a text-only reply carries no media key",
    !("mediaUrl" in withoutMedia) && withoutMedia.confirm === true,
    "{text, inReplyToId, confirm}");
  check("publishing still needs the confirmation",
    replyBody("x", "1", filmUrl).confirm === true,
    "confirm: true, never inferred");

  process.stdout.write(`\nthe thread this produces\n`);
  process.stdout.write(`  1. someone tags @${HANDLE}\n`);
  process.stdout.write(`  2. ack   ${ACK_TEXT}\n`);
  process.stdout.write(`  3. final ${nominal}\n`);
  process.stdout.write(`\n  no-build variant: ${skipText}\n`);
  process.stdout.write(`  no-validation variant: ${empty}\n`);
  process.stdout.write(`  film variant:         ${filmText}\n`);
  process.stdout.write(`  (film attached natively from ${MEDIA_HOST})\n`);

  process.stdout.write(
    `\n${failures.length === 0 ? "all checks passed" : `FAILED: ${failures.join(", ")}`}\n\n`,
  );
  return failures.length === 0 ? 0 : 1;
}

// ---------------------------------------------------------------- main

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`${err.message}\n\n${USAGE}`);
    process.exit(2);
  }
  if (opts.help) {
    process.stdout.write(USAGE);
    return 0;
  }
  if (opts.selfTest) return selfTest();

  DRY = opts.dryRun;

  const token = bearerToken();
  const { state, fresh, resealed } = loadState();
  log("boot", `watching @${HANDLE} — mode ${opts.once ? "once" : "loop"}${DRY ? " (dry run)" : ""}`);
  log("boot", `state ${existsSync(STATE_FILE) ? STATE_FILE : "(none yet — first ever run)"}`);
  if (resealed) log("boot", "seed marker with an empty ledger: adopting history again rather than trusting it");
  else if (fresh) log("boot", "no seed marker: this run adopts history instead of answering it");
  else log("boot", `seeded ${state.seededAt}, ${Object.keys(state.processed).length} mention(s) on record`);

  const queue = [];
  /** Mentions this process has already acked — see decide()'s claimed rail. */
  const claimed = new Set();
  let stopping = false;
  const stopped = () => stopping;

  process.on("SIGINT", () => {
    if (stopping) process.exit(130);
    stopping = true;
    log("boot", "SIGINT — finishing current work, then exiting");
  });

  if (opts.once) {
    await cycle(state, token, queue, claimed);
    await drain(state, queue, stopped);
    log("boot", "single cycle complete");
    return 0;
  }

  // Polling and forging run side by side. Sequencing them would mean a mention
  // arriving during a ten-minute build waits ten minutes for its "on it" — the
  // exact silence the ack exists to prevent. Only the *worker* is serial, which
  // is what "one pipeline at a time" actually requires; acking is cheap and
  // happens the moment a mention is seen.
  const poller = (async () => {
    while (!stopping) {
      try {
        await cycle(state, token, queue, claimed);
      } catch (err) {
        log("poll", `cycle failed: ${err.message}`);
      }
      for (let waited = 0; waited < POLL_MS && !stopping; waited += 500) await sleep(500);
    }
  })();

  const worker = (async () => {
    while (!stopping) {
      if (!queue.length) {
        await sleep(250);
        continue;
      }
      try {
        await drain(state, queue, stopped);
      } catch (err) {
        log("worker", `drain failed: ${err.message}`);
      }
    }
  })();

  await Promise.all([poller, worker]);
  if (queue.length) log("boot", `${queue.length} acked mention(s) left queued; they resume on next boot`);
  log("boot", "stopped cleanly");
  return 0;
}

// The pure halves — decision rules and reply composition — are exported so they
// can be exercised against real captured runs without a network or a state file.
// Only a direct invocation starts the daemon.
export {
  decide, composeFinal, shortestReason, emptyState, markProcessed, runPhase,
  instructionFrom, analyzeBody, replyBody, allowedMediaUrl, demoClipUrl, attachmentFor,
  ACK_TEXT, STALL_TEXT, CHAR_LIMIT, MEDIA_HOST, DEMO_CLIP_DIR,
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then(
    (code) => process.exit(code ?? 0),
    (err) => {
      process.stderr.write(`${stamp()} [fatal] ${err?.stack ?? err}\n`);
      process.exit(1);
    },
  );
}
