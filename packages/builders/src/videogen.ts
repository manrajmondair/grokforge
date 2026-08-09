// Grok Imagine concept film. Plain fetch against the video endpoints at
// api.x.ai, same shape as the image client in ./imagine and the chat client in
// ./grok.
//
// Unlike the hero shot, this artifact is NOT a garnish — for an imagine-video
// run the film IS the deliverable, so it cannot be quietly swallowed. The
// contract is inverted accordingly: the hero returns null on failure, this
// throws GrokError, and the route reports the miss the same way it reports a
// prototype that did not compile.
//
// The generated file is also too large to inline as a data: URI the way the
// hero is, so the bytes are parked in our own blob store and the run carries a
// public URL. That URL outlives the short-lived signed link the API hands back,
// and it sits on the one host the reply path is already allowed to fetch from.

import type { BuildSpec } from "@forge/artifact-schema";
import { GrokError } from "./grok";
import { toFilename } from "./html";

const GENERATE_ENDPOINT = "https://api.x.ai/v1/videos/generations";
const STATUS_ENDPOINT = "https://api.x.ai/v1/videos";
const MODEL = "grok-imagine-video";

const BLOB_BASE = "https://blob.vercel-storage.com";
const BLOB_API_VERSION = "7";

/** What the prompt asks for, and what the caller reports to the console. */
const DURATION_SEC = 8;

/** Hard wall-clock ceiling for submit + poll + download + upload. */
const TOTAL_BUDGET_MS = 210_000;
const SUBMIT_TIMEOUT_MS = 30_000;
const POLL_TIMEOUT_MS = 15_000;
const POLL_INTERVAL_MS = 3_000;
const DOWNLOAD_TIMEOUT_MS = 45_000;
const UPLOAD_TIMEOUT_MS = 45_000;
/** A second full pass is only worth starting if there is real time left. */
const RETRY_FLOOR_MS = 70_000;

/**
 * Matches the ceiling the reply path enforces when it pulls a clip back down to
 * attach it to a post. A film larger than this would upload here and then be
 * refused there, which is a worse failure than refusing it now.
 */
const MAX_BYTES = 40 * 1024 * 1024;

// ---------- host access ----------

interface GlobalHost {
  process?: { env?: Record<string, string | undefined> };
}

/**
 * Read through globalThis at call time. Nothing in this package may capture an
 * environment variable at module scope: these modules are imported by a build
 * that has no secrets loaded, and a top-level read would bake in `undefined`.
 */
function env(name: string): string | null {
  const value = (globalThis as unknown as GlobalHost).process?.env?.[name];
  return typeof value === "string" && value.length > 0 ? value : null;
}

// ---------- prompt ----------

/** Collapse whitespace and cut at a word boundary so the prompt stays tight. */
function condense(text: string, limit: number): string {
  const flat = (text ?? "").replace(/\s+/g, " ").trim();
  if (flat.length <= limit) return flat;
  const cut = flat.slice(0, limit);
  const space = cut.lastIndexOf(" ");
  return (space > limit * 0.6 ? cut.slice(0, space) : cut).trim();
}

/**
 * Stable index from a string. The same spec should get the same camera move on
 * every run — a film that reframes itself between two runs of the same idea
 * reads as noise rather than art direction.
 */
function seedFrom(text: string): number {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/**
 * One move, named in the language a camera operator would use. Left to itself
 * the model cuts between three unrelated setups inside eight seconds, which
 * reads as a trailer for nothing; a single named move keeps it one shot.
 */
const CAMERA_MOVES = [
  "one continuous slow dolly-in that closes on the subject",
  "one continuous smooth orbital arc circling the subject",
  "one continuous crane-down descending onto the subject",
  "one continuous lateral tracking glide past the subject",
  "one continuous slow push-in with a rack focus landing on the subject",
];

/**
 * Accent vocabulary, deliberately excluding neutrals: the frame is already
 * monochrome, so "silver" or "ivory" as the accent means no accent at all.
 */
const ACCENT_WORDS = [
  "amber", "gold", "copper", "brass", "bronze", "crimson", "scarlet", "red",
  "orange", "cobalt", "azure", "blue", "cyan", "teal", "turquoise", "emerald",
  "green", "lime", "indigo", "violet", "purple", "magenta", "pink", "rose",
  "coral", "sage", "mint",
];

/**
 * Pull the one accent the film is allowed out of the spec's style direction —
 * a hex value if it names one, otherwise the first colour word it uses.
 */
function accentFrom(styleDirection: string): string {
  const text = (styleDirection ?? "").toLowerCase();

  const hex = text.match(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/);
  if (hex && hex[0]) return `the exact colour ${hex[0].toUpperCase()}`;

  for (const word of ACCENT_WORDS) {
    if (new RegExp(`\\b${word}\\b`).test(text)) return `${word}`;
  }

  return "cold electric blue";
}

/**
 * One art-directed shot. The rules here exist because the model reliably breaks
 * them unnoticed: it renders invented UI, it letters the product name across
 * the frame in melted glyphs, and it fills the palette until nothing is the
 * subject. Each of those is ruled out explicitly rather than implied.
 */
function buildPrompt(spec: BuildSpec): string {
  const name = condense(spec.name, 60) || "an unnamed product";
  const tagline = condense(spec.tagline, 140);
  const style = condense(spec.styleDirection, 200);
  const feature = condense(spec.coreFeatures?.[0] ?? "", 120);

  const move = CAMERA_MOVES[seedFrom(name) % CAMERA_MOVES.length] ?? CAMERA_MOVES[0]!;
  const accent = accentFrom(spec.styleDirection ?? "");

  const parts = [
    `An ${DURATION_SEC}-second cinematic product-concept film for ${name}.`,
    tagline ? `The concept: ${tagline}.` : "",
    feature ? `The idea it has to convey in one shot: ${feature}.` : "",
    style ? `Art direction to interpret: ${style}.` : "",
    `Camera: ${move}. One shot only — no cuts, no montage, no scene changes, no transitions.`,
    `Subject: a single focal object — one sculptural product form or abstract emblem standing for the concept — held in deep negative space.`,
    `Colour: monochrome throughout, near-black ground and graphite tones, with ${accent} as the ONLY colour in the frame, used sparingly as light glancing off the subject.`,
    `Lighting and finish: moody volumetric key light, soft falloff, shallow depth of field, slow drifting haze, fine film grain, restrained specular highlights, photoreal or precise 3D render.`,
    `Pacing: settle on the subject and hold — deliberate, expensive, unhurried. The final second rests on a clean frame.`,
    `Absolutely no text, no words, no letters, no numbers, no captions, no titles, no subtitles, no logos, no typography, no watermarks anywhere in any frame.`,
    `No user interface, no screens, no dashboards, no charts, no people, no hands, no split screens, no collage, no picture-in-picture, no borders or frames.`,
  ];

  return parts.filter(Boolean).join(" ");
}

// ---------- transport ----------

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function budget(deadline: number, ceiling: number): number {
  return Math.min(ceiling, deadline - Date.now());
}

interface SubmitResponse {
  request_id?: unknown;
  id?: unknown;
}

interface StatusResponse {
  status?: unknown;
  video?: { url?: unknown } | null;
  url?: unknown;
  error?: unknown;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** Hand the prompt to Imagine and take back the job id. */
async function submit(key: string, prompt: string, deadline: number): Promise<string> {
  const remaining = budget(deadline, SUBMIT_TIMEOUT_MS);
  if (remaining <= 0) throw new Error("out of time before the render was submitted");

  const res = await fetchWithTimeout(
    GENERATE_ENDPOINT,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({ model: MODEL, prompt }),
    },
    remaining,
  );

  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    throw new Error(`Imagine refused the render (${res.status}): ${detail}`);
  }

  const parsed = (await res.json()) as SubmitResponse;
  const id = asString(parsed.request_id) ?? asString(parsed.id);
  if (!id) throw new Error("Imagine returned no request id");
  return id;
}

/**
 * Poll until the render lands. A single failed poll is not a failed render —
 * the job outlives one flaky request — so transport faults here are absorbed
 * and the loop keeps its own deadline as the only thing that ends it.
 */
async function awaitRender(key: string, requestId: string, deadline: number): Promise<string> {
  const statusUrl = `${STATUS_ENDPOINT}/${encodeURIComponent(requestId)}`;
  let lastStatus = "pending";

  while (Date.now() < deadline - DOWNLOAD_TIMEOUT_MS) {
    await sleep(POLL_INTERVAL_MS);

    const remaining = budget(deadline - DOWNLOAD_TIMEOUT_MS, POLL_TIMEOUT_MS);
    if (remaining <= 0) break;

    let parsed: StatusResponse;
    try {
      const res = await fetchWithTimeout(
        statusUrl,
        { method: "GET", headers: { Authorization: `Bearer ${key}` } },
        remaining,
      );
      if (!res.ok) {
        // A 4xx that is not 404 means the job itself is bad, not the request.
        if (res.status >= 400 && res.status < 500 && res.status !== 404 && res.status !== 429) {
          const detail = (await res.text().catch(() => "")).slice(0, 300);
          throw new Error(`Imagine rejected the status check (${res.status}): ${detail}`);
        }
        continue;
      }
      parsed = (await res.json()) as StatusResponse;
    } catch (err) {
      if (err instanceof Error && /rejected the status check/.test(err.message)) throw err;
      continue;
    }

    const status = (asString(parsed.status) ?? "").toLowerCase();
    if (status) lastStatus = status;

    if (status === "failed" || status === "error" || status === "canceled" || status === "cancelled") {
      const detail = asString(parsed.error) ?? status;
      throw new Error(`Imagine reported the render ${status}: ${detail}`);
    }

    // Take the URL whenever it appears: some deployments report "done", others
    // "completed" or "succeeded", and the presence of the asset is the fact
    // that actually matters.
    const url = asString(parsed.video?.url) ?? asString(parsed.url);
    if (url) return url;
  }

  throw new Error(`the render did not finish in time (last status: ${lastStatus})`);
}

/** Pull the finished mp4 down. */
async function download(url: string, deadline: number): Promise<Uint8Array> {
  const remaining = budget(deadline, DOWNLOAD_TIMEOUT_MS);
  if (remaining <= 0) throw new Error("out of time before the film could be downloaded");

  const res = await fetchWithTimeout(url, { method: "GET" }, remaining);
  if (!res.ok) throw new Error(`could not download the rendered film (${res.status})`);

  const declared = Number(res.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_BYTES) {
    throw new Error("the rendered film is too large to store");
  }

  const buffer = await res.arrayBuffer();
  if (buffer.byteLength === 0) throw new Error("the rendered film came back empty");
  if (buffer.byteLength > MAX_BYTES) throw new Error("the rendered film is too large to store");

  return new Uint8Array(buffer);
}

/**
 * Park the bytes on our own blob store and hand back the public URL.
 *
 * The random suffix is switched off because the path built here is already
 * unique; letting the store rename it would mean the URL returned is the only
 * record of where the film went, which is fine until anything wants to derive
 * it a second time.
 */
async function upload(token: string, path: string, bytes: Uint8Array, deadline: number): Promise<string> {
  const remaining = budget(deadline, UPLOAD_TIMEOUT_MS);
  if (remaining <= 0) throw new Error("out of time before the film could be stored");

  const res = await fetchWithTimeout(
    `${BLOB_BASE}/${path}`,
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "x-api-version": BLOB_API_VERSION,
        "x-add-random-suffix": "0",
        "x-content-type": "video/mp4",
      },
      body: bytes as unknown as BodyInit,
      cache: "no-store",
    },
    remaining,
  );

  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 200);
    throw new Error(`storing the film failed (${res.status}): ${detail}`);
  }

  const body = (await res.json()) as { url?: unknown };
  const url = asString(body.url);
  if (!url) throw new Error("the store accepted the film but returned no URL");
  return url;
}

/**
 * Where this film lives. Date-free on purpose: a timestamped path makes two
 * runs of the same idea sort next to each other by clock rather than by
 * subject, and the uniqueness is already carried by the uuid fragment.
 */
function filmPath(name: string): string {
  const stem = toFilename(name).replace(/\.html$/i, "") || "concept";
  return `film/concepts/${stem}-${crypto.randomUUID().slice(0, 8)}.mp4`;
}

// ---------- entry point ----------

async function renderOnce(
  spec: BuildSpec,
  prompt: string,
  key: string,
  token: string,
  deadline: number,
): Promise<{ url: string; durationSec: number }> {
  const requestId = await submit(key, prompt, deadline);
  const sourceUrl = await awaitRender(key, requestId, deadline);
  const bytes = await download(sourceUrl, deadline);
  const url = await upload(token, filmPath(spec.name), bytes, deadline);
  return { url, durationSec: DURATION_SEC };
}

/**
 * Render the product-concept film for a BuildSpec and return its durable URL.
 *
 * One corrective retry, because Imagine's failures are overwhelmingly transient
 * — a refused submit, a poll that never resolves — and a second pass with the
 * same prompt usually lands. Everything that survives both passes surfaces as a
 * GrokError for the route to report; nothing here returns a half-built result.
 */
export async function generateConceptFilm(
  spec: BuildSpec,
): Promise<{ url: string; durationSec: number }> {
  const deadline = Date.now() + TOTAL_BUDGET_MS;

  // Missing configuration is the one failure a retry cannot fix, so it is not
  // worth spending half the budget discovering twice.
  const key = env("XAI_API_KEY");
  if (!key) throw new GrokError("Concept film generation failed: XAI_API_KEY is not set");
  const token = env("BLOB_READ_WRITE_TOKEN");
  if (!token) {
    throw new GrokError("Concept film generation failed: BLOB_READ_WRITE_TOKEN is not set");
  }

  const prompt = buildPrompt(spec);
  let failure = "unknown";

  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) {
      if (deadline - Date.now() < RETRY_FLOOR_MS) break;
      await sleep(1200);
    }

    try {
      return await renderOnce(spec, prompt, key, token, deadline);
    } catch (err) {
      failure = err instanceof Error ? err.message : String(err);
      console.error("[videogen] concept film attempt failed:", failure);
    }
  }

  throw new GrokError(`Concept film generation failed: ${failure}`);
}
