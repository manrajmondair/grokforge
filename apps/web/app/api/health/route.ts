import { slotsInUse } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Liveness plus a configuration read-out for whoever is on the other end of a
// deploy. It reports only whether each secret is *present* — never a value, a
// length, or a prefix, since this route is unauthenticated by design. Nothing
// here touches the network, so it stays cheap enough to poll.

export async function GET(): Promise<Response> {
  const uptimeSec = Math.round(process.uptime());

  return Response.json(
    {
      ok: true,
      env: {
        xai: Boolean(process.env.XAI_API_KEY),
        xBearer: Boolean(process.env.X_BEARER_TOKEN),
        blob: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
      },
      uptimeHints: {
        node: process.version,
        // Instance age, not service age: Fluid reuses instances, so a large
        // number means this one is warm and its in-memory counters are live,
        // while a near-zero number means the answer came from a cold start.
        uptimeSec,
        warm: uptimeSec > 5,
        buildsInFlight: slotsInUse("forge:build"),
      },
      ts: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
