"use client";

// Compact in-timeline run readout: one progress hairline and the latest line
// off the pipeline. The full console lives on the standalone surface.

import { useEffect, useState } from "react";
import { STAGE_ORDER } from "@/components/stages";
import type { ForgeRunState } from "@/components/useForgeRun";
import { X } from "./x-data";

interface RunStripProps {
  state: ForgeRunState;
  error?: string | null;
}

function elapsedLabel(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return mins > 0
    ? `T+${mins}:${String(secs).padStart(2, "0")}`
    : `T+${String(secs).padStart(2, "0")}s`;
}

export function RunStrip({ state, error }: RunStripProps) {
  const [now, setNow] = useState(() => Date.now());
  const running = state.phase === "running" && !error;

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  const done = STAGE_ORDER.filter((id) => state.stages[id] === "complete").length;
  const active = STAGE_ORDER.some((id) => state.stages[id] === "active") ? 0.5 : 0;
  const progress = error
    ? 1
    : Math.min(1, (done + active) / STAGE_ORDER.length);

  const seconds = state.startedAt
    ? Math.max(0, Math.round((now - state.startedAt) / 1000))
    : 0;
  const latest = error ?? state.feed[state.feed.length - 1]?.message ?? "Starting the forge…";

  return (
    // 68px = the row's 16px gutter + the 40px avatar column + its 12px gap, so
    // the strip starts on the same rail as the post body above it.
    <div className="pb-3 pl-[68px] pr-4">
      <div
        className="h-[2px] w-full overflow-hidden rounded-full"
        style={{ background: X.border }}
      >
        <div
          className="h-full rounded-full transition-[width] duration-500 ease-out"
          style={{
            width: `${Math.round(progress * 100)}%`,
            background: error ? X.danger : X.blue,
          }}
        />
      </div>
      <p className="mt-2 flex items-baseline gap-2 text-[13px] leading-4">
        <span
          className="shrink-0 tabular-nums"
          style={{ fontFamily: X.mono, color: error ? X.danger : X.blue }}
        >
          {elapsedLabel(seconds)}
        </span>
        <span className="min-w-0" style={{ color: error ? X.danger : X.dim }}>
          {latest}
        </span>
      </p>
    </div>
  );
}
