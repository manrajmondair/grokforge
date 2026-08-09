/**
 * Regenerate the prototype HTML for captured forge runs against the current
 * builders prompt, without touching anything else the run recorded.
 *
 * A capture is a JSONL stream of ForgeEvents. The prototype rides two of them:
 * the `generate_prototype` complete event (`data` is the PrototypeArtifact) and
 * the `done` event (`data.prototype`). Both are patched with the freshly
 * generated artifact; every other event, and every other field inside those two
 * events, is copied through byte-for-byte. Specs, verdicts, heroes and replies
 * are inputs here, never outputs.
 *
 * Generation goes through the real pipeline — `generatePrototype` from the
 * builders package — so the output is exactly what a live run would have
 * produced. Run it under the repo's TypeScript loader:
 *
 *   node --experimental-strip-types --import tests/register.mjs \
 *     scripts/reforge.mjs --all --concurrency 3
 *
 * Usage:
 *   reforge.mjs <slug…>            regenerate the named captures
 *   reforge.mjs --all              every capture that carries a prototype
 *   --concurrency <n>              parallel generations (default 3)
 *   --captures <dir> --out <dir>   override the default locations
 */

import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { generatePrototype, GrokError } from "../packages/builders/src/index.ts";

/**
 * Captures live outside the repo by default. Point FORGE_CAPTURES at wherever
 * yours are, or pass --captures / --out.
 */
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SCRATCH = process.env.FORGE_CAPTURES || join(REPO_ROOT, ".captures");

const DEFAULT_CAPTURES = SCRATCH;
const DEFAULT_OUT = join(SCRATCH, "reforged");

/** One extra attempt, and only when the pipeline itself threw. */
const MAX_ATTEMPTS = 2;

// ---------------------------------------------------------------- arguments

function parseArgs(argv) {
  const slugs = [];
  let all = false;
  let concurrency = 3;
  let captures = DEFAULT_CAPTURES;
  let out = DEFAULT_OUT;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--all") all = true;
    else if (arg === "--concurrency") concurrency = Number(argv[++i]);
    else if (arg === "--captures") captures = argv[++i];
    else if (arg === "--out") out = argv[++i];
    else if (arg.startsWith("-")) throw new Error(`unknown flag: ${arg}`);
    else slugs.push(arg);
  }

  if (!Number.isInteger(concurrency) || concurrency < 1) {
    throw new Error("--concurrency must be a positive integer");
  }
  if (!all && slugs.length === 0) {
    throw new Error("name at least one slug, or pass --all");
  }
  return { slugs, all, concurrency, captures, out };
}

// ------------------------------------------------------------------ capture

function capturePath(dir, slug) {
  return join(dir, `cap-${slug}.jsonl`);
}

/**
 * Parse a capture into its lines and the two indices that carry the prototype.
 * Lines are kept as raw text so untouched events round-trip unchanged — only
 * the two patched lines are ever re-serialized.
 */
function readCapture(dir, slug) {
  const raw = readFileSync(capturePath(dir, slug), "utf8");
  const trailingNewline = raw.endsWith("\n");
  const lines = raw.split("\n");
  if (trailingNewline) lines.pop();

  const events = lines.map((line, i) => {
    try {
      return JSON.parse(line);
    } catch (err) {
      throw new Error(`${slug}: line ${i + 1} is not JSON: ${err.message}`);
    }
  });

  const protoIndex = events.findIndex(
    (e) => e.stage === "generate_prototype" && e.status === "complete" && e.data?.html,
  );
  const doneIndex = events.findIndex((e) => e.stage === "done" && e.data?.prototype);
  const specEvent = events.find((e) => e.stage === "build_spec" && e.status === "complete");

  return { lines, events, protoIndex, doneIndex, spec: specEvent?.data, trailingNewline };
}

/** Every capture in `dir` that actually recorded a prototype. */
function discoverSlugs(dir) {
  return readdirSync(dir)
    .filter((f) => /^cap-.+\.jsonl$/.test(f))
    .map((f) => f.slice(4, -6))
    .filter((slug) => {
      try {
        const cap = readCapture(dir, slug);
        return cap.protoIndex !== -1 && cap.doneIndex !== -1 && Boolean(cap.spec);
      } catch {
        return false;
      }
    })
    .sort();
}

// ------------------------------------------------------------ verification

/**
 * `xmlns` values are namespace identifiers, not fetches — an inline <svg
 * xmlns="http://www.w3.org/2000/svg"> makes no request. Drop them before
 * looking for real network references so the check has no false positives.
 */
function withoutNamespaces(html) {
  return html.replace(/\sxmlns(?::[a-z0-9-]+)?\s*=\s*(?:"[^"]*"|'[^']*')/gi, "");
}

const NETWORK_PATTERNS = [
  [/https?:\/\//i, "absolute http(s) URL"],
  [/(?:src|href)\s*=\s*["']?\/\//i, "protocol-relative src/href"],
  [/url\(\s*["']?(?:https?:)?\/\//i, "url() pointing off-document"],
  [/@import\s+(?:url\()?\s*["']?(?:https?:)?\/\//i, "@import of a remote sheet"],
  [/\bfetch\s*\(/, "fetch() call"],
  [/\bXMLHttpRequest\b/, "XMLHttpRequest"],
  [/\bnew\s+WebSocket\b/, "WebSocket"],
  [/\bnew\s+EventSource\b/, "EventSource"],
];

/** The gate every regenerated document passes before it may be written back. */
function verify(html) {
  const problems = [];

  if (!/^<!doctype\s+html>/i.test(html)) problems.push("does not start with <!doctype html>");
  if (!/<\/html>$/i.test(html.trimEnd())) problems.push("does not end with </html>");

  const scanned = withoutNamespaces(html);
  for (const [pattern, label] of NETWORK_PATTERNS) {
    const hit = pattern.exec(scanned);
    if (hit) problems.push(`external reference — ${label}: ${JSON.stringify(hit[0])}`);
  }

  return problems;
}

// ----------------------------------------------------------------- patching

/**
 * Rewrite the "(49,727 bytes)" figure a stage message quotes, using the same
 * formula the forge route uses when it writes that message in the first place.
 */
function restateSize(message, html) {
  if (typeof message !== "string") return message;
  return message.replace(/\(([\d,]+) bytes\)/, `(${html.length.toLocaleString()} bytes)`);
}

/** Patch both event sites and hand back the new capture text. */
function patchCapture(cap, prototype) {
  const lines = cap.lines.slice();

  const protoEvent = cap.events[cap.protoIndex];
  const oldFilename = protoEvent.data.filename;
  const patchedProto = {
    ...protoEvent,
    message: restateSize(
      typeof protoEvent.message === "string" && oldFilename !== prototype.filename
        ? protoEvent.message.split(oldFilename).join(prototype.filename)
        : protoEvent.message,
      prototype.html,
    ),
    data: { ...protoEvent.data, html: prototype.html, filename: prototype.filename },
  };
  lines[cap.protoIndex] = JSON.stringify(patchedProto);

  const doneEvent = cap.events[cap.doneIndex];
  const patchedDone = {
    ...doneEvent,
    message: restateSize(doneEvent.message, prototype.html),
    data: {
      ...doneEvent.data,
      prototype: { ...doneEvent.data.prototype, html: prototype.html, filename: prototype.filename },
    },
  };
  lines[cap.doneIndex] = JSON.stringify(patchedDone);

  // Any other event that happens to quote a size gets the same correction.
  for (let i = 0; i < cap.events.length; i++) {
    if (i === cap.protoIndex || i === cap.doneIndex) continue;
    const event = cap.events[i];
    if (typeof event.message !== "string" || !/\([\d,]+ bytes\)/.test(event.message)) continue;
    lines[i] = JSON.stringify({ ...event, message: restateSize(event.message, prototype.html) });
  }

  return lines.join("\n") + (cap.trailingNewline ? "\n" : "");
}

// ------------------------------------------------------------------ running

async function reforge(slug, options) {
  const cap = readCapture(options.captures, slug);

  if (cap.protoIndex === -1) throw new Error("no generate_prototype complete event with a prototype");
  if (cap.doneIndex === -1) throw new Error("no done event carrying data.prototype");
  if (!cap.spec) throw new Error("no build_spec complete event carrying a spec");

  const before = cap.events[cap.protoIndex].data.html.length;

  let prototype;
  let retries = 0;
  for (let attempt = 1; ; attempt++) {
    try {
      prototype = await generatePrototype(cap.spec);
      break;
    } catch (err) {
      // Only the pipeline's own failure mode earns another shot.
      if (!(err instanceof GrokError) || attempt >= MAX_ATTEMPTS) throw err;
      retries++;
      console.error(`[${slug}] attempt ${attempt} failed (${err.message}); retrying`);
    }
  }

  const problems = verify(prototype.html);
  if (problems.length > 0) {
    throw new Error(`verification failed: ${problems.join("; ")}`);
  }

  mkdirSync(options.out, { recursive: true });
  writeFileSync(capturePath(options.out, slug), patchCapture(cap, prototype), "utf8");

  return { slug, before, after: prototype.html.length, filename: prototype.filename, retries };
}

/** Fixed-size worker pool over the slug list. */
async function runPool(slugs, options) {
  const results = [];
  const queue = slugs.slice();

  async function worker() {
    for (;;) {
      const slug = queue.shift();
      if (slug === undefined) return;
      const started = Date.now();
      try {
        const result = await reforge(slug, options);
        const seconds = Math.round((Date.now() - started) / 1000);
        console.log(
          `[${slug}] ok — ${result.filename} ${result.before.toLocaleString()} -> ` +
            `${result.after.toLocaleString()} chars in ${seconds}s` +
            (result.retries ? ` (${result.retries} retry)` : ""),
        );
        results.push(result);
      } catch (err) {
        console.error(`[${slug}] FAILED — ${err.message}`);
        results.push({ slug, error: err.message });
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(options.concurrency, slugs.length) }, worker),
  );
  return results;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));

  if (!process.env.XAI_API_KEY) {
    throw new Error("XAI_API_KEY is not set — export it from .env before running");
  }

  const slugs = options.all ? discoverSlugs(options.captures) : options.slugs;
  console.log(`reforging ${slugs.length} capture(s) at concurrency ${options.concurrency}`);

  const results = await runPool(slugs, options);

  const ok = results.filter((r) => !r.error).sort((a, b) => slugs.indexOf(a.slug) - slugs.indexOf(b.slug));
  const failed = results.filter((r) => r.error);

  console.log("\nslug\tfilename\told\tnew\tretries");
  for (const r of ok) {
    console.log(`${r.slug}\t${r.filename}\t${r.before}\t${r.after}\t${r.retries}`);
  }
  for (const r of failed) console.log(`${r.slug}\tFAILED\t${r.error}`);

  console.log(`\nwrote ${ok.length} capture(s) to ${options.out}`);
  if (failed.length > 0) process.exitCode = 1;
}

await main();
