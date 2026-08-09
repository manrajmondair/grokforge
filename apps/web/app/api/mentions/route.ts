import { searchMentions } from "@forge/x";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The handle the forge answers to. */
const HANDLE = "grokforge";

// Thin proxy over recent search so the bearer token never reaches the client.
// searchMentions never throws, so this route always answers 200 with a batch —
// the poller keeps its cursor and retries on the next tick.
export async function GET(request: Request): Promise<Response> {
  const raw = new URL(request.url).searchParams.get("sinceId")?.trim() ?? "";
  const sinceId = /^\d{5,25}$/.test(raw) ? raw : undefined;

  const { mentions, newestId } = await searchMentions(HANDLE, sinceId);

  return Response.json(
    { mentions, newestId },
    { headers: { "Cache-Control": "no-store" } },
  );
}
