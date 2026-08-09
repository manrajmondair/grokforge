// Shared contract for Grok Forge. Frozen — coordinate before changing.

// ---------- X data ----------

export interface XPost {
  id: string;
  url: string;
  text: string;
  authorUsername: string;
  authorName: string;
  createdAt: string;
  metrics: {
    likes: number;
    replies: number;
    reposts: number;
    impressions: number;
    bookmarks: number;
  };
}

export interface DemandSignal {
  post: XPost;
  /** why this post counts as evidence, one sentence */
  relevance: string;
}

// ---------- Pipeline stages ----------

export type StageId =
  | "fetch_post"
  | "extract_idea"
  | "search_demand"
  | "validate"
  | "build_spec"
  | "generate_prototype"
  | "draft_reply"
  | "done"
  | "error";

/** SSE event streamed from /api/forge to the UI */
export interface ForgeEvent {
  stage: StageId;
  status: "start" | "progress" | "complete";
  /** human-readable line for the activity feed */
  message: string;
  /** stage-specific payload, present on "complete" */
  data?: unknown;
}

// ---------- Orchestrator outputs ----------

export interface IdeaExtraction {
  /** one-line statement of the idea */
  idea: string;
  /** the underlying user problem it solves */
  problem: string;
  targetUser: string;
  category: "software" | "hardware" | "service" | "other";
  /** which forge capability best serves this request; set by the interpret pass */
  capability?: "software-prototype" | "hardware-dossier" | "imagine-video" | null;
  /** the tagger's explicit instruction text, when the summons carried one */
  instruction?: string | null;
  /** 2-4 X search queries to find demand evidence */
  searchQueries: string[];
}

export interface ValidationReport {
  verdict: "build" | "risky" | "skip";
  /** 0-100 composite */
  score: number;
  demand: {
    score: number; // 0-100
    summary: string;
    signals: DemandSignal[];
  };
  feasibility: {
    score: number; // 0-100
    summary: string;
    weekendBuildable: boolean;
  };
  risks: string[]; // concrete failure modes, ordered by severity
  /** the narrowest version worth building first */
  mvpRecommendation: string;
}

export interface BuildSpec {
  name: string;
  tagline: string;
  /** what the prototype must demonstrate, 3-6 items */
  coreFeatures: string[];
  /** exact UI layout/behavior instructions for the generator */
  uiDescription: string;
  /** realistic sample data the prototype should embed */
  sampleData: string;
  /** visual direction: palette, typography, tone */
  styleDirection: string;
}

// ---------- Builder outputs ----------

export interface PrototypeArtifact {
  /** complete self-contained HTML document (inline CSS/JS, no external deps) */
  html: string;
  /** filename it would ship as */
  filename: string;
}

export interface ReplyDraft {
  /** <=280 chars, links to the prototype, no hashtag spam */
  text: string;
}

export interface HeroImage {
  /** data: URI (image/jpeg) — durable, no external fetch at render time */
  dataUri: string;
}

export interface ForgeRunResult {
  post: XPost;
  extraction: IdeaExtraction;
  validation: ValidationReport;
  spec: BuildSpec | null; // null when verdict === "skip"
  prototype: PrototypeArtifact | null;
  reply: ReplyDraft | null;
  /** product hero shot from Grok Imagine; absent/null when not generated */
  heroImage?: HeroImage | null;
  /** primary media artifact for capabilities whose output is a video */
  media?: { kind: "video"; url: string; durationSec?: number } | null;
}
