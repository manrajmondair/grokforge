import type {
  BuildSpec,
  DemandSignal,
  IdeaExtraction,
  ValidationReport,
  XPost,
} from "@forge/artifact-schema";

type Bag = Record<string, unknown>;

export function asBag(value: unknown): Bag {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Bag)
    : {};
}

export function asText(value: unknown, fallback: string): string {
  if (typeof value === "string" && value.trim().length > 0) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return fallback;
}

export function asTextList(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    const text =
      typeof item === "string"
        ? item.trim()
        : asText(asBag(item)["text"] ?? asBag(item)["value"], "");
    if (text.length > 0 && !out.includes(text)) out.push(text);
    if (out.length >= limit) break;
  }
  return out;
}

export function clampScore(value: unknown, fallback: number): number {
  const num =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number.parseFloat(value)
        : Number.NaN;
  if (!Number.isFinite(num)) return fallback;
  // Occasionally a fractional 0-1 confidence comes back instead of 0-100.
  const scaled = num > 0 && num < 1 ? num * 100 : num;
  return Math.round(Math.min(100, Math.max(0, scaled)));
}

function asBool(value: unknown, fallback: boolean): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const lower = value.trim().toLowerCase();
    if (lower === "true" || lower === "yes") return true;
    if (lower === "false" || lower === "no") return false;
  }
  return fallback;
}

const CATEGORIES: ReadonlyArray<IdeaExtraction["category"]> = [
  "software",
  "hardware",
  "service",
  "other",
];

export function normalizeExtraction(raw: unknown, post: XPost): IdeaExtraction {
  const bag = asBag(raw);
  const category = asText(bag["category"], "other").toLowerCase();
  const fallbackIdea = post.text.split("\n")[0]?.slice(0, 160) ?? "Unstated idea";

  let queries = asTextList(bag["searchQueries"] ?? bag["search_queries"], 4);
  if (queries.length === 0) {
    queries = [post.text.split(/\s+/).slice(0, 6).join(" ")].filter(
      (q) => q.length > 0,
    );
  }

  return {
    idea: asText(bag["idea"], fallbackIdea),
    problem: asText(bag["problem"], "Problem not stated explicitly in the post."),
    targetUser: asText(bag["targetUser"] ?? bag["target_user"], "General users"),
    category: (CATEGORIES as readonly string[]).includes(category)
      ? (category as IdeaExtraction["category"])
      : "other",
    searchQueries: queries.slice(0, 4),
  };
}

const VERDICTS: ReadonlyArray<ValidationReport["verdict"]> = [
  "build",
  "risky",
  "skip",
];

export function normalizeValidation(
  raw: unknown,
  signals: DemandSignal[],
): ValidationReport {
  const bag = asBag(raw);
  const demand = asBag(bag["demand"]);
  const feasibility = asBag(bag["feasibility"]);

  const demandScore = clampScore(demand["score"], signals.length > 0 ? 50 : 25);
  const feasibilityScore = clampScore(feasibility["score"], 50);
  const composite = clampScore(
    bag["score"],
    Math.round((demandScore + feasibilityScore) / 2),
  );

  const rawVerdict = asText(bag["verdict"], "").toLowerCase();
  const verdict: ValidationReport["verdict"] = (
    VERDICTS as readonly string[]
  ).includes(rawVerdict)
    ? (rawVerdict as ValidationReport["verdict"])
    : composite >= 65
      ? "build"
      : composite >= 40
        ? "risky"
        : "skip";

  const risks = asTextList(bag["risks"], 6);

  return {
    verdict,
    score: composite,
    demand: {
      score: demandScore,
      summary: asText(
        demand["summary"],
        signals.length > 0
          ? `${signals.length} related posts surfaced, but the pull is not clearly quantified.`
          : "No supporting posts surfaced in recent search.",
      ),
      signals,
    },
    feasibility: {
      score: feasibilityScore,
      summary: asText(feasibility["summary"], "Scope not clearly assessed."),
      weekendBuildable: asBool(
        feasibility["weekendBuildable"] ?? feasibility["weekend_buildable"],
        feasibilityScore >= 60,
      ),
    },
    risks: risks.length > 0 ? risks : ["Demand evidence is thin and unverified."],
    mvpRecommendation: asText(
      bag["mvpRecommendation"] ?? bag["mvp_recommendation"],
      "Ship the single highest-value screen and validate with real users before expanding.",
    ),
  };
}

export function normalizeSpec(raw: unknown, extraction: IdeaExtraction): BuildSpec {
  const bag = asBag(raw);
  const features = asTextList(bag["coreFeatures"] ?? bag["core_features"], 6);

  return {
    name: asText(bag["name"], "Untitled Prototype"),
    tagline: asText(bag["tagline"], extraction.idea),
    coreFeatures:
      features.length > 0 ? features : [extraction.idea, extraction.problem],
    uiDescription: asText(
      bag["uiDescription"] ?? bag["ui_description"],
      `Single page. Header with the product name and tagline, one primary workspace panel that demonstrates: ${extraction.idea}. Sidebar lists sample records; selecting one fills a detail pane.`,
    ),
    sampleData: asText(
      bag["sampleData"] ?? bag["sample_data"],
      `Six representative records for ${extraction.targetUser}, each with a title, status, timestamp, and one numeric metric.`,
    ),
    styleDirection: asText(
      bag["styleDirection"] ?? bag["style_direction"],
      "Dark neutral background, single accent color, system sans-serif, generous spacing, no decorative imagery.",
    ),
  };
}
