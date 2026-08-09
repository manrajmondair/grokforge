"use client";

// The @grokforge moment: an inline reply composer, pre-addressed to the bot the
// way a user would address @grok.

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ViewerAvatar } from "./bits";
import { GROKFORGE, X } from "./x-data";

interface ComposerProps {
  /** handle of the post being replied to, for X's "Replying to" line */
  replyingTo: string;
  /** shift-submit asks for the captured stream instead of a live call */
  onSubmit: (replay: boolean) => void;
  onCancel: () => void;
  busy: boolean;
}

export function Composer({ replyingTo, onSubmit, onCancel, busy }: ComposerProps) {
  const [text, setText] = useState("");
  const field = useRef<HTMLTextAreaElement | null>(null);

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
      onSubmit(false);
    }
  }

  return (
    <div className="px-4 pb-3">
      <p className="pb-2 pl-[52px] text-[15px] leading-5" style={{ color: X.dim }}>
        Replying to{" "}
        <span style={{ color: X.blue }}>@{replyingTo}</span>
      </p>

      <div className="flex gap-3">
        <ViewerAvatar />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start gap-x-1.5">
            <span className="text-[17px] leading-6" style={{ color: X.blue }}>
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
              disabled={busy}
              onClick={(event) => onSubmit(event.shiftKey)}
              className="h-9 rounded-full px-4 text-[15px] font-bold transition-opacity hover:opacity-90 disabled:opacity-50"
              style={{ background: X.blue, color: "#ffffff" }}
            >
              Reply
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
