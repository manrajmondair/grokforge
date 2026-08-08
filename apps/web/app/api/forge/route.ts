import type { ForgeEvent, ForgeRunResult } from "@forge/artifact-schema";
import { runForge } from "@forge/orchestrator";
import { draftReply, generatePrototype } from "@forge/builders";
import { FLOCK_REPLAY } from "@/lib/replay-flock";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function errorMessage(err: unknown): string {
  const raw =
    err instanceof Error && err.message
      ? err.message
      : typeof err === "string" && err
        ? err
        : "";
  console.error("[forge] run failed:", raw || err);

  if (/429|rate.?limit/i.test(raw)) return "X rate-limited us — give it a minute and run again.";
  if (/401|403|unauthorized|forbidden/i.test(raw)) return "X declined the request — the API credentials need attention.";
  if (/abort|timeout|timed out/i.test(raw)) return "Grok took too long to answer. Run it again.";
  if (/could not parse|no JSON|unterminated/i.test(raw)) return "Grok returned something unusable. Run it again.";
  if (/fetch X post|parse/i.test(raw) && /post/i.test(raw)) return "Couldn't read that post — check the URL points at a public X post.";
  return "The forge stalled mid-run. Run it again.";
}

function replayResponse(events: ForgeEvent[]): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      try {
        for (const event of events) {
          if (!open) break;
          try {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
          } catch {
            open = false;
            break;
          }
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
          try {
            const prototype = await generatePrototype(spec);
            result.prototype = prototype;
            emit({
              stage: "generate_prototype",
              status: "complete",
              message: `Prototype compiled — ${prototype.filename} (${prototype.html.length.toLocaleString()} bytes).`,
              data: prototype,
            });
          } catch (err) {
            // The analysis still stands; report the miss and keep going.
            console.error("[forge] prototype generation failed:", err);
            emit({
              stage: "generate_prototype",
              status: "complete",
              message: "Prototype generation failed this run — the verdict and spec stand. Run it again for another attempt.",
            });
          }

          emit({
            stage: "draft_reply",
            status: "start",
            message: "Drafting the reply to the original post…",
          });
          try {
            const reply = await draftReply(result.post, spec, result.validation);
            result.reply = reply;
            emit({
              stage: "draft_reply",
              status: "complete",
              message: `Reply drafted — ${reply.text.length} characters.`,
              data: reply,
            });
          } catch (err) {
            console.error("[forge] reply drafting failed:", err);
            emit({
              stage: "draft_reply",
              status: "complete",
              message: "Reply drafting failed this run — copy the verdict instead.",
            });
          }
        }

        emit({
          stage: "done",
          status: "complete",
          message:
            result.validation.verdict === "skip"
              ? "Run complete — idea rejected before build."
              : result.prototype
                ? "Run complete — prototype and reply are ready."
                : "Run complete — analysis ready; prototype generation missed this time.",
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
