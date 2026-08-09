import { postReply, postingConfigured } from "@forge/x";
import { clientId, takeToken } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The publish endpoint: the one place in the product that writes to X.
 *
 * Two independent guards stand in front of it, and both are load-bearing.
 * `confirm` must be exactly `true` in the body, so no amount of replaying a
 * forge request or following a link can publish — the flag has to be added on
 * purpose. Above that, the UI puts a human on the button. Nothing in this app
 * ever calls this route automatically, and it must stay that way: a bot that
 * posts on its own is a bot that gets the account suspended.
 *
 * When credentials are absent every path degrades quietly to "not configured"
 * rather than erroring, so the feature can ship dark and light up the moment
 * the environment gains the four OAuth values.
 */

/** X posts are code points, not UTF-16 units. */
const CHAR_LIMIT = 280;

// Five published replies per address per ten minutes. This gates *posting*,
// not requesting: a malformed body or a missing confirmation is rejected
// before a token is spent, so fixing a typo never costs someone their budget.
const PER_IP = { limit: 5, windowMs: 10 * 60_000 };

/**
 * Upstream outcomes mapped to something a caller can act on.
 *
 * Every entry is a failure *at or beyond X*, so none of them may come back as a
 * 4xx: telling the caller their request was malformed when X returned a 500
 * sends them to debug their own payload, which is correct nowhere. The route
 * has already validated shape, length and target by this point, so the only
 * remaining fault lines are upstream. `http_error` covers the statuses not
 * named individually — 5xx included — and must not fall through to a 400.
 */
const STATUS_FOR_REASON: Record<string, number> = {
  rate_limited: 429,
  unauthorized: 502,
  forbidden: 502,
  timeout: 504,
  network_error: 502,
  http_error: 502,
  malformed_response: 502,
};

function noStore(body: unknown, status = 200, headers: HeadersInit = {}): Response {
  return Response.json(body as Record<string, unknown>, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
}

/**
 * Cheap configuration probe so the client can show or hide the publish button
 * without attempting a post. Reports only presence, never a value.
 */
export async function GET(): Promise<Response> {
  return noStore({ configured: postingConfigured() });
}

export async function POST(request: Request): Promise<Response> {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return noStore({ error: "expected a JSON body" }, 400);
  }

  if (typeof payload !== "object" || payload === null) {
    return noStore({ error: "expected a JSON object" }, 400);
  }

  const { text, inReplyToId, confirm } = payload as Record<string, unknown>;

  if (typeof text !== "string" || !text.trim()) {
    return noStore({ error: "text is required" }, 400);
  }
  if (Array.from(text.trim()).length > CHAR_LIMIT) {
    return noStore({ error: `text exceeds ${CHAR_LIMIT} characters` }, 400);
  }
  if (typeof inReplyToId !== "string" || !/^\d{5,25}$/.test(inReplyToId.trim())) {
    return noStore({ error: "inReplyToId must be an X post id" }, 400);
  }

  // Strictly `true`. A truthy string or a 1 is the shape an accident takes.
  if (confirm !== true) {
    return noStore({ error: "confirmation required" }, 403);
  }

  if (!postingConfigured()) {
    return noStore({ configured: false }, 503);
  }

  const gate = takeToken("reply:post", clientId(request), PER_IP);
  if (!gate.ok) {
    return noStore(
      { error: "Too many replies published. Try again shortly.", retryAfterSec: gate.retryAfterSec },
      429,
      { "Retry-After": String(gate.retryAfterSec) },
    );
  }

  const result = await postReply(text.trim(), inReplyToId.trim());

  if (!result.ok) {
    // Racing a credential removal between the check above and the call.
    if (result.reason === "not_configured") return noStore({ configured: false }, 503);

    const status = STATUS_FOR_REASON[result.reason] ?? 400;
    return noStore(
      { error: "X rejected the reply.", reason: result.reason },
      status,
      result.reason === "rate_limited" ? { "Retry-After": "60" } : {},
    );
  }

  return noStore({ id: result.id, url: `https://x.com/i/status/${result.id}` });
}
