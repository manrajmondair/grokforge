/**
 * Small in-process throttles for the public API routes.
 *
 * Scope, stated honestly: this state lives at module level, so it is **per
 * function instance**. Fluid Compute reuses instances across requests, which is
 * why it works at all — a warm instance really does remember the last caller —
 * but a cold start begins with an empty ledger and two concurrent instances
 * count separately. That makes this abuse dampening for the expensive upstream
 * calls (X search, Grok), not a distributed quota. Nothing here should be
 * relied on for correctness or billing.
 *
 * No storage round-trip, no dependencies: every operation is O(1) amortized
 * against Maps that are swept on a timer.
 */

// ---------- caller identity ----------

/**
 * The caller's address as seen by the platform edge. Vercel appends the real
 * client IP as the first hop of `x-forwarded-for`; later hops are proxies and
 * are trivially spoofable, so only the first is ever read. Falls back to a
 * single shared bucket for local dev, where the header is absent.
 */
export function clientId(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  const first = forwarded.split(",")[0]?.trim() ?? "";
  return first || "local";
}

// ---------- token bucket ----------

export interface TokenBucketOptions {
  /** bucket capacity, and the number of tokens restored per window */
  limit: number;
  /** milliseconds for a fully drained bucket to refill */
  windowMs: number;
}

export interface TokenBucketResult {
  ok: boolean;
  /** seconds until the next token is available; 0 when `ok` */
  retryAfterSec: number;
}

interface Entry {
  tokens: number;
  updatedAt: number;
  windowMs: number;
}

const entries = new Map<string, Entry>();

const SWEEP_INTERVAL_MS = 60_000;
let lastSweep = 0;

/**
 * Drops buckets that have sat idle long enough to have refilled completely —
 * they are indistinguishable from a first-time caller, so keeping them only
 * costs memory. Runs at most once a minute, on the back of a real request.
 */
function sweep(now: number): void {
  if (now - lastSweep < SWEEP_INTERVAL_MS) return;
  lastSweep = now;
  for (const [key, entry] of entries) {
    if (now - entry.updatedAt > entry.windowMs * 2) entries.delete(key);
  }
}

/**
 * Spends one token from `id`'s bucket within `bucket`. Refill is continuous
 * rather than stepped, so a caller who has just been turned away recovers
 * gradually instead of waiting for a window edge.
 */
export function takeToken(
  bucket: string,
  id: string,
  opts: TokenBucketOptions,
): TokenBucketResult {
  const now = Date.now();
  sweep(now);

  const { limit, windowMs } = opts;
  if (limit <= 0 || windowMs <= 0) {
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil(windowMs / 1000)) };
  }

  // NUL separates the two segments so a caller id can never forge a key in
  // another bucket.
  const key = `${bucket}\u0000${id}`;
  const existing = entries.get(key);
  const entry: Entry = existing ?? { tokens: limit, updatedAt: now, windowMs };

  const perMs = limit / windowMs;
  if (existing) {
    const elapsed = Math.max(0, now - entry.updatedAt);
    entry.tokens = Math.min(limit, entry.tokens + elapsed * perMs);
    entry.windowMs = windowMs;
  }
  entry.updatedAt = now;
  entries.set(key, entry);

  if (entry.tokens >= 1) {
    entry.tokens -= 1;
    return { ok: true, retryAfterSec: 0 };
  }

  const waitMs = (1 - entry.tokens) / perMs;
  return { ok: false, retryAfterSec: Math.max(1, Math.ceil(waitMs / 1000)) };
}

// ---------- in-flight concurrency ----------

export interface Slot {
  ok: boolean;
  /** idempotent; safe to call from a `finally` that may run twice */
  release: () => void;
}

interface Held {
  at: number;
}

const slots = new Map<string, Held[]>();

/**
 * A hold is abandoned if it outlives the platform's function ceiling — the
 * instance that owned it was killed mid-run and will never call release().
 * Without this, one killed request would permanently shrink the instance's
 * capacity.
 */
const SLOT_MAX_HOLD_MS = 300_000;

const noop = (): void => {};

/**
 * Takes one of `max` concurrent slots in `bucket`. The returned `release` must
 * run in a `finally` — including on the client-disconnect path, where the
 * stream body still runs to completion.
 */
export function acquireSlot(
  bucket: string,
  max: number,
  maxHoldMs: number = SLOT_MAX_HOLD_MS,
): Slot {
  const now = Date.now();
  const held = (slots.get(bucket) ?? []).filter((s) => now - s.at < maxHoldMs);
  slots.set(bucket, held);

  if (max <= 0 || held.length >= max) return { ok: false, release: noop };

  const mine: Held = { at: now };
  held.push(mine);

  let released = false;
  return {
    ok: true,
    release: () => {
      if (released) return;
      released = true;
      const list = slots.get(bucket);
      if (!list) return;
      const index = list.indexOf(mine);
      if (index >= 0) list.splice(index, 1);
    },
  };
}

/** Slots currently held on this instance. Diagnostics only. */
export function slotsInUse(bucket: string): number {
  const now = Date.now();
  return (slots.get(bucket) ?? []).filter((s) => now - s.at < SLOT_MAX_HOLD_MS).length;
}
