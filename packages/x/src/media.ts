import { oauth1Header, percentEncode } from "./oauth1";

/**
 * Uploading a video to X as the bot account, so a reply can carry the demo as
 * native media rather than a link nobody taps.
 *
 * Media upload is still a v1.1 endpoint, and for video it is still the chunked
 * four-step dance: INIT reserves an id, APPEND streams the bytes in numbered
 * segments, FINALIZE closes the upload, and then the id is *not yet usable* —
 * X transcodes asynchronously and only a STATUS poll reporting `succeeded`
 * means the id can be attached to a post. Attaching too early is a 400 on the
 * write, which is the expensive half of the operation, so the wait is not
 * optional and is done here rather than left to the caller.
 *
 * Two different signature rules apply across those four calls, and mixing them
 * up produces a 401 with no diagnostic:
 *
 *  - INIT, FINALIZE and STATUS carry ordinary request parameters, so those
 *    parameters are folded into the signature (RFC 5849 §3.4.1.3.1). INIT and
 *    FINALIZE send them as a form-encoded body — encoded here with the same
 *    `percentEncode` the signer uses, so the bytes on the wire and the bytes in
 *    the base string cannot drift apart. STATUS sends them in the query string,
 *    which `oauth1Header` already folds in.
 *  - APPEND sends `multipart/form-data`, which §3.4.1.3.1 does **not** collect
 *    parameters from. Its signature therefore covers the oauth_* set and
 *    nothing else — the command, the media id, the segment index and the chunk
 *    itself are all invisible to it.
 *
 * Never throws, for the same reason as `post.ts`: the caller is a request
 * handler that has to render something either way. Every failure comes back as
 * a discriminated result carrying the phase it happened in, because "upload
 * failed" is not actionable and "append failed with 413" is.
 */

const ENDPOINT = "https://upload.twitter.com/1.1/media/upload.json";

/** X's documented chunk ceiling is 5MB; 1MB keeps each APPEND cheap to retry. */
const CHUNK_BYTES = 1024 * 1024;

/** X's hard limit for `tweet_video`. Callers impose their own, lower, caps. */
const MAX_BYTES = 512 * 1024 * 1024;

/** X rejects an upload split into more segments than this. */
const MAX_SEGMENTS = 999;

const CALL_TIMEOUT_MS = 20_000;

/** A megabyte on a slow uplink is nothing like a JSON round trip. */
const APPEND_TIMEOUT_MS = 60_000;

/** Total budget for transcoding, after which the id is abandoned unused. */
const MAX_PROCESSING_MS = 120_000;

const MIN_POLL_MS = 1_000;
const MAX_POLL_MS = 10_000;

export type UploadPhase = "init" | "append" | "finalize" | "status";

export type UploadVideoResult =
  | { ok: true; mediaId: string }
  | { ok: false; reason: string; status?: number; phase?: UploadPhase };

interface Credentials {
  consumerKey: string;
  consumerSecret: string;
  token: string;
  tokenSecret: string;
}

/**
 * The same four OAuth 1.0a values the write path uses, read at call time.
 *
 * Deliberately a local copy rather than an import from `post.ts`: upload and
 * post are independent capabilities, and this module must stay loadable — and
 * testable — without dragging in the one function in the codebase that can
 * spend the account's reputation.
 */
function credentials(): Credentials | null {
  const consumerKey = process.env.X_CONSUMER_KEY ?? "";
  const consumerSecret = process.env.X_CONSUMER_SECRET ?? "";
  const token = process.env.X_ACCESS_TOKEN ?? "";
  const tokenSecret = process.env.X_ACCESS_SECRET ?? "";

  if (!consumerKey || !consumerSecret || !token || !tokenSecret) return null;
  return { consumerKey, consumerSecret, token, tokenSecret };
}

/** Terse, stable reasons — matched on by callers, never shown to end users. */
function reasonForStatus(status: number): string {
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 413) return "media_too_large";
  if (status === 429) return "rate_limited";
  return "http_error";
}

function networkReason(err: unknown): string {
  const timedOut = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
  return timedOut ? "timeout" : "network_error";
}

/**
 * Form encoding that matches the signature byte for byte.
 *
 * `URLSearchParams` would also work — a `+` decodes back to the space that was
 * signed as `%20` — but only by relying on the far end normalizing before it
 * verifies. Encoding both sides with the same function removes the question.
 */
function encodeForm(params: Record<string, string>): string {
  return Object.entries(params)
    .map(([key, value]) => `${percentEncode(key)}=${percentEncode(value)}`)
    .join("&");
}

/** INIT and FINALIZE: form-encoded body, body parameters folded into the signature. */
function postForm(params: Record<string, string>, creds: Credentials): Promise<Response> {
  return fetch(ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: oauth1Header({ method: "POST", url: ENDPOINT, params, ...creds }),
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: encodeForm(params),
    signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
  });
}

interface ProcessingInfo {
  state?: string;
  check_after_secs?: number;
  progress_percent?: number;
  error?: { code?: number; name?: string; message?: string };
}

interface UploadResponse {
  media_id_string?: string;
  processing_info?: ProcessingInfo;
}

async function readJson(res: Response): Promise<UploadResponse | null> {
  try {
    return (await res.json()) as UploadResponse;
  } catch {
    return null;
  }
}

const MEDIA_ID_PATTERN = /^\d{5,25}$/;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Clamped so a hostile or absent `check_after_secs` cannot stall or spin us. */
function pollDelayMs(info: ProcessingInfo | undefined): number {
  const secs = typeof info?.check_after_secs === "number" ? info.check_after_secs : 1;
  return Math.min(Math.max(secs * 1000, MIN_POLL_MS), MAX_POLL_MS);
}

/**
 * Uploads `bytes` and returns a media id that is ready to attach to a post.
 *
 * The returned id is only handed back once X reports the transcode succeeded,
 * so a caller can attach it immediately. `mediaType` is the container's MIME
 * type; the category is always `tweet_video`, which is what makes X transcode
 * it for the timeline rather than storing it as a raw file.
 */
export async function uploadVideo(
  bytes: Uint8Array,
  mediaType = "video/mp4",
): Promise<UploadVideoResult> {
  const creds = credentials();
  if (!creds) return { ok: false, reason: "not_configured" };

  const total = bytes.byteLength;
  if (total === 0) return { ok: false, reason: "empty_media" };
  if (total > MAX_BYTES) return { ok: false, reason: "media_too_large" };
  if (!/^video\/[a-z0-9.+-]+$/i.test(mediaType)) {
    return { ok: false, reason: "unsupported_media_type" };
  }
  if (Math.ceil(total / CHUNK_BYTES) > MAX_SEGMENTS) {
    return { ok: false, reason: "media_too_large" };
  }

  // ---- INIT ----------------------------------------------------------------
  let mediaId: string;
  try {
    const res = await postForm(
      {
        command: "INIT",
        total_bytes: String(total),
        media_type: mediaType,
        media_category: "tweet_video",
      },
      creds,
    );

    if (!res.ok) {
      // Status only: the error payload echoes request content into shared logs.
      console.error(`[x] media INIT rejected: ${res.status}`);
      return { ok: false, reason: reasonForStatus(res.status), status: res.status, phase: "init" };
    }

    const json = await readJson(res);
    const id = json?.media_id_string ?? "";
    // `media_id` is a 64-bit integer that JSON cannot hold exactly, so only the
    // string form is ever trusted.
    if (!MEDIA_ID_PATTERN.test(id)) {
      return { ok: false, reason: "malformed_response", status: res.status, phase: "init" };
    }
    mediaId = id;
  } catch (err) {
    return { ok: false, reason: networkReason(err), phase: "init" };
  }

  // ---- APPEND --------------------------------------------------------------
  for (let offset = 0, segment = 0; offset < total; offset += CHUNK_BYTES, segment += 1) {
    // Copied, not subarray'd: a view over a possibly-shared buffer is not a
    // valid BlobPart, and the copy is bounded by CHUNK_BYTES.
    const chunk = new Uint8Array(
      bytes.subarray(offset, Math.min(offset + CHUNK_BYTES, total)),
    );

    const form = new FormData();
    form.set("command", "APPEND");
    form.set("media_id", mediaId);
    form.set("segment_index", String(segment));
    form.set("media", new Blob([chunk], { type: "application/octet-stream" }), "chunk");

    try {
      // No Content-Type header: fetch has to write the multipart boundary, and
      // the signature covers the oauth_* set only — nothing in this body.
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: oauth1Header({ method: "POST", url: ENDPOINT, ...creds }),
          Accept: "application/json",
        },
        body: form,
        signal: AbortSignal.timeout(APPEND_TIMEOUT_MS),
      });

      // APPEND answers 204 with no body when it is happy.
      if (!res.ok) {
        console.error(`[x] media APPEND ${segment} rejected: ${res.status}`);
        return {
          ok: false,
          reason: reasonForStatus(res.status),
          status: res.status,
          phase: "append",
        };
      }
    } catch (err) {
      return { ok: false, reason: networkReason(err), phase: "append" };
    }
  }

  // ---- FINALIZE ------------------------------------------------------------
  let processing: ProcessingInfo | undefined;
  try {
    const res = await postForm({ command: "FINALIZE", media_id: mediaId }, creds);

    if (!res.ok) {
      console.error(`[x] media FINALIZE rejected: ${res.status}`);
      return {
        ok: false,
        reason: reasonForStatus(res.status),
        status: res.status,
        phase: "finalize",
      };
    }

    const json = await readJson(res);
    processing = json?.processing_info;
  } catch (err) {
    return { ok: false, reason: networkReason(err), phase: "finalize" };
  }

  // ---- STATUS --------------------------------------------------------------
  // A FINALIZE that comes back without `processing_info` is already done; that
  // is the normal shape for small clips and must not be treated as pending.
  const deadline = Date.now() + MAX_PROCESSING_MS;

  while (processing && processing.state !== "succeeded") {
    if (processing.state === "failed") {
      console.error(`[x] media processing failed: ${processing.error?.name ?? "unknown"}`);
      return { ok: false, reason: "processing_failed", phase: "status" };
    }

    const delay = pollDelayMs(processing);
    if (Date.now() + delay > deadline) {
      return { ok: false, reason: "processing_timeout", phase: "status" };
    }
    await sleep(delay);

    try {
      const url = `${ENDPOINT}?command=STATUS&media_id=${encodeURIComponent(mediaId)}`;
      const res = await fetch(url, {
        headers: {
          // Query parameters are ordinary request parameters, and
          // `oauth1Header` folds them in from the URL.
          Authorization: oauth1Header({ method: "GET", url, ...creds }),
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
      });

      if (!res.ok) {
        console.error(`[x] media STATUS rejected: ${res.status}`);
        return {
          ok: false,
          reason: reasonForStatus(res.status),
          status: res.status,
          phase: "status",
        };
      }

      const json = await readJson(res);
      // A STATUS with no processing_info means processing is over and clean.
      processing = json?.processing_info;
    } catch (err) {
      return { ok: false, reason: networkReason(err), phase: "status" };
    }
  }

  return { ok: true, mediaId };
}
