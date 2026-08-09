"use client";

import { useMemo, useState } from "react";
import type { PrototypeArtifact } from "@forge/artifact-schema";

/**
 * The handoff: Forge built the first version — this is where a human takes
 * over. Artifact-appropriate exits only: an editable workspace and a file
 * for software, the raw CAD source for hardware, the film for video runs.
 */

interface HandoffPanelProps {
  name: string;
  prototype?: PrototypeArtifact | null;
  mediaUrl?: string | null;
}

/** Pull the OpenSCAD source out of a dossier document, if there is one. */
function extractScad(html: string): string | null {
  const blocks = [...html.matchAll(/<(?:pre|code)[^>]*>([\s\S]*?)<\/(?:pre|code)>/gi)];
  let best: string | null = null;
  for (const m of blocks) {
    const text = m[1]
      .replace(/<[^>]+>/g, "")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, '"');
    if (/\bmodule\s+\w+\s*\(/.test(text) && (best === null || text.length > best.length)) {
      best = text.trim();
    }
  }
  return best;
}

function download(filename: string, content: string | Blob, type = "text/plain") {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** One-click editable workspace: StackBlitz accepts a plain form POST. */
function openInEditor(name: string, html: string) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = "https://stackblitz.com/run";
  form.target = "_blank";
  const add = (key: string, value: string) => {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = key;
    input.value = value;
    form.appendChild(input);
  };
  add("project[title]", name);
  add("project[description]", "Forged from an idea on X");
  add("project[template]", "html");
  add("project[files][index.html]", html);
  document.body.appendChild(form);
  form.submit();
  form.remove();
}

const pill =
  "inline-flex h-9 items-center rounded-full px-4 text-[14px] font-medium transition-opacity hover:opacity-85";
const ghost =
  "inline-flex h-9 items-center rounded-full border px-4 text-[14px] font-medium transition-colors hover:border-[color:var(--seam-lit)]";

export function HandoffPanel({ name, prototype, mediaUrl }: HandoffPanelProps) {
  const [copied, setCopied] = useState(false);
  const scad = useMemo(
    () => (prototype && prototype.filename.includes("dossier") ? extractScad(prototype.html) : null),
    [prototype],
  );
  if (!prototype && !mediaUrl) return null;

  const stem = (prototype?.filename ?? `${name}.html`).replace(/\.html$/, "");

  async function copySource() {
    if (!prototype) return;
    try {
      await navigator.clipboard.writeText(prototype.html);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard denied — the download path still works.
    }
  }

  return (
    <section className="panel mt-6 p-6" style={{ borderColor: "var(--seam)" }}>
      <h2 className="text-[17px] font-medium" style={{ color: "var(--ink)" }}>
        Take it from here
      </h2>
      <p className="mt-1.5 text-[14px] leading-relaxed" style={{ color: "var(--ink-dim)" }}>
        Forge built the first version. Continue it yourself — the artifact is
        yours.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {prototype && !scad ? (
          <button
            type="button"
            onClick={() => openInEditor(name, prototype.html)}
            className={pill}
            style={{ background: "var(--ink)", color: "#0a0a0a" }}
          >
            Open in editor
          </button>
        ) : null}
        {scad ? (
          <button
            type="button"
            onClick={() => download(`${stem}.scad`, scad)}
            className={pill}
            style={{ background: "var(--ink)", color: "#0a0a0a" }}
          >
            Download OpenSCAD
          </button>
        ) : null}
        {prototype ? (
          <>
            <button
              type="button"
              onClick={() => download(prototype.filename, prototype.html, "text/html")}
              className={ghost}
              style={{ borderColor: "var(--line)", color: "var(--ink)" }}
            >
              Download {scad ? "dossier" : "HTML"}
            </button>
            <button
              type="button"
              onClick={copySource}
              className={ghost}
              style={{ borderColor: "var(--line)", color: copied ? "var(--ink)" : "var(--ink-dim)" }}
            >
              {copied ? "Copied" : "Copy source"}
            </button>
          </>
        ) : null}
        {mediaUrl ? (
          <a
            href={mediaUrl}
            download
            className={prototype ? ghost : pill}
            style={
              prototype
                ? { borderColor: "var(--line)", color: "var(--ink)" }
                : { background: "var(--ink)", color: "#0a0a0a" }
            }
          >
            Download film
          </a>
        ) : null}
      </div>
    </section>
  );
}
