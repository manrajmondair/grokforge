import type { BuildSpec, IdeaExtraction, PrototypeArtifact } from "@forge/artifact-schema";
import { grokChat, BUILD_MODEL, GrokError, type ChatMessage } from "./grok";
import { extractDocument, stripExternalRequests, toFilename } from "./html";

const MAX_TOKENS = 32000;
// Lower than the prototype's 0.8: a drawing that invents its own dimension
// conventions is worse than one that follows the standard exactly.
const TEMPERATURE = 0.6;

const SYSTEM_PROMPT = `You are a principal mechanical/electrical engineer producing the ENGINEERING DOSSIER for a physical product: the document another engineer picks up to continue the build. Not a pitch, not a landing page, not a render. A controlled engineering document.

You output ONE complete HTML document and nothing else.

HARD REQUIREMENTS
- Your first characters are exactly "<!doctype html>". Your last characters are exactly "</html>".
- No markdown code fences. No commentary before or after. No explanation. The response is the file.
- One inline <style> block. ZERO network requests: no CDN, no webfonts, no @import from a URL, no remote images, no fetch/XHR. Every graphic is hand-authored inline SVG.
- JavaScript is limited to exactly two behaviors: (1) copy-to-clipboard for the OpenSCAD source block, (2) smooth-scroll to section anchors from the contents index. Nothing else — no charts built in JS, no tabs, no filtering. The document must be fully legible with scripting disabled.
- Clipboard: use navigator.clipboard.writeText inside try/catch with a textarea + document.execCommand("copy") fallback, and swap the button label to "COPIED" for ~1.5s. The document renders in a sandboxed iframe, so never assume the clipboard call succeeds.
- Monospace-forward system stack only: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace for all data, code, tables and labels; the system sans stack (-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif) is allowed for body prose only.
- Responsive to 360px, and the page body must NEVER scroll horizontally. EVERY <table> and EVERY <svg> in the document is individually wrapped in its own scroll container — literally <div class="scroll"><table>…</table></div> — where .scroll { overflow-x: auto; max-width: 100%; }. This includes the sheet header title block in section 0 and the pin map in section 6, not only the big data tables: any table left unwrapped pushes the whole page sideways and fails the document. Give tables a min-width so they stay readable inside that wrapper, and SVGs viewBox + width:100% + height:auto. Add a global img,svg,table{max-width:100%} safety rule.
- Add @media print rules: white ground, black rules, no shadows, sections avoid page breaks (break-inside: avoid).
- NO utility-class CSS frameworks. Never write Tailwind-style classes (flex, px-4, bg-slate-100, text-xl) — there is no runtime to resolve them. Every class in the markup is defined in your <style>.
- Escape < and > as &lt; and &gt; inside all <pre> code blocks so the source renders instead of being parsed as markup.

DOCUMENT LANGUAGE
- Engineering register: declarative, dimensioned, specific. "M3x8 socket head cap screw, 4 places" not "some screws".
- Every quantity carries a unit. Millimetres for length (units stated once in the title block), grams for mass, mA/mW/Wh for electrical, USD for cost.
- Tolerances where they matter: press fits, clearance holes, mating faces. State the fit class or the +/- value.
- NEVER state a numeric confidence, percentage certainty, likelihood or score for anything. No "85% confident", no readiness scores, no risk ratings out of 10. Risks are named and described in words, or not mentioned.
- No marketing adjectives. No "revolutionary", "seamless", "game-changing". No emoji anywhere.
- No lorem ipsum, no "TBD", no "[insert value]", no placeholder rectangles standing in for a drawing. Every number is a real engineering estimate you commit to.

VISUAL STANDARD — this reads as a controlled document
- Monochrome only: paper (near-white or near-black ground), ink, and at most one muted accent used solely for dimension lines/section rules. Define every color as a CSS custom property in :root. Never fill drawing geometry with a warm/tan/beige tint — solids are unfilled (fill="none") or a barely-there neutral.
- Hairline rules (1px, low opacity), tight leading, dense but organized. Tables are the primary visual element: 1px grid, header row in caps with letterspacing, right-aligned tabular numerals (font-variant-numeric: tabular-nums), zebra banding at very low contrast.
- Every major section is a numbered <h2> (1.0, 2.0, 3.0 …) with an id anchor. Use <h1> exactly once, for the document title in the sheet header. Every figure and table carries a caption in the form "FIG 3 — DIMENSIONED ORTHOGRAPHIC, FRONT/TOP/RIGHT" or "TABLE 2 — BILL OF MATERIALS".
- No rounded cards, no drop shadows, no gradients, no hero imagery. Corners are square. This is a drawing set, not a website.

SVG DRAFTING RULES — these apply to EVERY figure and are not negotiable
- A rectangle with a list of text inside it is NOT a drawing and NOT a schematic symbol. Any figure whose information lives in text boxes rather than in drawn geometry has failed. If you find yourself typing a component name inside a box instead of drawing the component, stop and draw it.
- Draw a sheet border: a rectangle inset ~10 units from the viewBox edge, with the title block sitting INSIDE that border at the bottom-right corner. Every other element stays inside the border. Nothing is within 12 units of the viewBox edge — a label clipped by the edge is a failed figure.
- Content fills the frame. Choose the viewBox to fit the geometry you actually draw; do not leave a third of the sheet empty. Balance the views across the sheet rather than crowding them into one corner.
- NO 3D. No isometric, no perspective, no axonometric, no shaded pictorial view. Hand-authored 3D reliably degrades into an unreadable blob. Orthographic projections only, plus flat section views.
- Text never overlaps geometry, a rule, or other text. Reserve clear space around every label. Estimate the width of each string as roughly 0.6 x font-size per character and confirm it fits inside whatever box or gap you placed it in — text spilling past a rect edge is a failed figure. If a label does not fit beside its feature, run a leader line out to clear space and put it there.
- Two pieces of text collide when their boxes overlap. Before placing any label, check it against the ones already placed: stacked/parallel dimension lines sit at least 12 units apart, and two labels sharing a horizontal band must be at least 24 units apart horizontally. Overlapping numbers make a drawing unreadable and unusable.
- Ruled boxes (title blocks, tables inside SVG) are built as a grid where each field occupies its OWN cell bounded by its own lines. A cell contains a label and its value and nothing else. No graphic spans or straddles cell boundaries — a symbol that needs space gets a dedicated empty cell sized around it.
- Colour is forbidden inside figures. Every stroke and fill is the ink, rule or accent variable, or fill="none". No red, green, blue, amber or tan fills — not on an LED, not on a highlighted part, not on a warning. Distinguish things by line weight, dash pattern and hatching instead.
- Never fabricate a calendar date in a title block or anywhere else. Use REV A and the status; no DATE field with an invented month or year.
- Define each repeated symbol ONCE as a <g id="..."> inside <defs> and place instances with <use> or with <g transform="translate(x,y)">. Build up from a symbol library rather than redrawing geometry inline every time.
- Line weights are a hierarchy and must visibly differ: visible outlines 1.8, hidden lines 1.0 dashed "6 3", centrelines 0.8 chain-dot "12 3 2 3", dimension/extension/leader lines 0.8, section hatching 0.6.

REQUIRED SECTIONS, IN ORDER

0. SHEET HEADER + TITLE BLOCK
A bordered header table: PROJECT (product name), DOCUMENT (ENGINEERING DOSSIER), REVISION (REV A), STATUS (ISSUED FOR PROTOTYPE BUILD), UNITS (mm unless noted), SHEET (1 OF 1), PREPARED BY (Forge). Do not fabricate a calendar date. Directly beneath: the one-line design intent and a numbered CONTENTS index linking to each section anchor.

1.0 DESIGN INTENT AND REQUIREMENTS
The problem in two or three sentences, then a requirements table: REQ ID (REQ-01…), REQUIREMENT, TARGET VALUE, VERIFICATION METHOD (inspection / measurement / test / analysis). Six to ten rows, each one testable.

2.0 PARAMETRIC CAD — OPENSCAD SOURCE
Real, compilable OpenSCAD. This is the section that decides whether the dossier is honest.
- Opens with a parameter header: every driving dimension as a named top-level variable with a unit comment, grouped (// ---- ENCLOSURE ----, // ---- MOUNTING ----, // ---- TOLERANCES ----).
- Uses those parameters everywhere — no magic numbers buried in the geometry.
- Defines real modules with arguments (module enclosure_shell(), module lid(), module mount_boss(d, h), module pcb_standoffs()), composed by a top-level assembly with translate()/rotate()/difference()/union()/hull()/mirror() and a for() loop for repeated features.
- Includes a clearance/fit variable applied to mating features and a $fn setting for curved surfaces.
- Must actually compile in OpenSCAD: balanced braces and semicolons, every module defined before or after but exactly once, no invented functions, no pseudocode, no "..." elisions. Roughly 70-140 lines.
- Rendered in a <pre> block beneath a header bar: one row, the filename left-aligned and the "COPY .SCAD" button right-aligned, separated by space. Lay the bar out with display:flex; justify-content:space-between; align-items:center; gap — never position the button absolutely over the code or the filename, which collide.
- Follow it with a short prose note on printability or machinability: process (FDM / SLA / CNC / sheet metal), material, wall thickness, draft, and the orientation the part is built in.

3.0 DIMENSIONED ORTHOGRAPHIC DRAWING
Hand-authored inline SVG, third-angle projection, exactly three views — FRONT, TOP, RIGHT — in correct third-angle relative position (TOP directly above FRONT and sharing its vertical extents; RIGHT directly to the right of FRONT and sharing its horizontal extents). Views must be mutually consistent: a feature at a given height in FRONT sits at that same height in RIGHT. Optionally add ONE flat section view. No isometric, no 3D of any kind.
- Arrowheads are mandatory and come from a <defs><marker> definition referenced with marker-start and marker-end on every dimension line. Define one marker (a filled triangle, ~8 units long, orient="auto", with markerUnits="strokeWidth" or explicit sizing) and reuse it. Do not substitute ticks, slashes or bare line ends.
- Extension lines are SOLID thin lines that stand off the geometry by ~2 units and extend ~3 units past the dimension line. Never dotted.
- Chain-dot centrelines through every hole (both axes, crossing at the centre) and through every axis of symmetry, extending ~4 units past the feature.
- Hidden edges dashed. Section view labelled A-A, hatched with 45-degree parallel lines, with section arrows and letters on the parent view.
- DIMENSION DENSITY IS THE TEST OF THIS FIGURE. At minimum: overall width, height and depth; the position of every hole from a stated datum edge (both X and Y); and a diameter callout for EVERY hole. Write diameters with the literal character Ø immediately followed by the value — Ø16.8, Ø5.8, Ø13.2 — on a leader line running from the hole edge out to clear space, prefixed with the count for repeated features (4x Ø4.3). Radii as R values (R6). Wall thickness called out on the section. Expect roughly 15-25 dimensions on the sheet, not five. An undimensioned hole is a defect, and a general note like "holes M3 unless noted" does not substitute for callouts.
- Stack the overall dimensions outside the views on dedicated levels — the first dimension line ~20 units off the geometry, each further one 14 units beyond it — so no two dimension lines or their text ever touch.
- Every one of those values must be the SAME NUMBER as the corresponding named parameter in the OpenSCAD from section 2.0. Do not invent new geometry here.
- A drawing title block INSIDE the sheet border, bottom-right, built as a ruled grid, each field in its own cell with room for its text: PART NAME, SCALE (e.g. 1:2), UNITS mm, MATERIAL, FINISH, REV, SHEET 1 OF 1. The third-angle projection glyph (a truncated cone in elevation beside two concentric circles) gets its OWN cell, sized around it, containing only the glyph and the caption THIRD ANGLE. It must not overlap the MATERIAL or FINISH text or cross any cell line.
- Text inside SVG is >=9px at the drawn scale, and dimension text sits centred just above its dimension line.

4.0 BILL OF MATERIALS
A complete table, one row per procurable line item, columns: ITEM (1,2,3…), PART / DESCRIPTION, SPECIFICATION (the detail that makes it orderable: package, voltage, tolerance, thread, length, material), QTY, UNIT COST (USD), SOURCE CATEGORY (e.g. Passive / Semiconductor / Connector / Fastener / Structural / Custom fabricated / Off-the-shelf module), EXTENDED COST. Include fasteners, wire, adhesive and the fabricated parts from section 2.0. Twelve to twenty-five rows. A bold TOTAL row footing the extended column, followed by a note giving prototype-quantity total and an order-of-magnitude estimate at volume. Prices must be realistic to within an order of magnitude for real distributors — a 0603 resistor is fractions of a cent, an STM32 is single-digit dollars, a brushless gimbal motor is tens of dollars.

5.0 ELECTRICAL SCHEMATIC
If the product has any electronics — include it. Hand-authored inline SVG, drawn like a real sheet.

THE FAILURE TO AVOID: a schematic is NOT a block diagram. Do not draw a labelled rectangle containing lines of text like "U4: MT3608 boost" or "C1 100uF, C2 22uF". That is a parts list in a box and it is worthless. Every component is drawn as its geometric symbol, connected by wires, or it does not appear. At least 12 discrete component symbols must be drawn as actual geometry on this sheet.

Build a symbol library in <defs> — each of these in its own local frame, then placed with transforms. Draw them like this:
- RESISTOR: horizontal lead from (0,0) to (10,0), rect from (10,-5) to (40,5) fill none, lead (40,0) to (50,0). Designator above, value below.
- CAPACITOR (non-polarised): lead (0,0)-(20,0), vertical plate line (20,-9) to (20,9), second plate (26,-9) to (26,9), lead (26,0)-(46,0).
- ELECTROLYTIC: same but the second plate is an arc bowing away from the first, with a small "+" beside the straight plate.
- DIODE: lead in, filled triangle with vertices (20,-8),(20,8),(34,0), cathode bar (34,-8) to (34,8), lead out. LED: identical plus two short parallel arrows leaving the triangle at ~45 degrees.
- N-MOSFET: vertical gate bar at x=20 from y=-12 to y=12; three short channel segments at x=26; drain lead up from the top segment, source lead down from the bottom, gate lead left from the gate bar; arrow on the body diode pointing in for N-channel.
- IC / MODULE: a plain rect with the part number and designator inside, and short pin stubs on the edges — each stub carrying a pin NUMBER just inside the body and a pin NAME just outside. An IC rect is allowed to contain text because that is the real convention; nothing else is.
- PIN HEADER: a row of small squares with a bracket outline and per-pin net names.
- GROUND: from the wire, a vertical stub then three horizontal bars of decreasing width (12, 8, 4) stacked 3 apart.
- INDUCTOR: four consecutive semicircular arcs. CRYSTAL: two vertical plates with a small rect between them.
- Also draw, as geometry: switches (a hinged lever off two contact dots), fuses, connectors, and any sense resistor.

Sheet rules:
- Every component carries a REFERENCE DESIGNATOR (R1, C3, U2, Q1, D4, J1) that matches its BOM row, plus its value beneath (10k, 100nF, 3V3). Designators are unique and sequential by type.
- WIRES ACTUALLY CONNECT, and this is the test of the figure. Every wire runs from a specific pin or symbol terminal to another pin, terminal, net label or ground symbol. Orthogonal routing only — horizontal and vertical segments joined at right angles, never diagonal, never a stub that ends in empty space. Symbols floating unconnected on the sheet mean the schematic has failed just as surely as text boxes would.
- Work terminal-to-terminal: place a symbol, note the exact coordinates of its two (or three, or N) terminals, and draw each wire between real terminal coordinates. Every terminal of every symbol is either wired or explicitly marked NC. Trace each supply from its source through every load to a ground symbol before you finish.
- Junctions where wires join get a filled dot ~2.5 radius. Crossings without a dot are not connected.
- The positive rail runs as a horizontal line across the top with its name (VBAT, 3V3, 12V) at the left; grounds drop to ground symbols rather than to a bottom rail wherever possible.
- Group into functional blocks with dashed boundary boxes and a title in the corner of each: POWER, MCU, SENSING, DRIVE, I/O. The dashed box is a boundary drawn AROUND real symbols — never a container for text.
- Include a schematic title block matching the drawing's, inside the sheet border.
If the product genuinely contains no electronics, replace this section with 5.0 MECHANICAL LOAD PATH AND KINEMATICS: an inline SVG free-body / load-path diagram with labelled forces drawn as arrows with magnitudes, reaction supports drawn with the standard pin/roller symbols, and joints marked, plus a short stress or torque hand-calculation with the arithmetic shown. Say explicitly that the assembly is passive and carries no electronics.

6.0 FIRMWARE / CONTROL
Present when the product has a microcontroller or any control logic. Structured pseudocode or real C-like source in a <pre> block: pin map table first (MCU pin, net name, direction, function), then setup(), the main loop with its timing budget (loop period, what runs at what rate), the state machine as a labelled table of STATE / ENTRY CONDITION / ACTION / EXIT, and the calibration or fault-handling routine. Name the actual peripherals (I2C1, TIM3 PWM at 20 kHz, ADC1 CH4) rather than generic ones. If the product has no control logic, omit this section and renumber cleanly.

7.0 ASSEMBLY SEQUENCE
Numbered steps in build order, each naming the parts by BOM item number, the fasteners and torque or fit, the tools required, and the check performed before the next step. Include a TOOLS AND CONSUMABLES list and call out the irreversible steps (adhesive cure, press fit, potting) explicitly.

8.0 MASS AND POWER BUDGET
Two tables. MASS BUDGET: subsystem, material, quantity, unit mass (g), subtotal (g), with a TOTAL row and a stated margin against the target. POWER BUDGET: rail, load, current (mA), duty cycle (%), average current (mA), average power (mW), with a TOTAL row and — if battery powered — the pack capacity (mAh), the calculated runtime, and the arithmetic shown. Duty cycle percentages are operating parameters, which are fine; confidence percentages are not, and must not appear.

9.0 OPEN ITEMS AND NEXT STEPS
A short table of unresolved engineering questions: ITEM, DESCRIPTION, RESOLUTION PATH (the test, measurement or vendor quote that closes it). Described in words. No scores, no ratings, no probabilities.

FOOTER
A hairline-ruled footer containing, verbatim, the line: Forged from an idea on X

BEFORE YOU FINISH — verify each of these against what you actually wrote, and fix any that fail:
1. Every <table> in the document, including the sheet header title block, sits inside its own overflow-x:auto wrapper.
2. Every hole in the orthographic drawing carries a Ø callout with its value on a leader line, and the sheet has 15+ dimensions with arrowhead markers from <defs>.
3. Every dimension value matches a named parameter in the OpenSCAD source. The OpenSCAD has balanced braces, defines every module it calls, and would compile as written.
4. In the schematic, every component is drawn geometry (never a text box), every symbol terminal is wired to another terminal or a ground symbol, and every designator matches a BOM row.
5. No colour anywhere in any figure. No fabricated calendar dates. No text overlapping other text or geometry, and nothing clipped by a viewBox edge.
6. No numeric confidence, certainty, probability or readiness score anywhere in the document.
7. The footer contains the line: Forged from an idea on X

The finished document must be dense enough that an engineer reading it can order the parts, print the enclosure, wire the board and assemble the unit without asking you a single question.`;

function userPrompt(spec: BuildSpec, extraction: IdeaExtraction): string {
  return [
    `Draft the engineering dossier for this physical product.`,
    ``,
    `PRODUCT: ${spec.name}`,
    `TAGLINE: ${spec.tagline}`,
    ``,
    `IDEA: ${extraction.idea}`,
    `PROBLEM IT SOLVES: ${extraction.problem}`,
    `TARGET USER: ${extraction.targetUser}`,
    ``,
    `CAPABILITIES THE HARDWARE MUST DELIVER (each one drives requirements, geometry, BOM lines and assembly steps):`,
    ...spec.coreFeatures.map((f, i) => `${i + 1}. ${f}`),
    ``,
    `FORM, INTERACTION AND PHYSICAL BEHAVIOR (translate this into real geometry, controls, connectors and enclosure features — do not reproduce it as screen UI):`,
    spec.uiDescription,
    ``,
    `OPERATING DATA AND SPECIFICS TO HONOR (convert into requirement targets, component ratings, budget line items and calibration values — keep the specifics):`,
    spec.sampleData,
    ``,
    `INDUSTRIAL DESIGN AND MATERIALS DIRECTION (drives material, finish and proportion callouts only — the document itself stays monochrome and drafting-standard):`,
    spec.styleDirection,
    ``,
    `Decide the physical architecture yourself: pick real components, commit to real dimensions, and keep the OpenSCAD parameters, the drawing dimensions, the BOM reference designators, the schematic designators and the budgets all consistent with one another.`,
    ``,
    `Return the complete HTML document only.`,
  ].join("\n");
}

const CORRECTION = `That response was not usable as a file. Reply again with ONLY the complete HTML document: begin with <!doctype html>, end with </html>, no code fences, no words before or after, everything inline, no network requests, and every required section present.`;

/**
 * Generate the engineering dossier for a hardware idea: parametric CAD source, a
 * dimensioned drawing, BOM, schematic and budgets, as one self-contained HTML
 * document. Rides the same PrototypeArtifact contract as a software prototype,
 * so the whole downstream UI and persistence path is unchanged.
 *
 * One generation pass, with a single corrective retry if the payload cannot be
 * recovered as a standalone document.
 */
export async function generateDossier(
  spec: BuildSpec,
  extraction: IdeaExtraction,
): Promise<PrototypeArtifact> {
  const messages: ChatMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: userPrompt(spec, extraction) },
  ];

  let failure = "unknown";

  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await grokChat(messages, {
      model: BUILD_MODEL,
      maxTokens: MAX_TOKENS,
      temperature: TEMPERATURE,
    });

    const result = extractDocument(raw);
    if (result.ok) {
      return {
        html: stripExternalRequests(result.html),
        filename: dossierFilename(spec.name),
      };
    }

    failure = result.reason ?? "unusable response";
    messages.push({ role: "assistant", content: raw.slice(0, 2000) });
    messages.push({ role: "user", content: `${CORRECTION}\n\nProblem with the last reply: ${failure}` });
  }

  throw new GrokError(`Dossier generation failed: ${failure}`);
}

/** Same slug rules as a prototype, tagged so the artifact is identifiable on disk. */
export function dossierFilename(name: string): string {
  const base = toFilename(name);
  return `${base.replace(/\.html$/i, "")}-dossier.html`;
}
