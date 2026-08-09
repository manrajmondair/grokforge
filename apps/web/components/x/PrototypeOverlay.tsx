"use client";

// Full-screen prototype viewer with xAI-styled chrome.

import { useEffect, useMemo } from "react";
import { withPrototypeRuntime } from "@/lib/proto-runtime";
import { IconClose } from "./icons";
import { X } from "./x-data";

interface PrototypeOverlayProps {
  name: string;
  tagline: string;
  html: string;
  onClose: () => void;
}

export default function PrototypeOverlay({
  name,
  tagline,
  html,
  onClose,
}: PrototypeOverlayProps) {
  const doc = useMemo(() => withPrototypeRuntime(html), [html]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={name}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-8"
      style={{ background: "rgba(0,0,0,0.88)", fontFamily: X.font }}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="flex h-[86vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl"
        style={{
          border: `1px solid ${X.xaiOrange}20`,
          background: X.ground,
          boxShadow: `0 0 40px rgba(255,107,53,0.06)`,
        }}
      >
        <div
          className="flex shrink-0 items-center justify-between gap-4 px-4 py-3"
          style={{ borderBottom: `1px solid ${X.xaiOrange}15` }}
        >
          <div className="min-w-0">
            <p className="truncate text-[17px] font-bold" style={{ color: X.ink }}>
              {name}
            </p>
            <p className="truncate text-[13px]" style={{ color: X.dim }}>
              {tagline}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close prototype"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[rgba(231,233,234,0.1)]"
            style={{ color: X.ink }}
          >
            <IconClose />
          </button>
        </div>

        <div className="min-h-0 flex-1">
          <iframe
            srcDoc={doc}
            sandbox="allow-scripts"
            className="h-full w-full bg-white"
            title={name}
          />
        </div>
      </div>
    </div>
  );
}
