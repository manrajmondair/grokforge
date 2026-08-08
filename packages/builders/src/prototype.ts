import type { BuildSpec, PrototypeArtifact } from "@forge/artifact-schema";
import { grokChat, GrokError, type ChatMessage } from "./grok";
import { extractDocument, stripExternalRequests, toFilename } from "./html";

const MAX_TOKENS = 32000;
const TEMPERATURE = 0.8;

const SYSTEM_PROMPT = `You are a senior product engineer who ships polished single-file web prototypes.

You output ONE complete HTML document and nothing else.

HARD REQUIREMENTS
- Your first characters are exactly "<!doctype html>". Your last characters are exactly "</html>".
- No markdown code fences. No commentary before or after. No explanation. The response is the file.
- Everything inline: one <style> block, one <script> block. No build step, no modules, no imports.
- ZERO network requests. No CDN scripts, no Google Fonts or any @font-face from a URL, no remote images, no fetch/XHR/WebSocket calls, no external stylesheets. Use system font stacks. Draw every icon and graphic as inline SVG or CSS.
- The file is rendered inside a sandboxed iframe srcdoc, so it must work standalone with no parent page, no localStorage assumptions, and no top-level navigation.
- Responsive down to 360px wide. Touch targets at least 40px. No horizontal page scroll.
- Vanilla JS only, no frameworks. Keep it under roughly 900 lines.

INTERACTIVITY
- The prototype must actually work, not mock screenshots. Every control does something visible: filters filter, forms validate and append, tabs switch, toggles persist in memory, search narrows the embedded data, buttons produce state changes.
- Embed the provided sample data as a JavaScript array/object literal at the top of the script and render the UI from it. Never hardcode rows in the markup that should come from the data.
- Include empty states, hover and focus styles, and a visible loading or success transition where it makes sense (use setTimeout, never a real request).

CRAFT
- Dark UI. Deep neutral background, layered surfaces, one confident accent color, generous spacing, restrained borders, soft shadows.
- Typographic hierarchy with real weight and size contrast. Numbers tabular where they line up in columns.
- Motion is subtle: 120-200ms transitions, no bouncing, respect prefers-reduced-motion.
- It should look like a real product someone shipped, not a template or a wireframe.`;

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
