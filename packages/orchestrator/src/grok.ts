import { httpFetch, requireEnv } from "./runtime";

const GROK_ENDPOINT = "https://api.x.ai/v1/chat/completions";
const GROK_MODEL = "grok-4.20";
const MAX_ATTEMPTS = 2;

export interface GrokJsonCall {
  /** short label used in error messages */
  label: string;
  system: string;
  user: string;
  temperature: number;
}

interface ChatCompletionShape {
  choices?: Array<{ message?: { content?: unknown } }>;
  error?: unknown;
}

/**
 * Grok returns valid JSON under response_format, but occasionally wraps it in a
 * markdown fence or adds a leading sentence. Strip both before parsing.
 */
export function extractJsonObject(raw: string): unknown {
  let text = raw.trim();

  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  if (fenced && fenced[1]) text = fenced[1].trim();

  try {
    return JSON.parse(text);
  } catch {
    // fall through to brace scanning
  }

  const start = text.indexOf("{");
  if (start === -1) throw new Error("no JSON object found in response");

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return JSON.parse(text.slice(start, i + 1));
    }
  }

  throw new Error("unterminated JSON object in response");
}

export async function callGrokJson(call: GrokJsonCall): Promise<unknown> {
  const apiKey = requireEnv("XAI_API_KEY");
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90_000);
    try {
      const response = await httpFetch(GROK_ENDPOINT, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: GROK_MODEL,
          temperature: call.temperature,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: call.system },
            { role: "user", content: call.user },
          ],
        }),
      });

      const body = await response.text();
      if (!response.ok) {
        throw new Error(
          `${response.status} ${response.statusText}: ${body.slice(0, 400)}`,
        );
      }

      const payload = JSON.parse(body) as ChatCompletionShape;
      const content = payload.choices?.[0]?.message?.content;
      if (typeof content !== "string" || content.trim().length === 0) {
        throw new Error("empty completion content");
      }

      return extractJsonObject(content);
    } catch (error) {
      lastError = error;
    } finally {
      clearTimeout(timer);
    }
  }

  const detail = lastError instanceof Error ? lastError.message : String(lastError);
  throw new Error(`Grok call "${call.label}" failed: ${detail}`);
}
