import type { BuildSpec, ValidationReport } from "@forge/artifact-schema";

import { callGrokJson } from "./grok";
import { asBag, asText, asTextList } from "./normalize";

/**
 * Forking is a change request against a spec that already shipped, not a fresh
 * spec run: the product keeps its identity and only what the instruction touches
 * moves. Everything else has to be restated in full, because the generator that
 * builds V2 reads this spec alone and never sees V1.
 */

const JSON_ONLY = "Respond with a single JSON object and nothing else.";

const FORK_SYSTEM = `You are the engineer handling a change request against a product that has already shipped.
You are given the current build spec for a working single-file HTML prototype and one instruction from a reviewer. Write the revised spec for V2.
Preserve the product's identity. This is the same product, changed — never a different product that happens to answer the instruction. Keep the name as-is unless the instruction repositions the product, in which case keep the original name and add a short suffix ("FlockMap" -> "FlockMap Lite"). Never rename it to something unrelated.
Apply the instruction concretely, in the fields where it actually lands — a slogan about the change is a failed spec.
- Cut cost or scope: name what comes out. Remove or downgrade specific entries in coreFeatures, and rewrite sampleData with the cheaper parts, tiers, and prices. Say plainly in the tagline or uiDescription what the cheaper version no longer does.
- Change the form factor ("make it an iPhone app"): rewrite uiDescription as that form factor's layout — a single narrow mobile screen stack with a bottom tab bar and thumb-reachable controls, not a desktop page described in mobile words. Update styleDirection to match.
- Add or change a capability: put it in coreFeatures as something the user can do and see respond, wire it into uiDescription's regions and interactions, and extend sampleData so it has data to act on.
Carry everything the instruction does not touch forward intact — unchanged regions, features, style, and sample records survive, restated in full.
Scope stays hard: one page, no backend, no login, no external services, everything client-side with embedded data.
${JSON_ONLY} Use exactly these keys:
{"name": string, "tagline": string, "coreFeatures": string[], "uiDescription": string, "sampleData": string, "styleDirection": string}
name: the V1 name, optionally with a short suffix. 1-4 words, no generic "AI" prefix, no "V2" in the name itself.
tagline: under 12 words, concrete, no buzzwords, reflecting the change.
coreFeatures: 3-6 items, each a thing the user can actually do in the prototype and see respond.
uiDescription: a full paragraph or two. Name every region of the page top to bottom, what it contains, and what happens on each interaction. It must be buildable from this text with no other context.
sampleData: real-looking seed data written out concretely — actual names, numbers, dates, statuses a person in this domain would recognize. Enough rows to make the UI look populated. Never placeholders like "Item 1".
styleDirection: palette with specific colors, typography, spacing feel, and tone.`;

function forkUser(
  original: BuildSpec,
  validation: ValidationReport,
  instruction: string,
): string {
  const features =
    original.coreFeatures.map((f) => `- ${f}`).join("\n") || "- (none recorded)";

  return `SHIPPED SPEC (V1)
name: ${original.name}
tagline: ${original.tagline}
coreFeatures:
${features}
uiDescription: ${original.uiDescription}
sampleData: ${original.sampleData}
styleDirection: ${original.styleDirection}

HOW V1 WAS REVIEWED
verdict: ${validation.verdict} (${validation.score}/100)
narrowest version worth building: ${validation.mvpRecommendation}
known risks: ${validation.risks.join("; ") || "none recorded"}

CHANGE REQUEST
${instruction.trim()}

Return the complete V2 spec.`;
}

const NAME_MAX_CHARS = 60;

function nameKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * A fork that renames the product into something unrelated has stopped being a
 * fork. When the proposed name shares no stem with the original, keep the
 * original and carry the proposal as a suffix rather than let the identity walk.
 */
function healName(raw: unknown, original: string): string {
  const proposed = asText(raw, "");
  if (proposed.length === 0) return original;

  const originalKey = nameKey(original);
  const proposedKey = nameKey(proposed);
  if (originalKey.length === 0 || proposedKey.includes(originalKey)) return proposed;

  // Longest word of the original, so "Flock Map Pro" still recognizes "FlockMap Lite".
  const stem =
    original
      .split(/[^A-Za-z0-9]+/)
      .map(nameKey)
      .filter((token) => token.length >= 4)
      .sort((a, b) => b.length - a.length)[0] ?? "";
  if (stem.length > 0 && proposedKey.includes(stem)) return proposed;

  const suffix = proposed.split(/\s+/).slice(0, 2).join(" ");
  return `${original} ${suffix}`.slice(0, NAME_MAX_CHARS).trim();
}

/**
 * Turn a shipped spec into its V2 under one reviewer instruction. Every contract
 * field comes back populated: anything the model drops falls back to V1's value,
 * which is the correct answer for a field the change request never touched.
 */
export async function forkSpec(
  original: BuildSpec,
  validation: ValidationReport,
  instruction: string,
): Promise<BuildSpec> {
  const raw = await callGrokJson({
    label: "fork_spec",
    system: FORK_SYSTEM,
    user: forkUser(original, validation, instruction),
    temperature: 0.7,
  });

  const bag = asBag(raw);
  const revised = asTextList(bag["coreFeatures"] ?? bag["core_features"], 6);
  const carried = original.coreFeatures.filter((f) => f.trim().length > 0);
  const tagline = asText(bag["tagline"], original.tagline);

  return {
    name: healName(bag["name"], original.name),
    tagline,
    coreFeatures:
      revised.length > 0 ? revised : carried.length > 0 ? carried : [tagline],
    uiDescription: asText(
      bag["uiDescription"] ?? bag["ui_description"],
      original.uiDescription,
    ),
    sampleData: asText(bag["sampleData"] ?? bag["sample_data"], original.sampleData),
    styleDirection: asText(
      bag["styleDirection"] ?? bag["style_direction"],
      original.styleDirection,
    ),
  };
}
