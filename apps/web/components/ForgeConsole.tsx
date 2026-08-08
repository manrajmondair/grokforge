"use client";

import { useCallback } from "react";
import { Intake } from "./Intake";
import { RunningView } from "./RunningView";
import { ResultView } from "./ResultView";
import { useForgeRun } from "./useForgeRun";

export function ForgeConsole() {
  const { state, start, reset } = useForgeRun();

  const submit = useCallback(
    (url: string) => {
      void start(url);
    },
    [start],
  );

  if (state.phase === "idle") return <Intake onSubmit={submit} />;
  if (state.phase === "running") return <RunningView state={state} />;
  return <ResultView state={state} onReset={reset} />;
}
