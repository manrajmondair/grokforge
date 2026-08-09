import { oauth1Header } from "./oauth1";

/**
 * Posting a drafted reply back to X as the bot account.
 *
 * This is the only write path in the product, and the only one that spends the
 * account's reputation rather than a quota, so it is built to be inert until
 * deliberately switched on: with no credentials in the environment every call
 * returns `not_configured` and no request leaves the process. Nothing here
 * decides *whether* to post — that judgement belongs to the route, which
 * demands an explicit confirmation, and above it to a human pressing a button.
 *
 * Never throws. Every failure — missing config, bad input, a hostile status
 * code, a dead socket — comes back as a discriminated result, because the
 * caller is a request handler that must render something either way.
 */

const ENDPOINT = "https://api.x.com/2/tweets";

/** X counts code points, not UTF-16 units. */
const CHAR_LIMIT = 280;

/** A write that hangs costs a whole function invocation; cut it loose. */
const TIMEOUT_MS = 15_000;

export type PostReplyResult =
  | { ok: true; id: string }
  | { ok: false; reason: string; status?: number };

interface Credentials {
  consumerKey: string;
  consumerSecret: string;
  token: string;
  tokenSecret: string;
}

/**
 * Reads the four OAuth 1.0a values, all-or-nothing. Read at call time rather
 * than at module scope so a deploy that gains credentials starts working
 * without a rebuild, and so importing this module never depends on the
 * environment.
 */
function credentials(): Credentials | null {
  const consumerKey = process.env.X_CONSUMER_KEY ?? "";
  const consumerSecret = process.env.X_CONSUMER_SECRET ?? "";
  const token = process.env.X_ACCESS_TOKEN ?? "";
  const tokenSecret = process.env.X_ACCESS_SECRET ?? "";

  if (!consumerKey || !consumerSecret || !token || !tokenSecret) return null;
  return { consumerKey, consumerSecret, token, tokenSecret };
}

/**
 * Whether a real post could be attempted right now. Cheap and side-effect free
 * so a UI can poll it to decide whether to offer the button at all — a button
 * that only fails is worse than no button.
 */
export function postingConfigured(): boolean {
  return credentials() !== null;
}

/** Terse, stable reasons — these are matched on, not shown to end users. */
function reasonForStatus(status: number): string {
  if (status === 401) return "unauthorized";
  // X also uses 403 for duplicate content and for a suspended account.
  if (status === 403) return "forbidden";
  if (status === 429) return "rate_limited";
  return "http_error";
}

/**
 * Publishes `text` as a reply threaded under `inReplyToId`.
 *
 * The reply is threaded via the v2 `reply.in_reply_to_tweet_id` field, which is
 * what makes the post land under the original rather than as a standalone
 * tweet nobody will see in context.
 *
 * `mediaId` attaches already-uploaded media (see `media.ts`). It must name an
 * id X has finished processing — attaching one that is still transcoding is a
 * 400 here, on the half of the operation that cannot be retried for free.
 */
export async function postReply(
  text: string,
  inReplyToId: string,
  mediaId?: string,
): Promise<PostReplyResult> {
  const creds = credentials();
  if (!creds) return { ok: false, reason: "not_configured" };

  const body = text.trim();
  if (!body) return { ok: false, reason: "empty_text" };
  if (Array.from(body).length > CHAR_LIMIT) return { ok: false, reason: "text_too_long" };
  if (!/^\d{5,25}$/.test(inReplyToId.trim())) return { ok: false, reason: "invalid_reply_target" };

  const media = mediaId?.trim();
  if (media !== undefined && media !== "" && !/^\d{5,25}$/.test(media)) {
    return { ok: false, reason: "invalid_media_id" };
  }

  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        // The body is JSON, so its fields are deliberately absent from the
        // signature — see oauth1.ts.
        Authorization: oauth1Header({ method: "POST", url: ENDPOINT, ...creds }),
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        text: body,
        reply: { in_reply_to_tweet_id: inReplyToId.trim() },
        ...(media ? { media: { media_ids: [media] } } : {}),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!res.ok) {
      // Status only. The error payload can echo request content, and this line
      // ends up in a shared log.
      console.error(`[x] post reply rejected: ${res.status}`);
      return { ok: false, reason: reasonForStatus(res.status), status: res.status };
    }

    const json = (await res.json()) as { data?: { id?: string } };
    const id = json.data?.id;
    if (!id) return { ok: false, reason: "malformed_response", status: res.status };

    return { ok: true, id };
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "TimeoutError";
    return { ok: false, reason: timedOut ? "timeout" : "network_error" };
  }
}
