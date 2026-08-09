import { searchMentions } from "@forge/x";
import { clientId, takeToken } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The handles the forge answers to (comma-separated, env-overridable). */
const HANDLE = process.env.FORGE_HANDLES ?? "forgegrok,grokforge";

// The watcher polls every 12s (5/min). 120/min leaves room for a room full of
// open tabs behind one egress address while still capping what that address can
// spend of X's recent search quota.
const PER_IP = { limit: 120, windowMs: 60_000 };

// Thin proxy over recent search so the bearer token never reaches the client.
// searchMentions never throws, so this route always answers 200 with a batch —
// the poller keeps its cursor and retries on the next tick.
export async function GET(request: Request): Promise<Response> {
  const gate = takeToken("mentions", clientId(request), PER_IP);
  if (!gate.ok) {
    // The poller treats any non-2xx as a dropped tick and retries with the same
    // cursor, so a throttled answer costs nothing but the beat.
    return Response.json(
      {
        error: "Polling too fast. Slow down and try again shortly.",
        retryAfterSec: gate.retryAfterSec,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(gate.retryAfterSec),
          "Cache-Control": "no-store",
        },
      },
    );
  }

  const raw = new URL(request.url).searchParams.get("sinceId")?.trim() ?? "";
  const sinceId = /^\d{5,25}$/.test(raw) ? raw : undefined;

  const { mentions, newestId } = await searchMentions(HANDLE, sinceId);

  return Response.json(
    { mentions, newestId },
    { headers: { "Cache-Control": "no-store" } },
  );
}
