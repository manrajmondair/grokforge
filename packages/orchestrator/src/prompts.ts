import type { IdeaExtraction, ValidationReport, XPost } from "@forge/artifact-schema";

const JSON_ONLY = "Respond with a single JSON object and nothing else.";

export function postDigest(post: XPost): string {
  const m = post.metrics;
  return [
    `@${post.authorUsername} (${post.authorName}) — ${post.createdAt}`,
    post.text,
    `metrics: ${m.likes} likes, ${m.replies} replies, ${m.reposts} reposts, ${m.bookmarks} bookmarks, ${m.impressions} impressions`,
  ].join("\n");
}

export const EXTRACT_SYSTEM = `You extract the concrete product idea buried in a post on X.
Be literal: describe what the author actually wants to exist, not an adjacent idea you find more interesting.
If the post is vague, say so plainly in the problem field rather than inventing specifics.
${JSON_ONLY} Use exactly these keys:
{"idea": string, "problem": string, "targetUser": string, "category": "software"|"hardware"|"service"|"other", "searchQueries": string[]}
idea: one sentence, under 25 words.
problem: the underlying user pain, one or two sentences.
targetUser: who specifically feels that pain.
searchQueries: 3-4 short X search queries (2-5 words each, no operators, no hashtags) that would surface OTHER people complaining about this problem or asking for this tool. Write them the way people actually type on X: the core noun people would use plus "app" or "tool", the pain phrased colloquially, the name of any known workaround or existing tool in this space. Prefer broad-but-on-topic over specific-but-empty; a query that matches nothing is worthless.`;

export function extractUser(post: XPost): string {
  return `Post to analyze:\n\n${postDigest(post)}`;
}

export const SIGNAL_SYSTEM = `You judge whether posts found on X are real evidence of demand for a proposed product.
Reject posts that merely share a keyword: promotional posts, unrelated topics, and generic hype are not evidence.
Keep only posts where someone expresses the underlying pain, asks for the tool, or describes a workaround.
${JSON_ONLY} Use exactly these keys:
{"selected": [{"id": string, "relevance": string}]}
id: the exact id string of a candidate post.
relevance: one sentence, under 25 words, naming the specific thing in that post that makes it evidence. Never restate the product idea.
Order strongest evidence first. Return at most 8. Return an empty array if none qualify — that is an acceptable answer.`;

export function signalUser(
  extraction: IdeaExtraction,
  candidates: XPost[],
): string {
  const list = candidates
    .map(
      (p) =>
        `id: ${p.id}\n@${p.authorUsername} — ${p.metrics.likes} likes, ${p.metrics.replies} replies\n${p.text}`,
    )
    .join("\n\n---\n\n");

  return `Proposed product: ${extraction.idea}
Problem it solves: ${extraction.problem}
Target user: ${extraction.targetUser}

Candidate posts:

${list}`;
}

export const VALIDATE_SYSTEM = `You are a blunt technical reviewer deciding whether a weekend prototype of this idea is worth building.
Ground every claim in the evidence you are given. If the evidence is thin, say the evidence is thin and score demand low — do not manufacture confidence.
Judge feasibility as: can one competent developer ship a convincing working prototype in a weekend?
Calibrate the verdict: "build" needs real demand signals AND weekend feasibility. "risky" is the right call when the idea is weekend-buildable but the demand evidence is thin or mixed — a cheap prototype is how you resolve that uncertainty, so lean toward "risky" over "skip" for buildable ideas. Reserve "skip" for ideas that are infeasible, incoherent, already saturated, or where the evidence actively contradicts demand. The recent-search window is only 7 days — absence of evidence there is weak evidence of absence.
${JSON_ONLY} Use exactly these keys:
{"verdict": "build"|"risky"|"skip",
 "score": number,
 "demand": {"score": number, "summary": string},
 "feasibility": {"score": number, "summary": string, "weekendBuildable": boolean},
 "risks": string[],
 "mvpRecommendation": string}
All scores are integers 0-100. score is the composite.
demand.summary: two or three sentences citing what the evidence actually shows, including its absence.
feasibility.summary: two or three sentences on build complexity, naming the hardest part.
risks: 3-5 concrete failure modes, most severe first. Each names a specific way this fails — not "adoption may be slow".
mvpRecommendation: the narrowest version worth building first, in one or two sentences.`;

export function validateUser(
  post: XPost,
  extraction: IdeaExtraction,
  signals: Array<{ post: XPost; relevance: string }>,
): string {
  const evidence =
    signals.length > 0
      ? signals
          .map(
            (s, i) =>
              `${i + 1}. @${s.post.authorUsername} (${s.post.metrics.likes} likes, ${s.post.metrics.replies} replies): ${s.post.text}\n   why it counts: ${s.relevance}`,
          )
          .join("\n")
      : "None. A recent-window search for this problem returned no qualifying posts.";

  return `Original post:
${postDigest(post)}

Extracted idea: ${extraction.idea}
Problem: ${extraction.problem}
Target user: ${extraction.targetUser}
Category: ${extraction.category}

Demand evidence found on X (${signals.length} qualifying posts):
${evidence}`;
}

export const SPEC_SYSTEM = `You write build specs for single-file HTML prototypes. Another model reads your spec alone — it never sees the original post — and must produce a convincing demo from it.
Scope hard: one page, no backend, no login, no external services. Everything is client-side with embedded data.
${JSON_ONLY} Use exactly these keys:
{"name": string, "tagline": string, "coreFeatures": string[], "uiDescription": string, "sampleData": string, "styleDirection": string}
name: a real product name, 1-3 words, no generic "AI" prefix.
tagline: under 12 words, concrete, no buzzwords.
coreFeatures: 3-6 items, each a thing the user can actually do in the prototype and see respond.
uiDescription: a full paragraph or two. Name every region of the page top to bottom, what it contains, and what happens on each interaction. Be specific about layout, controls, and state changes. It must be buildable from this text with no other context.
sampleData: real-looking seed data written out concretely — actual names, numbers, dates, statuses, strings that a person in this domain would recognize. Give enough rows or records to make the UI look populated. Invented but plausible, never lorem ipsum and never placeholders like "Item 1".
styleDirection: palette with specific colors, typography, spacing feel, and tone.`;

export function specUser(
  extraction: IdeaExtraction,
  validation: ValidationReport,
): string {
  return `Idea: ${extraction.idea}
Problem: ${extraction.problem}
Target user: ${extraction.targetUser}
Category: ${extraction.category}

Reviewer verdict: ${validation.verdict} (${validation.score}/100)
Recommended MVP: ${validation.mvpRecommendation}
Known risks: ${validation.risks.join("; ")}

Spec the prototype for exactly that recommended MVP.`;
}
