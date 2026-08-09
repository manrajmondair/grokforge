// Minimal Grok chat-completions client. No SDK: plain fetch against the
// OpenAI-compatible endpoint at api.x.ai.

declare const process: { env: Record<string, string | undefined> };

const ENDPOINT = "https://api.x.ai/v1/chat/completions";
const MODEL = "grok-4.20";
/** Engineering codegen runs on the dedicated build model. */
export const BUILD_MODEL = "grok-build-0.1";

export type Role = "system" | "user" | "assistant";

export interface ChatMessage {
  role: Role;
  content: string;
}

export interface ChatOptions {
  maxTokens: number;
  temperature: number;
  /** ask the model for a strict JSON object response */
  json?: boolean;
  /** request timeout in ms */
  timeoutMs?: number;
  model?: string;
}

export class GrokError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "GrokError";
    this.status = status;
  }
}

interface CompletionResponse {
  choices?: Array<{ message?: { content?: string | null } | null } | null> | null;
}

function apiKey(): string {
  const key = process.env.XAI_API_KEY;
  if (!key) throw new GrokError("XAI_API_KEY is not set");
  return key;
}

/** 429 and 5xx are worth another attempt; everything else is a hard failure. */
function isTransient(status: number): boolean {
  return status === 429 || status >= 500;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function grokChat(
  messages: ChatMessage[],
  options: ChatOptions,
): Promise<string> {
  const { maxTokens, temperature, json = false, timeoutMs = 240_000, model = MODEL } = options;

  const body: Record<string, unknown> = {
    model,
    messages,
    max_tokens: maxTokens,
    temperature,
  };
  if (json) body.response_format = { type: "json_object" };

  const payload = JSON.stringify(body);
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await sleep(800 * attempt);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey()}`,
        },
        body: payload,
        signal: controller.signal,
      });

      if (!res.ok) {
        const detail = (await res.text()).slice(0, 400);
        const err = new GrokError(
          `Grok request failed (${res.status}): ${detail}`,
          res.status,
        );
        if (isTransient(res.status)) {
          lastError = err;
          continue;
        }
        throw err;
      }

      const parsed = (await res.json()) as CompletionResponse;
      const content = parsed.choices?.[0]?.message?.content;
      if (typeof content !== "string" || content.trim().length === 0) {
        throw new GrokError("Grok returned an empty completion");
      }
      return content;
    } catch (error) {
      if (error instanceof GrokError && error.status !== undefined && !isTransient(error.status)) {
        throw error;
      }
      lastError = error instanceof Error ? error : new Error(String(error));
    } finally {
      clearTimeout(timer);
    }
  }

  throw new GrokError(`Grok request failed after 2 attempts: ${lastError?.message ?? "unknown"}`);
}

/**
 * Models sometimes wrap JSON in markdown fences or trailing prose even in JSON
 * mode, so recover the outermost object before parsing.
 */
export function parseJsonObject<T>(raw: string): T {
  let text = raw.trim();

  const fence = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fence && fence[1]) text = fence[1].trim();

  try {
    return JSON.parse(text) as T;
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(text.slice(start, end + 1)) as T;
    }
    throw new GrokError(`Grok returned unparseable JSON: ${text.slice(0, 200)}`);
  }
}

export async function grokJson<T>(
  messages: ChatMessage[],
  options: Omit<ChatOptions, "json">,
): Promise<T> {
  const raw = await grokChat(messages, { ...options, json: true });
  return parseJsonObject<T>(raw);
}
