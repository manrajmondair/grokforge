import type { ForgeEvent, ForgeRunResult, HeroImage } from "@forge/artifact-schema";
import { forkSpec, runForge } from "@forge/orchestrator";
import {
  draftReply,
  generateConceptFilm,
  generateDossier,
  generateHeroImage,
  generatePrototype,
} from "@forge/builders";
import { FLOCK_REPLAY } from "@/lib/replay-flock";
import { acquireSlot, clientId, takeToken } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

// The pipeline is split across two requests so each fits the platform's
// function-duration ceiling: phase 1 analyzes (fetch -> spec), phase 2 builds
// (prototype + hero + reply). The client chains them; the console renders one
// continuous run. Phase 1 hands off with {stage:"done", status:"progress"} —
// only {stage:"done", status:"complete"} ends a run.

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

// Each phase runs on its own budget: an analyze start costs X search plus
// several Grok calls, a build costs a long generation. Replays cost nothing
// upstream, so they are exempt from both gates.
// Raised for live demo headroom: several people driving the same surface off
// one egress address must not gate each other.
const ANALYZE_PER_IP = { limit: 100, windowMs: 10 * 60_000 };
const BUILD_CONCURRENCY = 8;
const BUILD_BUCKET = "forge:build";
/** How long to tell a caller to wait when every build slot is busy. */
const BUILD_RETRY_SEC = 30;
/** A fork instruction is a reply, so it lives inside a post's length. */
const INSTRUCTION_MIN = 3;
const INSTRUCTION_MAX = 280;

function limited(message: string, retryAfterSec: number): Response {
  return Response.json(
    { error: message, retryAfterSec },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSec),
        "Cache-Control": "no-store",
      },
    },
  );
}

interface StageClock {
  /** wraps an emit so stage durations are recorded as events flow through */
  wrap: (emit: (event: ForgeEvent) => void) => (event: ForgeEvent) => void;
  /** the run payload plus the timings collected so far */
  attach: (result: ForgeRunResult) => ForgeRunResult & {
    timings: Record<string, number>;
    totalMs: number;
  };
}

/**
 * Measures each stage from its `start` to its `complete`. Stages that report a
 * `complete` without a `start` (the skipped spec) are measured from the previous
 * stage boundary instead, so the numbers still add up to something honest. The
 * two phases each get their own clock — they are separate requests.
 */
function stageClock(): StageClock {
  const timings: Record<string, number> = {};
  const openedAt = new Map<string, number>();
  const runStart = Date.now();
  let boundary = runStart;

  return {
    wrap: (emit) => (event) => {
      const now = Date.now();
      if (event.stage !== "done" && event.stage !== "error") {
        if (event.status === "start") {
          openedAt.set(event.stage, now);
        } else if (event.status === "complete") {
          const from = openedAt.get(event.stage) ?? boundary;
          openedAt.delete(event.stage);
          timings[event.stage] = (timings[event.stage] ?? 0) + (now - from);
          boundary = now;
        }
      }
      emit(event);
    },
    attach: (result) => ({
      ...result,
      timings: { ...timings },
      totalMs: Date.now() - runStart,
    }),
  };
}

function sseHeaders(): HeadersInit {
  return {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-store, no-transform",
    Connection: "keep-alive",
    // Disables proxy-level response buffering so events arrive as they happen.
    "X-Accel-Buffering": "no",
  };
}

function sseStream(
  body: (emit: (event: ForgeEvent) => void) => Promise<void>,
): Response {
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
        await body(emit);
      } catch (err) {
        emit({ stage: "error", status: "complete", message: errorMessage(err) });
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
  return new Response(stream, { headers: sseHeaders() });
}

function replayResponse(events: ForgeEvent[]): Response {
  return sseStream(async (emit) => {
    for (const event of events) {
      emit(event);
      // Pace the replay so the console reads like a live run.
      const beat =
        event.status === "start" ? 900 : event.stage === "done" ? 0 : 450;
      if (beat) await new Promise((r) => setTimeout(r, beat));
    }
  });
}

/** Phase 1: analysis. Ends with a complete done (skip) or a progress done (handoff). */
function analyzeResponse(target: string, instruction: string | null): Response {
  return sseStream(async (rawEmit) => {
    const clock = stageClock();
    const emit = clock.wrap(rawEmit);
    const result: ForgeRunResult = await runForge(target, emit, { instruction });

    if (result.validation.verdict === "skip" || !result.spec) {
      emit({
        stage: "done",
        status: "complete",
        message: "Run complete — idea rejected before build.",
        data: clock.attach(result),
      });
      return;
    }

    emit({
      stage: "done",
      status: "progress",
      // The handoff payload stays a valid ForgeRunResult — phase 2 reads the
      // same fields and ignores the timings riding along with it.
      message: "Analysis complete — handing off to the build bay…",
      data: clock.attach(result),
    });
  });
}

function isRunResult(value: unknown): value is ForgeRunResult {
  if (!value || typeof value !== "object") return false;
  const bag = value as Record<string, unknown>;
  return (
    !!bag["post"] &&
    !!bag["extraction"] &&
    !!bag["validation"] &&
    !!bag["spec"]
  );
}

type Capability = NonNullable<ForgeRunResult["extraction"]["capability"]>;

/**
 * Which capability builds this run.
 *
 * The interpret pass decides, because it is the only stage that has read the
 * tagger's actual words — "make a video of this" is an instruction, not
 * something to infer from the idea's shape. Two things still reach here without
 * a decision on them: runs persisted before the field existed, and any pass that
 * declined to choose. For those, a hardware idea keeps routing to the dossier —
 * that was the original signal and it stays true — and everything else falls to
 * the prototype, which is the capability that answers the widest range of asks.
 */
function capabilityFor(result: ForgeRunResult): Capability {
  const declared = result.extraction.capability;
  if (
    declared === "imagine-video" ||
    declared === "hardware-dossier" ||
    declared === "software-prototype"
  ) {
    return declared;
  }
  return result.extraction.category === "hardware"
    ? "hardware-dossier"
    : "software-prototype";
}

/** Phase 2: the build bay. Prototype + hero concurrently, then the reply. */
function buildResponse(result: ForgeRunResult, releaseSlot: () => void): Response {
  return sseStream(async (rawEmit) => {
    const clock = stageClock();
    const emit = clock.wrap(rawEmit);
    try {
      await runBuild(result, emit, clock);
    } finally {
      // Runs even when the client disconnects — the stream body still drains —
      // so the concurrency slot is never stranded by a closed connection.
      releaseSlot();
    }
  });
}

async function runBuild(
  result: ForgeRunResult,
  emit: (event: ForgeEvent) => void,
  clock: StageClock,
): Promise<void> {
  const spec = result.spec;
  if (!spec) {
    emit({
      stage: "done",
      status: "complete",
      message: "Nothing to build — no spec in the handoff.",
      data: clock.attach(result),
    });
    return;
  }

  // Which of the forge's capabilities this summons actually wants. Every one of
  // them owns the same stage — generate_prototype is the build beat regardless
  // of what gets built — so the console, the stage grammar and the persistence
  // path are identical across all three.
  const capability = capabilityFor(result);
  const isFilm = capability === "imagine-video";
  const isHardware = capability === "hardware-dossier";

  emit({
    stage: "generate_prototype",
    status: "start",
    message: isFilm
      ? `Rendering the concept film for ${spec.name} — Grok Imagine…`
      : isHardware
        ? `Drafting the engineering dossier for ${spec.name} — CAD, BOM, schematic…`
        : `Forging a working prototype of ${spec.name}…`,
  });

  // Hero renders while the prototype compiles. generateHeroImage never
  // throws; the catch guards against an unhandled rejection regardless.
  // A film run skips it outright: the film IS the visual, and a second
  // generated product image beside it competes rather than adds.
  const heroPromise: Promise<HeroImage | null> = isFilm
    ? Promise.resolve(null)
    : generateHeroImage(spec).catch(() => null);

  // Every build ships with a demo film: for prototype and dossier runs the
  // film renders in parallel as the reply's native attachment. Failure is
  // silent — the build itself is never held hostage by its trailer.
  const demoFilmPromise: Promise<{ url: string; durationSec: number } | null> =
    isFilm ? Promise.resolve(null) : generateConceptFilm(spec).catch(() => null);

  try {
    if (isFilm) {
      // The film is the deliverable, not a garnish, so generateConceptFilm
      // throws rather than returning null — the catch below reports the miss
      // exactly as it would a prototype that refused to compile.
      const film = await generateConceptFilm(spec);
      const media = { kind: "video" as const, url: film.url, durationSec: film.durationSec };
      result.media = media;
      emit({
        stage: "generate_prototype",
        status: "complete",
        message: `Concept film rendered — ${film.durationSec}s`,
        data: { media },
      });
    } else {
      const prototype = isHardware
        ? await generateDossier(spec, result.extraction)
        : await generatePrototype(spec);
      result.prototype = prototype;
      emit({
        stage: "generate_prototype",
        status: "complete",
        message: isHardware
          ? `Dossier drafted — ${prototype.filename} (${prototype.html.length.toLocaleString()} bytes).`
          : `Prototype compiled — ${prototype.filename} (${prototype.html.length.toLocaleString()} bytes).`,
        data: prototype,
      });
    }
  } catch (err) {
    // The analysis still stands; report the miss and keep going.
    console.error(`[forge] ${capability} generation failed:`, err);
    emit({
      stage: "generate_prototype",
      status: "complete",
      message: isFilm
        ? "The concept film did not render this run — the verdict and spec stand. Run it again for another attempt."
        : isHardware
          ? "Dossier generation failed this run — the verdict and spec stand. Run it again for another attempt."
          : "Prototype generation failed this run — the verdict and spec stand. Run it again for another attempt.",
    });
  }

  const demoFilm = await demoFilmPromise;
  if (demoFilm && !result.media) {
    result.media = { kind: "video", url: demoFilm.url, durationSec: demoFilm.durationSec };
    emit({
      stage: "generate_prototype",
      status: "progress",
      message: `Demo film rendered — ${demoFilm.durationSec}s, attaching to the reply.`,
      data: { media: result.media },
    });
  }

  const heroImage = await heroPromise;
  if (heroImage) {
    result.heroImage = heroImage;
    emit({
      stage: "generate_prototype",
      status: "progress",
      message: "Product hero rendered by Grok Imagine.",
      data: { heroImage },
    });
  }

  emit({
    stage: "draft_reply",
    status: "start",
    message: "Drafting the reply to the original post…",
  });
  try {
    // The reply has to describe what actually shipped, and draftReply's inputs
    // are the spec, the post and the verdict — nothing that names a deliverable.
    // Rather than widen its signature, the hint rides in on a COPY of the spec:
    // the tagline is the one field the drafter always reads. Conditioned on the
    // film existing, not on the capability, so a render that missed never gets
    // announced as one that landed. The stored spec is untouched.
    const replySpec = result.media
      ? { ...spec, tagline: `${spec.tagline} (deliverable: concept film)` }
      : spec;
    const reply = await draftReply(result.post, replySpec, result.validation);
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

  emit({
    stage: "done",
    status: "complete",
    message: result.media
      ? "Run complete — concept film and reply are ready."
      : result.prototype
        ? "Run complete — prototype and reply are ready."
        : isFilm
          ? "Run complete — analysis ready; the concept film missed this time."
          : "Run complete — analysis ready; prototype generation missed this time.",
    data: clock.attach(result),
  });
}

/**
 * Fork phase: a reply-style instruction reforges a shipped spec into V2, then the
 * result goes through the same build bay as a first run. The original post is
 * never re-fetched and never re-validated — the fork answers the instruction, not
 * the internet.
 */
function forkResponse(
  original: ForgeRunResult,
  instruction: string,
  releaseSlot: () => void,
): Response {
  return sseStream(async (rawEmit) => {
    const clock = stageClock();
    const emit = clock.wrap(rawEmit);
    try {
      await runFork(original, instruction, emit, clock);
    } finally {
      releaseSlot();
    }
  });
}

async function runFork(
  original: ForgeRunResult,
  instruction: string,
  emit: (event: ForgeEvent) => void,
  clock: StageClock,
): Promise<void> {
  const baseSpec = original.spec;
  if (!baseSpec) {
    emit({
      stage: "done",
      status: "complete",
      message: "Nothing to fork — the original run carries no spec.",
      data: clock.attach(original),
    });
    return;
  }

  emit({
    stage: "build_spec",
    status: "start",
    message: `Reforging the spec — ${instruction}`,
  });

  const spec = await forkSpec(baseSpec, original.validation, instruction);

  emit({
    stage: "build_spec",
    status: "complete",
    message: `V2 spec ready: ${spec.name} — ${spec.tagline}.`,
    data: spec,
  });

  // The fork's context rides inside existing contract fields rather than new
  // ones: the reply drafter reads mvpRecommendation, so that copy is where V2
  // learns it is answering an instruction. The post is untouched — a fork still
  // replies to the conversation that started it.
  const forked: ForgeRunResult = {
    ...original,
    extraction: {
      ...original.extraction,
      idea: `${original.extraction.idea} (V2: ${instruction})`,
    },
    validation: {
      ...original.validation,
      mvpRecommendation: `This build is V2 of ${baseSpec.name}, forked from the shipped version to answer one request: "${instruction}". ${original.validation.mvpRecommendation}`,
    },
    spec,
    prototype: null,
    reply: null,
    // Carried as a fallback only — runBuild overwrites it when V2's own hero
    // renders, and a failed render leaves the card populated rather than blank.
    heroImage: original.heroImage ?? null,
    // The film is not carried the way the hero is. A hero is decoration and a
    // stale one costs nothing; a film is the deliverable, and V1's film sitting
    // under a V2 verdict would be presenting the wrong artifact as the answer.
    media: null,
  };

  await runBuild(forked, emit, clock);
}

export async function POST(request: Request): Promise<Response> {
  let body: Record<string, unknown> = {};
  try {
    const parsed: unknown = await request.json();
    if (parsed && typeof parsed === "object") body = parsed as Record<string, unknown>;
  } catch {
    // fall through to validation below
  }

  // Replays are served from a baked transcript — no X calls, no Grok calls —
  // so they bypass both gates deliberately.
  if (body["replay"] === true) return replayResponse(FLOCK_REPLAY);

  if (body["phase"] === "build") {
    const result = body["result"];
    if (!isRunResult(result)) {
      return Response.json({ error: "Malformed build handoff." }, { status: 400 });
    }
    // Builds are the expensive half. Cap simultaneous ones rather than rate
    // limiting them: phase 2 is the continuation of an analyze that already
    // paid at the door, so turning one away should be about capacity, not quota.
    const slot = acquireSlot(BUILD_BUCKET, BUILD_CONCURRENCY);
    if (!slot.ok) {
      return limited(
        "The build bay is at capacity. Try again in a moment.",
        BUILD_RETRY_SEC,
      );
    }
    return buildResponse(result, slot.release);
  }

  if (body["phase"] === "fork") {
    const result = body["result"];
    const instruction =
      typeof body["instruction"] === "string" ? body["instruction"].trim() : "";
    if (!isRunResult(result)) {
      return Response.json({ error: "Malformed fork handoff." }, { status: 400 });
    }
    if (
      instruction.length < INSTRUCTION_MIN ||
      instruction.length > INSTRUCTION_MAX
    ) {
      return Response.json(
        {
          error: `A fork instruction must be ${INSTRUCTION_MIN}-${INSTRUCTION_MAX} characters.`,
        },
        { status: 400 },
      );
    }
    // A fork costs a spec call plus a full build, so it takes the same slot as
    // phase 2 rather than a gate of its own.
    const slot = acquireSlot(BUILD_BUCKET, BUILD_CONCURRENCY);
    if (!slot.ok) {
      return limited(
        "The build bay is at capacity. Try again in a moment.",
        BUILD_RETRY_SEC,
      );
    }
    return forkResponse(result, instruction, slot.release);
  }

  const url = typeof body["url"] === "string" ? body["url"].trim() : "";
  if (!url) {
    return Response.json({ error: "Missing `url` in request body." }, { status: 400 });
  }

  // The mention text that summoned the forge, when there was one. Unlike a fork
  // instruction this is optional and never rejected — an over-long or empty one
  // just carries less routing signal, so it is clamped rather than refused.
  const summons =
    typeof body["instruction"] === "string"
      ? body["instruction"].trim().slice(0, INSTRUCTION_MAX)
      : "";

  // Charged after validation so a malformed body never burns a caller's budget.
  const gate = takeToken("forge:analyze", clientId(request), ANALYZE_PER_IP);
  if (!gate.ok) {
    return limited(
      "Too many runs from this address. Give it a few minutes and try again.",
      gate.retryAfterSec,
    );
  }
  return analyzeResponse(url, summons || null);
}
