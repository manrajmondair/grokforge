import type { IdeaExtraction, XPost } from "@forge/artifact-schema";

import { callGrokJson } from "./grok";
import { asBag, asText } from "./normalize";

/**
 * Interpretation: what does this summons actually want?
 *
 * The forge has three ways to answer a post — a working single-file prototype,
 * an engineering dossier, a generated concept film — and picking the wrong one
 * is a worse failure than building the right one badly. Two things decide it:
 * the instruction the tagger wrote, which is law whenever it names a capability,
 * and the nature of the idea itself, which decides everything else.
 *
 * This is a routing call, not a judgment call: every summons routes somewhere,
 * and a failed call still returns a route read off the instruction's own words.
 */

export type Capability = NonNullable<IdeaExtraction["capability"]>;

export interface RoutingDecision {
  capability: Capability;
  /** one sentence naming what decided it — instruction wording or idea nature */
  reason: string;
}

const DEFAULT_CAPABILITY: Capability = "software-prototype";

/** Enough instruction to read intent from; the rest is never routing signal. */
const INSTRUCTION_MAX_CHARS = 400;
const REASON_MAX_CHARS = 140;
const POST_MAX_CHARS = 700;

/** Leading @handles are addressing, not content — X prepends them on a reply. */
const LEADING_HANDLES = /^(?:\s*@[A-Za-z0-9_]{1,15})+/;
const ANY_HANDLE = /@[A-Za-z0-9_]{1,15}/g;
const LINK = /https?:\/\/\S+/g;

const HUMAN_LABEL: Record<Capability, string> = {
  "software-prototype": "working prototype",
  "hardware-dossier": "engineering dossier",
  "imagine-video": "concept film",
};

/** The label the console and the archive use for a route. */
export function routeLabel(capability: Capability): string {
  return HUMAN_LABEL[capability];
}

const INTERPRET_SYSTEM = `You are the dispatcher for a forge that answers a summons on X with exactly ONE artifact. Choose the capability that best serves what the requester actually wants.

THE TOOLKIT — pick one, never a blend:
- "software-prototype": a working single-file HTML page someone can open and click. Right for anything app-shaped — tools, trackers, dashboards, games, sites, utilities, planners, editors — anything whose value shows up when you interact with it.
- "hardware-dossier": an engineering dossier — CAD views, bill of materials, schematic. Right for things made of atoms: devices, robots, drones, vehicles, wearables, machines, enclosures, circuit boards, anything manufactured rather than deployed.
- "imagine-video": a short generated product-concept film. Right when the idea's essence is something you watch rather than something you use.

ROUTING RULES, applied in order:
1. THE INSTRUCTION IS LAW. When the requester's instruction names or clearly implies a capability, obey it even if the post alone would have pointed elsewhere.
   - video, film, clip, animate, animation, motion, trailer, ad, commercial, "show it moving", "visualize it", "what would it look like" -> "imagine-video"
   - build it, make it, prototype, app, web app, site, tool, dashboard, demo, "let me try it", "make it clickable" -> "software-prototype"
   - hardware, device, gadget, physical, CAD, PCB, schematic, BOM, enclosure, "print it", "the hardware version" -> "hardware-dossier"
   When the instruction names two, the one it asks for is the one it puts the verb on: "build the hardware version" is "hardware-dossier", "make a video of the device" is "imagine-video".
2. AN INSTRUCTION THAT NAMES NO CAPABILITY DECIDES NOTHING. "do your thing", "forge this", "make it for nurses", "make it cheaper" — these ask for something other than a format. Ignore them for routing and infer from the idea.
3. WITH NOTHING NAMED, INFER FROM THE IDEA:
   - a physical product, device, robot, vehicle, wearable, or anything with a mechanical or electrical build -> "hardware-dossier"
   - an idea whose essence is visual or cinematic, or one that cannot be meaningfully exercised inside a single page of HTML — a place, a scene, a spectacle, a transformation, a large physical event -> "imagine-video"
   - everything app-shaped -> "software-prototype"
4. WHEN TORN BETWEEN "software-prototype" AND "imagine-video", choose "software-prototype". A working thing beats a film of a thing. Reach for the film only when a clickable page would be a worse answer, not merely a different one.
5. Route on what is being asked for, never on whether the idea is any good. Every summons routes somewhere.

Respond with a single JSON object and nothing else. Use exactly these keys:
{"capability": "software-prototype"|"hardware-dossier"|"imagine-video", "reason": string}
reason: ONE short sentence, under 18 words, sentence case, naming the specific thing that decided it — the instruction's own words, or what the idea is. Never restate the idea in full, never hedge, never offer an alternative, and never include a number, percentage, score, or confidence of any kind.`;

/** Collapse whitespace and cut at a word boundary so the prompt stays tight. */
function condense(text: string, limit: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= limit) return flat;
  const cut = flat.slice(0, limit);
  const space = cut.lastIndexOf(" ");
  return `${(space > limit * 0.6 ? cut.slice(0, space) : cut).trim()}…`;
}

/**
 * What the tagger actually wrote, once the addressing comes off. The handles
 * matter for routing in exactly one way: a handle that happens to contain
 * "video" must never read as a request for one.
 */
function cleanInstruction(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const text = raw.replace(LEADING_HANDLES, "").replace(LINK, " ");
  const flat = condense(text, INSTRUCTION_MAX_CHARS);
  return flat.length > 0 ? flat : null;
}

/** Accepts the exact contract value and the near-misses a model reaches for. */
function toCapability(raw: string): Capability | null {
  const key = raw.toLowerCase().replace(/[^a-z]/g, "");
  if (key.length === 0) return null;
  if (key.includes("video") || key.includes("imagine") || key.includes("film")) {
    return "imagine-video";
  }
  if (key.includes("hardware") || key.includes("dossier")) return "hardware-dossier";
  if (key.includes("software") || key.includes("prototype")) return "software-prototype";
  return null;
}

const VIDEO_HINT =
  /\b(video|film|clip|movie|animate|animated|animation|motion|trailer|advert|commercial|cinematic|reel|montage|show it moving|see it moving)\b/i;
const HARDWARE_HINT =
  /\b(hardware|device|gadget|physical|cad|pcb|schematic|bom|enclosure|machined|robot|3d ?print(?:ed|able)?)\b/i;
// Deliberately no bare "build it" / "make it": those name no format, and an
// instruction that names no format has to fall through to the idea itself.
const SOFTWARE_HINT =
  /\b(app|web ?app|site|website|webpage|prototype|tool|dashboard|demo|clickable|software)\b/i;

/**
 * The route when the model never answers. Read straight off the instruction so
 * an explicit "make a video of this" survives a dropped call — an instruction
 * that was law a moment ago does not stop being law because a request timed out.
 */
function fallbackDecision(
  instruction: string | null,
  extraction: IdeaExtraction,
): RoutingDecision {
  const probe = (instruction ?? "").replace(ANY_HANDLE, " ");

  if (VIDEO_HINT.test(probe)) {
    return {
      capability: "imagine-video",
      reason: "The request asks for something to watch",
    };
  }
  if (HARDWARE_HINT.test(probe)) {
    return {
      capability: "hardware-dossier",
      reason: "The request asks for the physical build",
    };
  }
  if (SOFTWARE_HINT.test(probe)) {
    return {
      capability: "software-prototype",
      reason: "The request asks for something to use",
    };
  }
  if (extraction.category === "hardware") {
    return {
      capability: "hardware-dossier",
      reason: "The idea is a physical build",
    };
  }
  return {
    capability: DEFAULT_CAPABILITY,
    reason: "Nothing points elsewhere, so the working prototype carries it",
  };
}

/** A judgment never carries a number here, so strip one that rides along. */
const SCORE_TAIL =
  /[\s—,;(-]*\b(?:confidence|certainty|score)\b\s*[:=]?\s*[\d.]+\s*%?\)?\s*\.?$/i;

function tidyReason(raw: unknown, fallback: string): string {
  const text = asText(raw, "")
    .replace(SCORE_TAIL, "")
    .replace(/\s+/g, " ")
    .replace(/[.\s]+$/, "")
    .trim();
  if (text.length === 0) return fallback;
  return text.length <= REASON_MAX_CHARS
    ? text
    : `${text.slice(0, REASON_MAX_CHARS - 1).trimEnd()}…`;
}

function interpretUser(
  post: XPost,
  extraction: IdeaExtraction,
  instruction: string | null,
): string {
  const summons = instruction
    ? `The requester's instruction, verbatim: "${instruction}"`
    : "The requester summoned the forge without an instruction of their own.";

  return `THE SUMMONS
${summons}

THE POST BEING FORGED
@${post.authorUsername}: ${condense(post.text, POST_MAX_CHARS)}

THE IDEA READ OUT OF IT
idea: ${extraction.idea}
problem: ${extraction.problem}
target user: ${extraction.targetUser}
category: ${extraction.category}

Route it.`;
}

/**
 * Which capability answers this summons. Never throws: a failed or unusable
 * call falls back to the instruction's own wording, and to the prototype when
 * the instruction points nowhere.
 */
export async function interpretRequest(
  post: XPost,
  extraction: IdeaExtraction,
  instruction: string | null,
): Promise<RoutingDecision> {
  const request = cleanInstruction(instruction);
  const fallback = fallbackDecision(request, extraction);

  let raw: unknown;
  try {
    raw = await callGrokJson({
      label: "interpret_request",
      system: INTERPRET_SYSTEM,
      user: interpretUser(post, extraction, request),
      temperature: 0.2,
    });
  } catch {
    return fallback;
  }

  const bag = asBag(raw);
  const capability = toCapability(asText(bag["capability"], "")) ?? fallback.capability;

  return { capability, reason: tidyReason(bag["reason"], fallback.reason) };
}

/**
 * The reason trails a label mid-sentence in the feed, so an ordinary opening
 * word drops its capital. A word that keeps an inner capital — an acronym, a
 * product name — is left exactly as written.
 */
function asClause(reason: string): string {
  const text = reason.replace(/[.\s]+$/, "").trim();
  const head = text.split(" ")[0] ?? "";
  if (head.length < 2 || head.slice(1) !== head.slice(1).toLowerCase()) return text;
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** "engineering dossier — the idea is a physical build" for the activity feed. */
export function routeSummary(decision: RoutingDecision): string {
  const label = routeLabel(decision.capability);
  const reason = asClause(decision.reason);
  return reason.length > 0 ? `${label} — ${reason}` : label;
}
