/**
 * Last line of defence for the no-numeric-scores rule, applied at render time.
 *
 * The generator stopped emitting scores, and the archive in `lib/foundry.ts`
 * was rewritten to match — but runs saved to blob storage before that change
 * are immutable history. Their reply text still reads "...so this is risky at
 * 35/100", and a share link to one of them is a live surface. Nothing upstream
 * can fix a blob that was written months ago, so the guarantee has to hold
 * where the text is painted, whatever the store hands back.
 *
 * Clauses are cut rather than whole sentences, except where the clause *was*
 * the whole sentence. The daemon takes the opposite side of that trade (see
 * `shortestReason`) because it is *choosing* which sentence to publish and can
 * simply pick another one; here there is no other candidate — dropping a
 * sentence with prose in it would leave the reply visibly truncated, and the
 * reasoning wrapped around the number is the part worth keeping.
 */

/**
 * A score written as a fraction of 100, together with whatever introduced it:
 * an optional label ("Score:", "Score"), and an optional preposition or verb.
 * The label is only ever consumed when a number follows it, which is what
 * keeps the bare noun in "...and the feasibility score" out of reach.
 *
 * Spacing is deliberately loose — the old generator emitted both "35/100" and
 * "35 / 100". The numerator is bounded to three digits so a year, an id, or a
 * "240 / 280" character budget can never match.
 */
const SCORE_CLAUSE =
  /\s*\b(?:(?:score|rating|confidence)\s*[:—–-]?\s*)?(?:at|of|scoring|scored|rated)?\s*\b\d{1,3}\s*\/\s*100\b/gi;

/** Nothing but punctuation and space — all this sentence held was a score. */
const PUNCTUATION_ONLY = /^[\s.,;:!?—–-]*$/;

/** A score in any spacing the clause pattern accepts. */
const HAS_SCORE = /\d\s*\/\s*100\b/;

/** Sentences, each keeping its own terminator; the tail may have none. */
const SENTENCES = /[^.!?]*[.!?]+|[^.!?]+$/g;

export function stripScores(text: string): string {
  // Byte-identical passthrough for the overwhelmingly common case: a reply
  // written after the purge, which must not be re-punctuated on its way out.
  if (!HAS_SCORE.test(text)) return text;

  // Cutting sentence by sentence is what lets a sentence that held nothing but
  // a score disappear whole. Removing the clause alone would leave its full
  // stop behind to wash up against the previous sentence as "building..".
  const sentences = text.match(SENTENCES) ?? [text];

  return sentences
    .map((sentence) =>
      sentence
        .replace(SCORE_CLAUSE, "")
        // The cut leaves the space that preceded it against the terminator.
        .replace(/\s+([.,;!?])/g, "$1"),
    )
    .filter((sentence) => !PUNCTUATION_ONLY.test(sentence))
    .join("")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}
