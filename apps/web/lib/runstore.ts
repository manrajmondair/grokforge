// Durable storage for finished forge runs, so a run can outlive the tab it was
// forged in and be handed to someone else as a link.
//
// Server-only by construction: every function here reads BLOB_READ_WRITE_TOKEN,
// which must never reach the browser. Import this from route handlers and
// server components only. (There is no `server-only` package in this workspace
// and no new dependencies are permitted, so the guarantee is by convention:
// the only importers are app/api/runs/route.ts and app/run/[id]/page.tsx.)
//
// The Blob REST API is spoken directly with fetch — @vercel/blob is not
// installed, and one PUT plus one list call does not justify a dependency.
//
// Every failure path returns null. Persistence is a bonus on top of a run that
// already succeeded; it must never be able to break one.

import type { ForgeRunResult } from "@forge/artifact-schema";

const BLOB_BASE = "https://blob.vercel-storage.com";
const BLOB_API_VERSION = "7";

/** Ids are generated here, but they arrive back from user-controlled URLs. */
const ID_PATTERN = /^[a-z0-9-]{6,40}$/;

function readToken(): string | null {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  return typeof token === "string" && token.length > 0 ? token : null;
}

function pathnameFor(id: string): string {
  return `runs/${id}.json`;
}

function asObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/**
 * Minimal structural check: enough to know a blob (or a POST body) is a forge
 * run and not arbitrary JSON, without duplicating the schema. `spec`,
 * `prototype`, `reply` and `heroImage` are all legitimately null — a `skip`
 * verdict never reaches the build bay — so none of them are required.
 */
export function isRunResultShape(value: unknown): value is ForgeRunResult {
  const bag = asObject(value);
  if (!bag) return false;

  const post = asObject(bag["post"]);
  const extraction = asObject(bag["extraction"]);
  const validation = asObject(bag["validation"]);
  if (!post || !extraction || !validation) return false;

  if (typeof post["id"] !== "string") return false;
  if (typeof post["text"] !== "string") return false;
  if (typeof post["authorUsername"] !== "string") return false;

  const verdict = validation["verdict"];
  if (verdict !== "build" && verdict !== "risky" && verdict !== "skip") return false;
  if (typeof validation["score"] !== "number") return false;
  if (!asObject(validation["demand"]) || !asObject(validation["feasibility"])) {
    return false;
  }

  return true;
}

/** Sortable-by-time prefix plus enough randomness to make guessing pointless. */
function newRunId(): string {
  return `${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`;
}

/**
 * Store a finished run and return its share id, or null when the feature is
 * unavailable (no token) or the write failed. Callers treat null as "no share
 * link this time" and carry on.
 */
export async function saveRun(result: ForgeRunResult): Promise<string | null> {
  const token = readToken();
  if (!token) return null;

  const id = newRunId();

  try {
    const response = await fetch(`${BLOB_BASE}/${pathnameFor(id)}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "x-api-version": BLOB_API_VERSION,
        // The pathname is already unique; a random suffix would make the id we
        // hand back unable to find its own blob.
        "x-add-random-suffix": "0",
        "x-content-type": "application/json",
      },
      body: JSON.stringify(result),
      cache: "no-store",
    });

    if (!response.ok) {
      console.error("[runstore] save failed:", response.status, response.statusText);
      return null;
    }

    const body = asObject(await response.json());
    // A response without a public url means nothing readable was stored, so
    // the id would be a dead link.
    return typeof body?.["url"] === "string" && body["url"] ? id : null;
  } catch (err) {
    console.error("[runstore] save threw:", err);
    return null;
  }
}

/**
 * Fetch a stored run by share id. Returns null for a malformed id, a missing
 * blob, unreachable storage, or a payload that is not a forge run.
 */
export async function loadRun(id: string): Promise<ForgeRunResult | null> {
  const token = readToken();
  // Validate before the id is spliced into any URL.
  if (!token || !ID_PATTERN.test(id)) return null;

  const pathname = pathnameFor(id);

  try {
    // Blob urls carry a store-specific random segment, so the public url cannot
    // be derived from the pathname — it has to be looked up.
    const listing = await fetch(
      `${BLOB_BASE}?prefix=${encodeURIComponent(pathname)}&limit=1`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "x-api-version": BLOB_API_VERSION,
        },
        cache: "no-store",
      },
    );
    if (!listing.ok) return null;

    const parsed = asObject(await listing.json());
    const blobs = parsed?.["blobs"];
    if (!Array.isArray(blobs)) return null;

    let url: string | null = null;
    for (const entry of blobs) {
      const blob = asObject(entry);
      // Prefix matching would also accept `runs/<id>.json-something`; require
      // the exact pathname.
      if (blob?.["pathname"] === pathname && typeof blob["url"] === "string") {
        url = blob["url"] as string;
        break;
      }
    }
    if (!url) return null;

    const document = await fetch(url, { cache: "no-store" });
    if (!document.ok) return null;

    const value: unknown = await document.json();
    return isRunResultShape(value) ? value : null;
  } catch (err) {
    console.error("[runstore] load threw:", err);
    return null;
  }
}
