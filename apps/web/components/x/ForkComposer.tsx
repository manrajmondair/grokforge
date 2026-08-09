"use client";

// "Fork this build" — the same composer shape X uses for a reply, addressed at a
// build instead of a person. What the user types is the diff: one instruction
// the forge re-runs the build against.

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ViewerAvatar } from "./bits";
import { X } from "./x-data";

/**
 * Enough to be an instruction, and no longer than the post it reads as. Both
 * bounds are the fork route's — it rejects outside them, so the field never lets
 * a user compose something the forge will refuse.
 */
const MIN_INSTRUCTION = 3;
const MAX_INSTRUCTION = 280;

interface ForkComposerProps {
  /** the build being forked, named in the header */
  name: string;
  /** prefill for the field — a community request arriving as an instruction */
  seed?: string;
  /** changing this refocuses the field — the FORK chip re-aims an open composer */
  focusKey: number;
  busy: boolean;
  onSubmit: (instruction: string) => void;
  onCancel: () => void;
}

export function ForkComposer({
  name,
  seed = "",
  focusKey,
  busy,
  onSubmit,
  onCancel,
}: ForkComposerProps) {
  const [text, setText] = useState("");
  const field = useRef<HTMLTextAreaElement | null>(null);
  const ready = text.trim().length >= MIN_INSTRUCTION && !busy;

  useEffect(() => {
    // Only a seeded open writes the field; a fork opened from the chip leaves
    // whatever was already typed alone.
    if (seed) setText(seed.slice(0, MAX_INSTRUCTION));
    field.current?.focus({ preventScroll: true });
  }, [focusKey, seed]);

  function submit() {
    if (!ready) return;
    onSubmit(text.trim());
    setText("");
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onCancel();
      return;
    }
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  }

  return (
    // 68px = the row's 16px gutter + the 40px avatar column + its 12px gap, so
    // the composer starts on the same rail as the thread body above it.
    <div className="pb-3 pl-[68px] pr-4">
      <div
        className="rounded-2xl border px-3 py-2.5"
        style={{ borderColor: X.border, background: X.card }}
      >
        <p className="text-[15px] font-bold leading-5" style={{ color: X.ink }}>
          Fork this build
        </p>
        <p className="mt-0.5 text-[13px] leading-4" style={{ color: X.dim }}>
          Grok Forge rebuilds {name} with your change.
        </p>

        <div className="mt-2.5 flex gap-3">
          <ViewerAvatar size={32} />
          <div className="min-w-0 flex-1">
            <textarea
              ref={field}
              rows={2}
              value={text}
              spellCheck={false}
              maxLength={MAX_INSTRUCTION}
              disabled={busy}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Make it under $30…"
              className="w-full resize-none bg-transparent text-[15px] leading-5 outline-none placeholder:text-[#71767b] disabled:opacity-60"
              style={{ color: X.ink }}
            />

            <div className="mt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="h-8 rounded-full px-3 text-[13px] font-bold transition-colors hover:bg-[rgba(231,233,234,0.1)]"
                style={{ color: X.dim }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!ready}
                onClick={submit}
                className="h-8 rounded-full px-4 text-[13px] font-bold transition-opacity enabled:hover:opacity-90 disabled:cursor-default disabled:opacity-50"
                style={{ background: X.blue, color: X.white }}
              >
                {busy ? "Forking…" : "Fork"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
