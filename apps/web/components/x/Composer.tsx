"use client";

// The @grokforge moment: an inline reply composer. The submit button uses
// xAI orange instead of X blue.

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ViewerAvatar } from "./bits";
import { GROKFORGE, X } from "./x-data";

interface ComposerProps {
  replyingTo: string;
  onSubmit: (replay: boolean) => void;
  onCancel: () => void;
  busy: boolean;
}

export function Composer({ replyingTo, onSubmit, onCancel, busy }: ComposerProps) {
  const [text, setText] = useState("");
  const field = useRef<HTMLTextAreaElement | null>(null);
  const ready = text.trim().length > 0 && !busy;

  useEffect(() => {
    field.current?.focus({ preventScroll: true });
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onCancel();
      return;
    }
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (ready) onSubmit(false);
    }
  }

  return (
    <div className="relative px-4 pb-3">
      <span
        aria-hidden
        className="absolute left-[35px] top-0 h-7 w-[2px] rounded-full"
        style={{ background: X.border }}
      />
      <p className="pb-2 pl-[52px] text-[15px] leading-5" style={{ color: X.dim }}>
        Replying to{" "}
        <span style={{ color: X.blue }}>@{replyingTo}</span>
      </p>

      <div className="flex gap-3">
        <ViewerAvatar />
        <div className="min-w-0 flex-1">
          <div
            className="flex flex-wrap items-start gap-x-1.5 rounded-2xl border px-3 py-2 transition-colors focus-within:border-[#ff6b35] focus-within:ring-1 focus-within:ring-[#ff6b35]"
            style={{ borderColor: X.border }}
          >
            <span className="text-[17px] leading-6" style={{ color: X.xaiOrange }}>
              @{GROKFORGE.handle}
            </span>
            <textarea
              ref={field}
              rows={1}
              value={text}
              spellCheck={false}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Post your reply"
              className="min-w-[180px] flex-1 resize-none bg-transparent text-[17px] leading-6 outline-none"
              style={{ color: X.ink }}
            />
          </div>

          <div className="mt-3 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="h-9 rounded-full px-4 text-[15px] font-bold transition-colors hover:bg-[rgba(231,233,234,0.1)]"
              style={{ color: X.dim }}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!ready}
              onClick={(event) => onSubmit(event.shiftKey)}
              className="h-9 rounded-full px-4 text-[15px] font-bold transition-opacity enabled:hover:opacity-90 disabled:cursor-default disabled:opacity-50"
              style={{ background: X.xaiOrange, color: X.white }}
            >
              Reply
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
