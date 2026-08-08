import type { StageId } from "@forge/artifact-schema";

export type RunStageId = Exclude<StageId, "done" | "error">;

export type StageState = "pending" | "active" | "complete";

export interface StageMeta {
  id: RunStageId;
  code: string;
  title: string;
  blurb: string;
}

export const STAGES: StageMeta[] = [
  {
    id: "fetch_post",
    code: "01",
    title: "Fetch post",
    blurb: "Pull the source post and its engagement telemetry from X.",
  },
  {
    id: "extract_idea",
    code: "02",
    title: "Extract idea",
    blurb: "Reduce the post to a problem, a target user, and search queries.",
  },
  {
    id: "search_demand",
    code: "03",
    title: "Search demand",
    blurb: "Hunt X for other people asking for the same thing.",
  },
  {
    id: "validate",
    code: "04",
    title: "Validate",
    blurb: "Score demand and feasibility, name the risks, call the verdict.",
  },
  {
    id: "build_spec",
    code: "05",
    title: "Build spec",
    blurb: "Turn the surviving idea into an exact build instruction.",
  },
  {
    id: "generate_prototype",
    code: "06",
    title: "Generate prototype",
    blurb: "Compile a single-file, self-contained working prototype.",
  },
  {
    id: "draft_reply",
    code: "07",
    title: "Draft reply",
    blurb: "Write the reply that ships it back to the original poster.",
  },
];

export const STAGE_ORDER: RunStageId[] = STAGES.map((s) => s.id);

export function isRunStage(id: StageId): id is RunStageId {
  return id !== "done" && id !== "error";
}
