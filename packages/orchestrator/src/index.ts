import type {
  DemandSignal,
  ForgeEvent,
  ForgeRunResult,
  IdeaExtraction,
  ValidationReport,
  XPost,
} from "@forge/artifact-schema";
import { fetchPost, searchDemand } from "@forge/x";

import { callGrokJson } from "./grok";
import { interpretRequest, routeSummary } from "./interpret";
import type { RoutingDecision } from "./interpret";
import {
  asBag,
  asText,
  normalizeExtraction,
  normalizeSpec,
  normalizeValidation,
} from "./normalize";
import {
  EXTRACT_SYSTEM,
  SIGNAL_SYSTEM,
  SPEC_SYSTEM,
  VALIDATE_SYSTEM,
  extractUser,
  signalUser,
  specUser,
  validateUser,
} from "./prompts";

export { callGrokJson, extractJsonObject } from "./grok";
export { forkSpec } from "./fork";
export { interpretRequest, routeLabel, routeSummary } from "./interpret";
export type { Capability, RoutingDecision } from "./interpret";

/** X search is rate limited hard, so only the two best queries are ever run. */
const MAX_SEARCHES = 3;
const RESULTS_PER_SEARCH = 10;
const MAX_SIGNALS = 8;
const MAX_CANDIDATES = 18;

type Emit = (event: ForgeEvent) => void;

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** The verdict is the whole readout, so it reads as a sentence, not a shout. */
function sentenceCase(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

async function collectCandidates(
  queries: string[],
  originalId: string,
  emit: Emit,
): Promise<XPost[]> {
  const byId = new Map<string, XPost>();

  for (const query of queries.slice(0, MAX_SEARCHES)) {
    try {
      const results = await searchDemand(query, RESULTS_PER_SEARCH);
      for (const post of results) {
        if (post.id === originalId) continue;
        if (!byId.has(post.id)) byId.set(post.id, post);
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      emit({
        stage: "search_demand",
        status: "progress",
        message: `Search "${query}" failed (${detail}). Continuing with what we have.`,
      });
    }
  }

  return [...byId.values()]
    .sort(
      (a, b) =>
        b.metrics.likes + b.metrics.replies - (a.metrics.likes + a.metrics.replies),
    )
    .slice(0, MAX_CANDIDATES);
}

async function selectSignals(
  extraction: IdeaExtraction,
  candidates: XPost[],
): Promise<DemandSignal[]> {
  if (candidates.length === 0) return [];

  const raw = await callGrokJson({
    label: "select_signals",
    system: SIGNAL_SYSTEM,
    user: signalUser(extraction, candidates),
    temperature: 0.3,
  });

  const selected = asBag(raw)["selected"];
  if (!Array.isArray(selected)) return [];

  const byId = new Map(candidates.map((p) => [p.id, p]));
  const signals: DemandSignal[] = [];
  const seen = new Set<string>();

  for (const entry of selected) {
    const bag = asBag(entry);
    const id = asText(bag["id"], "");
    const post = byId.get(id);
    if (!post || seen.has(id)) continue;
    seen.add(id);
    signals.push({
      post,
      relevance: asText(bag["relevance"], "Discusses the same problem area."),
    });
    if (signals.length >= MAX_SIGNALS) break;
  }

  return signals;
}

export async function runForge(
  urlOrId: string,
  emit: (e: ForgeEvent) => void,
  opts?: { instruction?: string | null },
): Promise<ForgeRunResult> {
  try {
    // ---------- 1. fetch the source post ----------
    emit({
      stage: "fetch_post",
      status: "start",
      message: "Fetching the post from X…",
    });

    const post = await fetchPost(urlOrId);

    emit({
      stage: "fetch_post",
      status: "complete",
      message: `Got @${post.authorUsername}'s post — ${plural(post.metrics.likes, "like")}, ${plural(post.metrics.replies, "reply")}.`,
      data: post,
    });

    // ---------- 2. extract the idea ----------
    emit({
      stage: "extract_idea",
      status: "start",
      message: "Reading the post for a concrete product idea…",
    });

    const extraction = normalizeExtraction(
      await callGrokJson({
        label: "extract_idea",
        system: EXTRACT_SYSTEM,
        user: extractUser(post),
        temperature: 0.3,
      }),
      post,
    );

    // What the summons wants decides the artifact, and the tagger's own words
    // outrank anything inferred from the post. Routing is folded into this
    // stage rather than given its own: it answers the same question the
    // extraction does — what is being asked for.
    const instruction = opts?.instruction?.trim() ? opts.instruction.trim() : null;
    let route: RoutingDecision;
    try {
      route = await interpretRequest(post, extraction, instruction);
    } catch {
      // interpretRequest already heals its own failures; this is the last
      // guard, and the prototype is the capability that can carry any idea.
      route = {
        capability: "software-prototype",
        reason: "Routing fell through, so the working prototype carries it",
      };
    }
    extraction.capability = route.capability;
    extraction.instruction = instruction;
    // The build dispatch reads capability first, but the dossier's own branch
    // keys off the category — so a hardware route has to read as hardware.
    // The reverse case is deliberately left alone: a physical idea routed to a
    // film is still a physical idea, and downstream prompts should say so.
    if (route.capability === "hardware-dossier") extraction.category = "hardware";

    emit({
      stage: "extract_idea",
      status: "complete",
      message: `Idea: ${extraction.idea} · Route: ${routeSummary(route)}`,
      data: extraction,
    });

    // ---------- 3. hunt for demand evidence ----------
    const queries = extraction.searchQueries.slice(0, MAX_SEARCHES);
    emit({
      stage: "search_demand",
      status: "start",
      message: `Searching X for demand evidence: ${queries.map((q) => `"${q}"`).join(", ") || "no usable queries"}`,
    });

    const candidates = await collectCandidates(queries, post.id, emit);

    if (candidates.length > 0) {
      emit({
        stage: "search_demand",
        status: "progress",
        message: `Found ${plural(candidates.length, "candidate post")}. Filtering for real signal…`,
      });
    }

    const signals = await selectSignals(extraction, candidates);

    emit({
      stage: "search_demand",
      status: "complete",
      message:
        signals.length > 0
          ? `Kept ${plural(signals.length, "post")} as genuine demand evidence out of ${candidates.length} candidates.`
          : "No qualifying demand evidence found in the recent search window.",
      data: signals,
    });

    // ---------- 4. validate ----------
    emit({
      stage: "validate",
      status: "start",
      message: "Weighing demand, feasibility, and risk…",
    });

    const validation: ValidationReport = normalizeValidation(
      await callGrokJson({
        label: "validate",
        system: VALIDATE_SYSTEM,
        user: validateUser(post, extraction, signals),
        temperature: 0.3,
      }),
      signals,
    );

    emit({
      stage: "validate",
      status: "complete",
      message: `Verdict: ${sentenceCase(validation.verdict)}.`,
      data: validation,
    });

    // ---------- 5. build spec ----------
    if (validation.verdict === "skip") {
      emit({
        stage: "build_spec",
        status: "complete",
        message: "Skipping the build spec — this one isn't worth prototyping.",
        data: null,
      });

      return {
        post,
        extraction,
        validation,
        spec: null,
        prototype: null,
        reply: null,
      };
    }

    emit({
      stage: "build_spec",
      status: "start",
      message: "Writing the build spec for the narrowest useful version…",
    });

    const spec = normalizeSpec(
      await callGrokJson({
        label: "build_spec",
        system: SPEC_SYSTEM,
        user: specUser(extraction, validation),
        temperature: 0.7,
      }),
      extraction,
    );

    emit({
      stage: "build_spec",
      status: "complete",
      message: `Spec ready: ${spec.name} — ${spec.tagline} (${plural(spec.coreFeatures.length, "core feature")}).`,
      data: spec,
    });

    return {
      post,
      extraction,
      validation,
      spec,
      prototype: null,
      reply: null,
    };
  } catch (error) {
    // The API layer owns the user-facing error event; just rethrow.
    throw error instanceof Error
      ? error
      : new Error(String(error));
  }
}
