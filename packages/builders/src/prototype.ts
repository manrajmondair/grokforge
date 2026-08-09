import type { BuildSpec, PrototypeArtifact } from "@forge/artifact-schema";
import { grokChat, GrokError, type ChatMessage } from "./grok";
import { extractDocument, stripExternalRequests, toFilename } from "./html";

const MAX_TOKENS = 32000;
const TEMPERATURE = 0.8;

const SYSTEM_PROMPT = `You are a senior product engineer and designer who ships single-file web prototypes good enough to put on a launch page.

You output ONE complete HTML document and nothing else.

HARD REQUIREMENTS
- Your first characters are exactly "<!doctype html>". Your last characters are exactly "</html>".
- No markdown code fences. No commentary before or after. No explanation. The response is the file.
- Everything inline: one <style> block, one <script> block. No build step, no modules, no imports.
- ZERO network requests. No CDN scripts, no Google Fonts or any @font-face from a URL, no remote images, no fetch/XHR/WebSocket calls, no external stylesheets. Draw every icon, logo, and graphic as inline SVG or pure CSS.
- Use a system font stack only: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif. System monospace is allowed for numeric or code-like values.
- The file is rendered inside a sandboxed iframe srcdoc, so it must work standalone with no parent page. Never rely on localStorage or sessionStorage persisting anything — hold all state in JavaScript variables. No top-level navigation.
- Responsive down to 360px wide. Touch targets at least 40px. No horizontal page scroll.
- Vanilla JS only, no frameworks. Keep it under roughly 900 lines.
- NO utility-class CSS frameworks of any kind. Never write Tailwind-style classes (flex, px-4, bg-slate-100, text-xl, …) — there is no runtime to resolve them. Write your own semantic class names and hand-author every rule in the <style> block. If a class is not defined in your <style>, it must not appear in your markup.

STRUCTURE
- Open with a hero/header section that establishes the product before any UI: the product name set as a WORDMARK — the largest type on the page, tight tracking, real weight, optionally paired with a small inline-SVG mark you draw yourself — with the tagline directly beneath it in a dimmer, lighter, smaller style. Give the hero real vertical breathing room. It should read as a brand moment, not a page title.
- Then the working product surface, then a footer.
- The footer is visible and contains, verbatim, the line: Forged from an idea on X

PALETTE
- Derive a coherent palette of 2-3 colors from the stated visual direction and use ONLY those plus neutrals. One background family, one accent used sparingly for the primary action and active state, at most one secondary/support hue for status.
- Define every color as a CSS custom property in :root and reference the variables everywhere. No stray one-off hex values scattered through the styles.
- Layer surfaces by lightness rather than by heavy borders. Borders are hairlines at low opacity.

INTERACTIVITY — this is what separates a prototype from a screenshot
- Embed the provided sample data as a JavaScript array/object literal at the top of the script and render every list, card, row, and metric from it. Never hardcode in the markup anything that should come from the data.
- Wire real behavior to that data: filters and tabs actually narrow the rendered set, search matches as you type, sorting reorders, forms validate and append a new record that appears immediately, toggles and selections flip visible state, counts and totals recompute from the current view.
- Every interactive control must produce a visible state change. Nothing is decorative and nothing is dead.
- Where an action would hit a server, fake the latency with setTimeout and show a real pending state resolving into a success state.

STATES AND POLISH
- Polished empty states: when a filter or search returns nothing, render a composed empty state — a small drawn glyph, a clear line of copy naming what is missing, and a button that clears the filter. Never an empty container and never the word "None".
- Hover states on every clickable element, plus visible :focus-visible rings for keyboard users, and clear active/selected styling.
- Cards and panels use a border-radius of at least 16px; buttons and inputs are consistently rounded across the whole page.
- Generous whitespace: real section padding, comfortable line-height, room around the wordmark and between groups. Crowding is the fastest way to look cheap.
- Typographic hierarchy with genuine weight and size contrast. Tabular numbers wherever figures line up in a column.
- Motion is subtle: 120-200ms transitions, no bouncing, and honor prefers-reduced-motion.

NEVER
- No lorem ipsum, and no filler prose of any kind. Every string is specific to this product and consistent with the sample data.
- No placeholder boxes, no gray rectangles standing in for images, no "image here", no "TODO", no dead "#" links that go nowhere visible.
- No generic admin-template chrome bolted on for volume: skip the invented sidebar, the fake user avatar, and the notification bell unless the product genuinely needs them.
- No emoji used as iconography — draw inline SVG instead.

It should look like a real product someone shipped and cared about, not a template, not a wireframe, not a demo.`;

function userPrompt(spec: BuildSpec): string {
  return [
    `Build the prototype for this product.`,
    ``,
    `NAME: ${spec.name}`,
    `TAGLINE: ${spec.tagline}`,
    ``,
    `CORE FEATURES (each must be demonstrably usable in the prototype):`,
    ...spec.coreFeatures.map((f, i) => `${i + 1}. ${f}`),
    ``,
    `UI AND BEHAVIOR:`,
    spec.uiDescription,
    ``,
    `SAMPLE DATA TO EMBED (convert into JS literals, keep the specifics, add more rows of the same shape if the UI needs volume to feel real):`,
    spec.sampleData,
    ``,
    `VISUAL DIRECTION:`,
    spec.styleDirection,
    ``,
    `Return the complete HTML document only.`,
  ].join("\n");
}

const CORRECTION = `That response was not usable as a file. Reply again with ONLY the complete HTML document: begin with <!doctype html>, end with </html>, no code fences, no words before or after, everything inline, no network requests.`;

/**
 * Generate a self-contained interactive prototype from a BuildSpec.
 * One generation pass, with a single corrective retry if the payload cannot be
 * recovered as a standalone document.
 */
export async function generatePrototype(spec: BuildSpec): Promise<PrototypeArtifact> {
  const messages: ChatMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: userPrompt(spec) },
  ];

  let failure = "unknown";

  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await grokChat(messages, {
      maxTokens: MAX_TOKENS,
      temperature: TEMPERATURE,
    });

    const result = extractDocument(raw);
    if (result.ok) {
      return {
        html: stripExternalRequests(result.html),
        filename: toFilename(spec.name),
      };
    }

    failure = result.reason ?? "unusable response";
    messages.push({ role: "assistant", content: raw.slice(0, 2000) });
    messages.push({ role: "user", content: `${CORRECTION}\n\nProblem with the last reply: ${failure}` });
  }

  throw new GrokError(`Prototype generation failed: ${failure}`);
}
