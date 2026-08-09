// Fetching a reply's demo clip before it is handed to X.
//
// The reply route downloads whatever URL it is given and uploads those bytes
// under the bot's own credentials. That makes an unrestricted URL a
// server-side request forgery primitive aimed at anything the function can
// reach — including link-local metadata endpoints — and it makes the account
// the vehicle for whatever comes back. So the source is restricted to one host,
// the size is capped, and redirects are refused.
//
// Server-only: it exists to be called from a route handler. Nothing here reads
// a secret, but nothing here should run in a browser either.

/**
 * The single host a clip may come from: our own blob store.
 *
 * An exact match on the hostname, deliberately not a pattern. A suffix test
 * would accept `evil-ioliezcgafv1jtqw.public.blob.vercel-storage.com`, and a
 * `startsWith`/`includes` test on the whole URL would accept any host with the
 * allowed one somewhere in its path or query.
 */
export const MEDIA_HOST = "ioliezcgafv1jtqw.public.blob.vercel-storage.com";

/** Well under X's own ceiling: these are short demo clips, not films. */
export const MAX_MEDIA_BYTES = 40 * 1024 * 1024;

const FETCH_TIMEOUT_MS = 30_000;

/**
 * Accepts only an `https` URL on {@link MEDIA_HOST}, with no port and no
 * embedded credentials. Returns the parsed URL, or null for everything else.
 */
export function parseMediaUrl(value: string): URL | null {
  let parsed: URL;
  try {
    parsed = new URL(value.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (parsed.hostname.toLowerCase() !== MEDIA_HOST) return null;
  if (parsed.port !== "" || parsed.username !== "" || parsed.password !== "") return null;
  return parsed;
}

/**
 * Reads a response body, giving up the moment it exceeds `cap`.
 *
 * `arrayBuffer()` would be shorter, and would also let an absent or lying
 * `Content-Length` allocate the whole function's memory before any size check
 * could run. Reading incrementally is what makes the cap the thing actually
 * enforced rather than the thing merely declared.
 */
export async function readCapped(
  res: Response,
  cap: number,
): Promise<Uint8Array | "too_large" | null> {
  if (!res.body) return null;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    size += value.byteLength;
    if (size > cap) {
      await reader.cancel().catch(() => {});
      return "too_large";
    }
    chunks.push(value);
  }

  const out = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.byteLength;
  }
  return out;
}

export type MediaDownload =
  | { ok: true; bytes: Uint8Array; mediaType: string }
  | { ok: false; error: string; status: number };

/**
 * Fetches the clip server-side.
 *
 * Redirects are refused rather than followed: the host allowlist is only
 * meaningful if the host that ultimately answers is the host that was checked.
 * Every failure is flattened to a caller-renderable shape — this runs inside a
 * request handler that has to answer either way.
 */
export async function downloadMedia(url: URL): Promise<MediaDownload> {
  let res: Response;
  try {
    res = await fetch(url, {
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch {
    return { ok: false, error: "Could not fetch the attached video.", status: 502 };
  }

  if (!res.ok) {
    await res.body?.cancel().catch(() => {});
    return { ok: false, error: "Could not fetch the attached video.", status: 502 };
  }

  // A truthful Content-Length lets us refuse before reading a single chunk; a
  // missing or dishonest one is caught by readCapped below.
  const declared = Number(res.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_MEDIA_BYTES) {
    await res.body?.cancel().catch(() => {});
    return { ok: false, error: "The attached video is too large.", status: 413 };
  }

  const body = await readCapped(res, MAX_MEDIA_BYTES).catch(() => null);
  if (body === "too_large") {
    return { ok: false, error: "The attached video is too large.", status: 413 };
  }
  if (!body || body.byteLength === 0) {
    return { ok: false, error: "Could not fetch the attached video.", status: 502 };
  }

  const declaredType = (res.headers.get("content-type") ?? "").split(";")[0]?.trim() ?? "";
  // Blob storage sometimes answers `application/octet-stream` for an mp4. Our
  // own uploads are the only things on that host, so fall back rather than fail.
  const mediaType = /^video\//i.test(declaredType) ? declaredType.toLowerCase() : "video/mp4";

  return { ok: true, bytes: body, mediaType };
}
