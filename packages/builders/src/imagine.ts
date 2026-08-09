// Grok Imagine hero shot. Plain fetch against the images endpoint at api.x.ai,
// same shape as the chat client in ./grok.
//
// The hosted URL the API hands back is short-lived, so the bytes are pulled
// down immediately and inlined as a data: URI — the artifact has to keep
// rendering long after the signed link expires.
//
// This is a garnish, never a dependency: every failure path returns null and
// the whole call is bounded so it can never hold the pipeline open.

import type { BuildSpec, HeroImage } from "@forge/artifact-schema";

declare const process: { env: Record<string, string | undefined> };

const ENDPOINT = "https://api.x.ai/v1/images/generations";
const MODEL = "grok-imagine-image";

/** Hard wall-clock ceiling for generate + download + encode. */
const TOTAL_BUDGET_MS = 85_000;
const GENERATE_TIMEOUT_MS = 60_000;
const DOWNLOAD_TIMEOUT_MS = 20_000;
/** A retry is only worth starting if there is real time left for it. */
const RETRY_FLOOR_MS = 25_000;
/** Anything larger is not a hero shot; refuse rather than bloat the payload. */
const MAX_BYTES = 8 * 1024 * 1024;

const FALLBACK_MIME = "image/jpeg";

interface ImageChoice {
  url?: string | null;
  b64_json?: string | null;
  mime_type?: string | null;
}

interface ImageResponse {
  data?: Array<ImageChoice | null> | null;
}

interface GeneratedImage {
  url: string | null;
  b64Json: string | null;
  mime: string;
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
 * One focal subject, deep negative space, no typography. Grok Imagine will
 * happily render fake UI and garbled lettering unless both are ruled out
 * explicitly, and any text in the frame instantly reads as generated.
 */
function buildPrompt(spec: BuildSpec): string {
  const name = condense(spec.name, 60) || "an unnamed product";
  const tagline = condense(spec.tagline, 140);
  const style = condense(spec.styleDirection, 220);

  const parts = [
    `Premium dark product hero image for a product called ${name}.`,
    tagline ? `What it is: ${tagline}.` : "",
    style ? `Art direction to follow: ${style}.` : "",
    "Composition: a single focal subject — one abstract emblem, sculptural object, or minimal product scene — centered in deep negative space.",
    "Near-black background, moody cinematic lighting, one confident accent color glowing off the subject, soft volumetric falloff, shallow depth of field, fine film grain, subtle reflections.",
    "Brand-grade and editorial: restrained, expensive, high contrast, photoreal or precise 3D render. Wide cinematic framing.",
    "Absolutely no text, no words, no letters, no numbers, no captions, no logos, no typography, no watermarks. No user interface, no screenshots, no dashboards, no charts, no people, no collage, no grid of thumbnails, no borders or frames.",
  ];

  return parts.filter(Boolean).join(" ");
}

// ---------- transport ----------

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransient(status: number): boolean {
  return status === 429 || status >= 500;
}

function normalizeMime(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const mime = value.split(";")[0]?.trim().toLowerCase() ?? "";
  return /^image\/[a-z0-9.+-]+$/.test(mime) ? mime : null;
}

/** Magic-byte sniff — the most reliable source of truth for the data: URI. */
function sniffMime(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "image/png";
  }
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return "image/gif";
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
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

/** Ask for the image. One corrective retry, only on transient failures. */
async function requestImage(
  key: string,
  prompt: string,
  deadline: number,
): Promise<GeneratedImage | null> {
  const payload = JSON.stringify({
    model: MODEL,
    prompt,
    n: 1,
    response_format: "url",
  });

  for (let attempt = 0; attempt < 2; attempt++) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return null;
    if (attempt > 0) {
      if (remaining < RETRY_FLOOR_MS) return null;
      await sleep(800);
    }

    const budget = Math.min(GENERATE_TIMEOUT_MS, deadline - Date.now() - DOWNLOAD_TIMEOUT_MS);
    if (budget <= 0) return null;

    try {
      const res = await fetchWithTimeout(
        ENDPOINT,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${key}`,
          },
          body: payload,
        },
        budget,
      );

      if (!res.ok) {
        if (isTransient(res.status)) continue;
        return null;
      }

      const parsed = (await res.json()) as ImageResponse;
      const choice = parsed.data?.[0];
      if (!choice) return null;

      const url = typeof choice.url === "string" && choice.url.trim() ? choice.url.trim() : null;
      const b64Json =
        typeof choice.b64_json === "string" && choice.b64_json.trim() ? choice.b64_json : null;
      if (!url && !b64Json) return null;

      return { url, b64Json, mime: normalizeMime(choice.mime_type) ?? FALLBACK_MIME };
    } catch {
      // Timeout or network fault — one more pass if the budget allows.
      continue;
    }
  }

  return null;
}

async function download(
  url: string,
  deadline: number,
): Promise<{ bytes: Uint8Array; mime: string | null } | null> {
  const budget = Math.min(DOWNLOAD_TIMEOUT_MS, deadline - Date.now());
  if (budget <= 0) return null;

  const res = await fetchWithTimeout(url, { method: "GET" }, budget);
  if (!res.ok) return null;

  const buffer = await res.arrayBuffer();
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_BYTES) return null;

  return { bytes: new Uint8Array(buffer), mime: normalizeMime(res.headers.get("content-type")) };
}

// ---------- encoding ----------

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/**
 * Base64 straight off the byte array. Node's Buffer isn't in this package's
 * lib set and btoa needs a binary string built first, so encode by hand and
 * flush in chunks to keep string concatenation cheap on multi-megabyte images.
 */
function base64FromBytes(bytes: Uint8Array): string {
  const pieces: string[] = [];
  let chunk = "";

  const len = bytes.length;
  const remainder = len % 3;
  const end = len - remainder;

  for (let i = 0; i < end; i += 3) {
    const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8) | bytes[i + 2]!;
    chunk +=
      ALPHABET[(n >>> 18) & 63]! +
      ALPHABET[(n >>> 12) & 63]! +
      ALPHABET[(n >>> 6) & 63]! +
      ALPHABET[n & 63]!;

    if (chunk.length >= 16384) {
      pieces.push(chunk);
      chunk = "";
    }
  }

  if (remainder === 1) {
    const n = bytes[end]!;
    chunk += ALPHABET[(n >>> 2) & 63]! + ALPHABET[(n << 4) & 63]! + "==";
  } else if (remainder === 2) {
    const n = (bytes[end]! << 8) | bytes[end + 1]!;
    chunk += ALPHABET[(n >>> 10) & 63]! + ALPHABET[(n >>> 4) & 63]! + ALPHABET[(n << 2) & 63]! + "=";
  }

  if (chunk) pieces.push(chunk);
  return pieces.join("");
}

// ---------- entry point ----------

/**
 * Product hero shot for a BuildSpec, inlined as a data: URI.
 * Returns null on any failure — a missing key, a refusal, a timeout, an
 * unusable payload. The caller should treat the hero image as optional.
 */
export async function generateHeroImage(spec: BuildSpec): Promise<HeroImage | null> {
  const deadline = Date.now() + TOTAL_BUDGET_MS;

  try {
    const key = process.env.XAI_API_KEY;
    if (!key) return null;

    const image = await requestImage(key, buildPrompt(spec), deadline);
    if (!image) return null;

    // Some deployments answer with inline base64 even when a URL was asked for.
    if (image.b64Json) {
      const cleaned = image.b64Json.replace(/\s+/g, "");
      if (cleaned.length < 512) return null;
      return { dataUri: `data:${image.mime};base64,${cleaned}` };
    }

    if (!image.url) return null;

    const downloaded = await download(image.url, deadline);
    if (!downloaded || downloaded.bytes.length < 512) return null;

    const mime = sniffMime(downloaded.bytes) ?? downloaded.mime ?? image.mime;
    return { dataUri: `data:${mime};base64,${base64FromBytes(downloaded.bytes)}` };
  } catch {
    return null;
  }
}
