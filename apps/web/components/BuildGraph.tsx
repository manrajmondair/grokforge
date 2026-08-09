// The build graph: the provenance DAG for one forge run.
//
// Every artifact a run produces traces back to a single post on X, and this
// draws that lineage as it actually happened — one node per artifact, each
// carrying the real value it holds (the handle, the query count, the idea, the
// verdict word, the spec name, the prototype filename and weight, the reply
// length), never a placeholder and never a score. Artifacts the run never
// produced render dashed and dimmed rather than being hidden, so a `skip`
// verdict reads as a graph that honestly stops at the verdict.
//
// Deliberately hook-free and server-safe: the run page renders it on the
// server, so the node labels ship inside the HTML. Inline SVG rather than
// divs because the edges are the point, and a stored run never re-lays-out.

import type {
  BuildSpec,
  DemandSignal,
  HeroImage,
  IdeaExtraction,
  PrototypeArtifact,
  ReplyDraft,
  ValidationReport,
  XPost,
} from "@forge/artifact-schema";

import { stripScores } from "@/lib/scrub-scores";

/**
 * Everything the graph can read. Deliberately all-optional so a finished
 * `ForgeRunResult`, a live `ForgeRunState` mid-run, and a run loaded from the
 * blob store all satisfy it without a cast. `timings` rides along on the
 * terminal done payload and is not part of the frozen schema, so it is read
 * here rather than assumed.
 */
export interface BuildGraphResult {
  post?: XPost | null;
  extraction?: IdeaExtraction | null;
  validation?: ValidationReport | null;
  spec?: BuildSpec | null;
  prototype?: PrototypeArtifact | null;
  reply?: ReplyDraft | null;
  heroImage?: HeroImage | null;
  signals?: DemandSignal[] | null;
  timings?: Record<string, number> | null;
  totalMs?: number | null;
  shareId?: string | null;
}

const VERDICT_ACCENT: Record<string, string> = {
  build: "var(--go)",
  risky: "var(--hold)",
  skip: "var(--abort)",
};

const VERDICT_WORD: Record<string, string> = {
  build: "Build it",
  risky: "Risky",
  skip: "Skip it",
};

// ---------- geometry ----------

const PAD = 12;
const NW = 144;
const NH = 78;
const GAP = 30;
const COLS = 7;
const W = PAD * 2 + COLS * NW + (COLS - 1) * GAP; // 1212
const MID = 156;
const FAN_PITCH = 92;
const H = 312;

/** Left edge of column `i`. */
function colX(i: number): number {
  return PAD + i * (NW + GAP);
}

/** Top edge of a node whose vertical centre is `cy`. */
function topY(cy: number): number {
  return cy - NH / 2;
}

// Rough character budgets for the node's 120px of usable inner width: the lead
// row is set larger than the two under it, so it fits fewer characters.
const LEAD = 18;
const SUB = 21;
const ROW_BUDGET = [LEAD, SUB, SUB];

// ---------- text ----------

function clean(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function truncate(text: string, max: number): string {
  const t = clean(text);
  if (t.length <= max) return t;
  return `${t.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

/**
 * Greedy word wrap into rows of differing width — the first row is set larger
 * than the ones under it, so a single character budget would not do.
 */
function wrapTo(text: string, budgets: number[]): string[] {
  const words = clean(text).split(" ").filter(Boolean);
  const lines: string[] = [];
  let i = 0;

  for (const budget of budgets) {
    if (i >= words.length) break;
    let line = "";
    while (i < words.length) {
      const word = words[i] as string;
      const next = line ? `${line} ${word}` : word;
      if (next.length > budget) break;
      line = next;
      i += 1;
    }
    if (!line) {
      // A single word wider than the row: cut it rather than overflow.
      line = truncate(words[i] as string, budget);
      i += 1;
    }
    lines.push(line);
  }

  if (i < words.length && lines.length > 0) {
    const last = lines[lines.length - 1] as string;
    const budget = budgets[lines.length - 1] as number;
    lines[lines.length - 1] =
      last.length + 1 > budget
        ? `${last.slice(0, Math.max(1, budget - 1)).trimEnd()}…`
        : `${last}…`;
  }

  return lines;
}

function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

function byteLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb >= 100 ? Math.round(kb) : kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function utf8Bytes(text: string): number {
  try {
    return new TextEncoder().encode(text).length;
  } catch {
    return text.length;
  }
}

/** Decoded size of a base64 data: URI, without decoding it. */
function dataUriBytes(uri: string): number {
  const comma = uri.indexOf(",");
  const payload = comma >= 0 ? uri.slice(comma + 1) : uri;
  const pad = payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((payload.length * 3) / 4) - pad);
}

function durationLabel(ms: number | undefined): string {
  if (typeof ms !== "number" || !Number.isFinite(ms) || ms <= 0) return "";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 10_000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.round(ms / 1000)}s`;
}

/** Stage timings are optional and untyped upstream; take only finite positives. */
function readTimings(result: BuildGraphResult): Record<string, number> {
  const bag = result.timings;
  if (!bag || typeof bag !== "object") return {};
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(bag)) {
    if (typeof value === "number" && Number.isFinite(value) && value > 0) {
      out[key] = value;
    }
  }
  return out;
}

// ---------- model ----------

interface GraphNode {
  key: string;
  code: string;
  label: string;
  rows: string[];
  present: boolean;
  mono?: boolean;
  accent?: string;
  x: number;
  cy: number;
}

interface GraphEdge {
  key: string;
  d: string;
  live: boolean;
  label: string;
  lx: number;
  ly: number;
}

function straightPath(x1: number, y: number, x2: number): string {
  return `M${x1} ${y} H${x2}`;
}

function curvePath(x1: number, y1: number, x2: number, y2: number): string {
  if (y1 === y2) return straightPath(x1, y1, x2);
  const bend = (x2 - x1) * 0.5;
  return `M${x1} ${y1} C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`;
}

function buildNodes(result: BuildGraphResult): GraphNode[] {
  const { post, extraction, validation, spec, prototype, reply, heroImage } = result;
  const skipped = validation?.verdict === "skip";
  const blocked = skipped ? "Verdict stopped here" : "Not produced";

  const queries = extraction?.searchQueries?.length ?? 0;
  const evidence =
    validation?.demand?.signals?.length ?? result.signals?.length ?? 0;
  const risks = validation?.risks?.length ?? 0;
  const features = spec?.coreFeatures?.length ?? 0;
  const replyText = reply?.text ? clean(stripScores(reply.text)) : "";
  const replyChars = replyText ? Array.from(replyText).length : 0;
  const protoSize = prototype?.html ? byteLabel(utf8Bytes(prototype.html)) : "";
  const heroSize = heroImage?.dataUri ? byteLabel(dataUriBytes(heroImage.dataUri)) : "";
  const published = Boolean(result.shareId) || Boolean(prototype);

  const conversation: GraphNode = post
    ? {
        key: "conversation",
        code: "01",
        label: "X conversation",
        rows: [`@${truncate(post.authorUsername, 17)}`, ...wrapTo(post.text, [SUB, SUB])],
        present: true,
        x: colX(0),
        cy: MID,
      }
    : {
        key: "conversation",
        code: "01",
        label: "X conversation",
        rows: ["No source post"],
        present: false,
        x: colX(0),
        cy: MID,
      };

  const context: GraphNode = {
    key: "context",
    code: "03",
    label: "Context & research",
    rows: extraction
      ? [
          `${queries} search ${plural(queries, "query", "queries")}`,
          `${evidence} demand ${plural(evidence, "post", "posts")}`,
          extraction.searchQueries?.[0]
            ? truncate(extraction.searchQueries[0] as string, SUB)
            : "",
        ].filter(Boolean)
      : ["No research pass"],
    present: Boolean(extraction),
    x: colX(1),
    cy: MID,
  };

  const requirements: GraphNode = {
    key: "requirements",
    code: "02",
    label: "Requirements",
    rows: extraction?.idea
      ? wrapTo(extraction.idea, ROW_BUDGET)
      : ["No idea extracted"],
    present: Boolean(extraction?.idea),
    x: colX(2),
    cy: MID,
  };

  const verdict: GraphNode = {
    key: "verdict",
    code: "04",
    label: "Verdict",
    rows: validation
      ? [
          VERDICT_WORD[validation.verdict] ?? "Called",
          `${risks} ${plural(risks, "risk", "risks")} named`,
          validation.feasibility?.weekendBuildable
            ? "Weekend buildable"
            : "Beyond a weekend",
        ]
      : ["Not called"],
    present: Boolean(validation),
    accent: validation ? VERDICT_ACCENT[validation.verdict] : undefined,
    x: colX(3),
    cy: MID,
  };

  const build: GraphNode = {
    key: "spec",
    code: "05",
    label: "Build spec",
    rows: spec
      ? [
          truncate(spec.name, LEAD),
          `${features} core ${plural(features, "feature", "features")}`,
          ...wrapTo(spec.tagline ?? "", [SUB]),
        ].filter(Boolean)
      : ["No spec written", blocked],
    present: Boolean(spec),
    x: colX(4),
    cy: MID,
  };

  const protoNode: GraphNode = {
    key: "prototype",
    code: "06",
    label: "Prototype",
    rows: prototype
      ? [truncate(prototype.filename || "prototype.html", 19), `${protoSize} single file`]
      : ["No prototype", blocked],
    present: Boolean(prototype),
    mono: Boolean(prototype),
    x: colX(5),
    cy: MID - FAN_PITCH,
  };

  const hero: GraphNode = {
    key: "hero",
    code: "06",
    label: "Hero",
    rows: heroImage?.dataUri
      ? ["Product hero", heroSize ? `${heroSize} render` : "Rendered"]
      : ["No hero render"],
    present: Boolean(heroImage?.dataUri),
    x: colX(5),
    cy: MID,
  };

  const replyNode: GraphNode = {
    key: "reply",
    code: "07",
    label: "Reply",
    rows: replyText
      ? [`${replyChars} / 280 chars`, ...wrapTo(replyText, [SUB, SUB])]
      : ["No reply drafted", blocked],
    present: Boolean(replyText),
    x: colX(5),
    cy: MID + FAN_PITCH,
  };

  const shipped: GraphNode = {
    key: "published",
    code: "08",
    label: "Published",
    rows: result.shareId
      ? [truncate(`/run/${result.shareId}`, 19), "Permanent link"]
      : published
        ? ["Ready to ship", "Prototype in hand"]
        : ["Nothing shipped", blocked],
    present: published,
    mono: Boolean(result.shareId),
    x: colX(6),
    cy: MID,
  };

  return [
    conversation,
    context,
    requirements,
    verdict,
    build,
    protoNode,
    hero,
    replyNode,
    shipped,
  ];
}

function buildEdges(nodes: GraphNode[], timings: Record<string, number>): GraphEdge[] {
  const by = new Map(nodes.map((n) => [n.key, n]));
  const at = (key: string): GraphNode => by.get(key) as GraphNode;

  const spine: Array<[string, string, string]> = [
    ["conversation", "context", "fetch_post"],
    ["context", "requirements", "search_demand"],
    ["requirements", "verdict", "extract_idea"],
    ["verdict", "spec", "validate"],
  ];

  const edges: GraphEdge[] = spine.map(([from, to, stage]) => {
    const a = at(from);
    const b = at(to);
    return {
      key: `${from}-${to}`,
      d: straightPath(a.x + NW, a.cy, b.x - 1),
      live: a.present && b.present,
      label: durationLabel(timings[stage]),
      lx: a.x + NW + GAP / 2,
      ly: a.cy - 10,
    };
  });

  // Fan-out: the spec is what every downstream artifact is cut from, so one
  // label on the trunk rather than three copies of the same duration.
  const spec = at("spec");
  for (const key of ["prototype", "hero", "reply"]) {
    const target = at(key);
    edges.push({
      key: `spec-${key}`,
      d: curvePath(spec.x + NW, spec.cy, target.x - 1, target.cy),
      live: spec.present && target.present,
      label: key === "hero" ? durationLabel(timings["build_spec"]) : "",
      lx: spec.x + NW + GAP / 2,
      ly: spec.cy - 10,
    });
  }

  // Converge on the published run page.
  const shipped = at("published");
  const merge: Array<[string, string]> = [
    ["prototype", "generate_prototype"],
    ["hero", ""],
    ["reply", "draft_reply"],
  ];
  for (const [key, stage] of merge) {
    const source = at(key);
    edges.push({
      key: `${key}-published`,
      d: curvePath(source.x + NW, source.cy, shipped.x - 1, shipped.cy),
      live: source.present && shipped.present,
      label: stage ? durationLabel(timings[stage]) : "",
      lx: source.x + NW + GAP / 2,
      ly: source.cy - 10,
    });
  }

  return edges;
}

// ---------- render ----------

function Node({ node }: { node: GraphNode }) {
  const { x, cy, present, accent } = node;
  const y = topY(cy);
  const strong = present ? (accent ?? "var(--ink)") : "var(--ink-whisper)";
  const soft = present ? "var(--ink-dim)" : "var(--ink-whisper)";

  return (
    <g>
      <rect
        x={x}
        y={y}
        width={NW}
        height={NH}
        rx={10}
        fill={present ? "var(--panel)" : "transparent"}
        stroke={present ? (accent ?? "var(--seam-lit)") : "var(--seam-lit)"}
        strokeOpacity={present && accent ? 0.55 : 1}
        strokeWidth={1}
        strokeDasharray={present ? undefined : "3 5"}
      />
      {accent && present ? (
        <rect x={x} y={y + 16} width={2} height={NH - 32} rx={1} fill={accent} />
      ) : null}
      <text
        x={x + 12}
        y={y + 21}
        fontSize={11.5}
        fill={present ? "var(--ink-faint)" : "var(--ink-whisper)"}
      >
        {node.label}
      </text>
      <text
        x={x + NW - 12}
        y={y + 21}
        fontSize={9.5}
        textAnchor="end"
        className="mono"
        fill="var(--ink-whisper)"
      >
        {node.code}
      </text>
      {node.rows.slice(0, 3).map((row, i) => (
        <text
          key={`${node.key}-row-${i}`}
          x={x + 12}
          y={y + 41 + i * 15}
          fontSize={i === 0 ? 13 : 11}
          fontWeight={i === 0 ? 550 : 400}
          fill={i === 0 ? strong : soft}
          className={i === 0 && node.mono ? "mono" : undefined}
        >
          {row}
        </text>
      ))}
    </g>
  );
}

function Edge({ edge }: { edge: GraphEdge }) {
  return (
    <g>
      <path
        d={edge.d}
        fill="none"
        stroke={edge.live ? "var(--ink-whisper)" : "var(--seam-lit)"}
        strokeWidth={1}
        strokeDasharray={edge.live ? undefined : "3 5"}
        markerEnd={edge.live ? "url(#bg-arrow)" : "url(#bg-arrow-dim)"}
      />
      {edge.label ? (
        <text
          x={edge.lx}
          y={edge.ly}
          fontSize={10}
          textAnchor="middle"
          className="mono"
          fill="var(--ink-whisper)"
        >
          {edge.label}
        </text>
      ) : null}
    </g>
  );
}

export function BuildGraph({
  result,
  shareId,
}: {
  result: BuildGraphResult;
  shareId?: string | null;
}) {
  const source: BuildGraphResult = shareId ? { ...result, shareId } : result;
  const nodes = buildNodes(source);
  const timings = readTimings(source);
  const edges = buildEdges(nodes, timings);
  const total = durationLabel(
    typeof source.totalMs === "number"
      ? source.totalMs
      : Object.values(timings).reduce((a, b) => a + b, 0),
  );
  const missing = nodes.filter((n) => !n.present).length;

  return (
    <div>
      <div className="scroll-thin overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Provenance graph, from the X conversation through to the published run"
          style={{
            width: "100%",
            minWidth: 1000,
            height: "auto",
            display: "block",
            fontFamily: "inherit",
          }}
        >
          <title>Provenance graph for this run</title>
          <defs>
            <marker
              id="bg-arrow"
              viewBox="0 0 10 10"
              refX={10}
              refY={5}
              markerWidth={5}
              markerHeight={5}
              orient="auto-start-reverse"
            >
              <path d="M0 0 L10 5 L0 10 z" fill="var(--ink-whisper)" />
            </marker>
            <marker
              id="bg-arrow-dim"
              viewBox="0 0 10 10"
              refX={10}
              refY={5}
              markerWidth={5}
              markerHeight={5}
              orient="auto-start-reverse"
            >
              <path d="M0 0 L10 5 L0 10 z" fill="var(--seam-lit)" />
            </marker>
          </defs>
          {edges.map((edge) => (
            <Edge key={edge.key} edge={edge} />
          ))}
          {nodes.map((node) => (
            <Node key={node.key} node={node} />
          ))}
        </svg>
      </div>
      <p className="mt-4 text-[13px] leading-relaxed" style={{ color: "var(--ink-faint)" }}>
        Every artifact above traces back to one post.
        {missing > 0 ? " Dashed nodes are artifacts this run never produced." : ""}
        {total ? ` Labelled edges carry measured stage time, ${total} in all.` : ""}
      </p>
    </div>
  );
}

/**
 * Heading plus graph, so mounting the provenance section anywhere is one line
 * and the section chrome lives with the thing it frames.
 */
export function BuildGraphSection({
  result,
  shareId,
}: {
  result: BuildGraphResult;
  shareId?: string | null;
}) {
  return (
    <section className="mt-16">
      <div className="flex items-center gap-4">
        <span className="mono text-[11px]" style={{ color: "var(--ink-whisper)" }}>
          08
        </span>
        <span className="label">Provenance</span>
        <div className="rule flex-1" />
      </div>
      <div className="panel mt-4 p-5 sm:p-6">
        <BuildGraph result={result} shareId={shareId} />
      </div>
    </section>
  );
}
