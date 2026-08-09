import { clientId, takeToken } from "@/lib/rate-limit";
import { isRunResultShape, saveRun } from "@/lib/runstore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Prototype documents are the bulk of a run and are already capped upstream;
 * a hero data: URI adds the rest. Anything past this is not a forge run.
 */
const MAX_BYTES = 6 * 1024 * 1024;

/**
 * A save is cheap next to the run that produced it, so the gate is only here to
 * stop a loop from filling the blob store. Same per-instance caveats as every
 * other route's limiter — a cost guard, not a quota.
 */
const PER_IP = { limit: 100, windowMs: 10 * 60_000 };

function json(
  body: { id: string | null; error?: string; retryAfterSec?: number },
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
}

/**
 * Persist a finished run and hand back its share id. `{id: null}` is a normal,
 * non-fatal answer — storage may be unconfigured — and the client treats it as
 * "no share link this time".
 */
export async function POST(request: Request): Promise<Response> {
  const gate = takeToken("runs:save", clientId(request), PER_IP);
  if (!gate.ok) {
    return json(
      {
        id: null,
        error: "Too many saved runs. Try again in a few minutes.",
        retryAfterSec: gate.retryAfterSec,
      },
      429,
      { "Retry-After": String(gate.retryAfterSec) },
    );
  }

  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_BYTES) {
    return json({ id: null, error: "Run too large to share." }, 413);
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return json({ id: null, error: "Unreadable request body." }, 400);
  }

  // content-length can lie or be absent under chunked encoding; measure it.
  if (Buffer.byteLength(raw, "utf8") > MAX_BYTES) {
    return json({ id: null, error: "Run too large to share." }, 413);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return json({ id: null, error: "Malformed JSON body." }, 400);
  }

  if (!isRunResultShape(parsed)) {
    return json({ id: null, error: "Body is not a forge run." }, 400);
  }

  return json({ id: await saveRun(parsed) });
}
