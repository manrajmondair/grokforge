import type { ForgeEvent, ForgeRunResult } from "@forge/artifact-schema";
import { runForge } from "@forge/orchestrator";
import { draftReply, generatePrototype } from "@forge/builders";
import { FLOCK_REPLAY } from "@/lib/replay-flock";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function errorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "string" && err) return err;
  return "The forge stalled on an unknown fault.";
}

function replayResponse(events: ForgeEvent[]): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for (const event of events) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
          // Pace the replay so the console reads like a live run.
          const beat =
            event.status === "start" ? 900 : event.stage === "done" ? 0 : 450;
          if (beat) await new Promise((r) => setTimeout(r, beat));
        }
      } finally {
        try {
          controller.close();
        } catch {
          // Client already disconnected.
        }
      }
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-store, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

export async function POST(request: Request): Promise<Response> {
  let url = "";
  let replay = false;
  try {
    const body: unknown = await request.json();
    if (body && typeof body === "object" && "url" in body) {
      const raw = (body as { url: unknown }).url;
      if (typeof raw === "string") url = raw.trim();
    }
    if (body && typeof body === "object" && "replay" in body) {
      replay = (body as { replay: unknown }).replay === true;
    }
  } catch {
    url = "";
  }

  if (replay) return replayResponse(FLOCK_REPLAY);

  if (!url) {
    return Response.json({ error: "Missing `url` in request body." }, { status: 400 });
  }

  const target = url;
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;

      const emit = (event: ForgeEvent): void => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          open = false;
        }
      };

      try {
        const result: ForgeRunResult = await runForge(target, emit);

        if (result.validation.verdict !== "skip" && result.spec) {
          const spec = result.spec;

          emit({
            stage: "generate_prototype",
            status: "start",
            message: `Forging a working prototype of ${spec.name}…`,
          });
          const prototype = await generatePrototype(spec);
          result.prototype = prototype;
          emit({
            stage: "generate_prototype",
            status: "complete",
            message: `Prototype compiled — ${prototype.filename} (${prototype.html.length.toLocaleString()} bytes).`,
            data: prototype,
          });

          emit({
            stage: "draft_reply",
            status: "start",
            message: "Drafting the reply to the original post…",
          });
          const reply = await draftReply(result.post, spec, result.validation);
          result.reply = reply;
          emit({
            stage: "draft_reply",
            status: "complete",
            message: `Reply drafted — ${reply.text.length} characters.`,
            data: reply,
          });
        }

        emit({
          stage: "done",
          status: "complete",
          message:
            result.validation.verdict === "skip"
              ? "Run complete — idea rejected before build."
              : "Run complete — prototype and reply are ready.",
          data: result,
        });
      } catch (err) {
        emit({
          stage: "error",
          status: "complete",
          message: errorMessage(err),
        });
      } finally {
        open = false;
        try {
          controller.close();
        } catch {
          // Stream already torn down by the client disconnecting.
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-store, no-transform",
      Connection: "keep-alive",
      // Disables proxy-level response buffering so events arrive as they happen.
      "X-Accel-Buffering": "no",
    },
  });
}
