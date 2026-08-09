import type { BuildSpec, ReplyDraft, ValidationReport, XPost } from "@forge/artifact-schema";
import { grokJson, type ChatMessage } from "./grok";

const MAX_TOKENS = 600;
const TEMPERATURE = 0.7;
const CHAR_LIMIT = 280;

const SYSTEM_PROMPT = `You write short public replies on X on behalf of a builder who just turned someone's post into a working prototype.

Return JSON only: {"text": "..."}.

RULES FOR text
- 280 characters maximum, counted strictly. Aim for 200-260 so it reads full but never truncates.
- Address the original author naturally by their @handle, usually in the first few words.
- Say what got built, in plain concrete terms, and land the verdict from the validation honestly. If the verdict is risky, name the risk instead of hiding it.
- The verdict is a word — build, risky, or skip — and the reasoning behind it. Never a rating, a grade, a percentage, or any number out of anything. Do not invent a confidence figure.
- Confident, specific, peer-to-peer. Not a pitch, not a press release, not sycophantic. Never open with "Great idea" or "Love this".
- No hashtags. No links or URLs. No em dashes. At most one emoji, and only if it genuinely adds something; zero is usually better.
- Plain sentences, no line-break-heavy formatting, no bullet points, no quotation marks around the whole reply.`;

function userPrompt(post: XPost, spec: BuildSpec, validation: ValidationReport): string {
  return [
    `ORIGINAL POST by @${post.authorUsername} (${post.authorName}):`,
    post.text,
    ``,
    `WHAT WAS BUILT:`,
    `${spec.name} — ${spec.tagline}`,
    `Core features: ${spec.coreFeatures.join("; ")}`,
    ``,
    `VALIDATION:`,
    `verdict: ${validation.verdict}`,
    `demand: ${validation.demand.summary}`,
    `feasibility: ${validation.feasibility.summary}`,
    `top risk: ${validation.risks[0] ?? "none surfaced"}`,
    `narrowest first version: ${validation.mvpRecommendation}`,
    ``,
    `Write the reply.`,
  ].join("\n");
}

const EMOJI = /\p{Extended_Pictographic}(?:️)?/gu;

/** Trim to the last whole word that fits, so a hard cut never lands mid-token. */
function clampToLimit(text: string): string {
  const chars = Array.from(text);
  if (chars.length <= CHAR_LIMIT) return text;

  const hard = chars.slice(0, CHAR_LIMIT).join("");
  const boundary = Math.max(
    hard.lastIndexOf("."),
    hard.lastIndexOf("!"),
    hard.lastIndexOf("?"),
  );
  if (boundary > CHAR_LIMIT * 0.6) return hard.slice(0, boundary + 1).trim();

  const space = hard.lastIndexOf(" ");
  return (space > 0 ? hard.slice(0, space) : hard).replace(/[,;:\-\s]+$/, "").trim();
}

export function normalizeReply(raw: string): string {
  let text = raw.replace(/\r\n/g, "\n").trim();

  // Models occasionally hand back the reply wrapped in quotes.
  if (text.length > 1 && /^["'“”]/.test(text) && /["'“”]$/.test(text)) {
    text = text.slice(1, -1).trim();
  }

  text = text.replace(/#[\p{L}\p{N}_]+/gu, "");
  text = text.replace(/\s*\n+\s*/g, " ");
  text = text.replace(/[ \t]{2,}/g, " ").trim();

  // Keep at most one emoji.
  let seen = 0;
  text = text.replace(EMOJI, (match) => (seen++ === 0 ? match : ""));
  text = text.replace(/[ \t]{2,}/g, " ").replace(/\s+([.,!?])/g, "$1").trim();

  return clampToLimit(text);
}

interface ReplyResponse {
  text?: unknown;
}

/** Draft the public reply announcing the prototype and the verdict. */
export async function draftReply(
  post: XPost,
  spec: BuildSpec,
  validation: ValidationReport,
): Promise<ReplyDraft> {
  const messages: ChatMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: userPrompt(post, spec, validation) },
  ];

  const parsed = await grokJson<ReplyResponse>(messages, {
    maxTokens: MAX_TOKENS,
    temperature: TEMPERATURE,
    timeoutMs: 60_000,
  });

  const text = typeof parsed.text === "string" ? normalizeReply(parsed.text) : "";

  if (text.length > 0) return { text };

  // Deterministic fallback so the pipeline still produces a sendable draft.
  const fallback = normalizeReply(
    `@${post.authorUsername} built a working prototype of this: ${spec.name}, ${spec.tagline}. Verdict: ${validation.verdict}. ${validation.mvpRecommendation}`,
  );
  return { text: fallback };
}
