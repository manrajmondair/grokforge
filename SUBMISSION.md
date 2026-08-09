# SpaceXAI Hackathon Submission

---

## What's your project name?

Grok Forge

---

## What are the full names of your team members?

Manraj Mondair, Long Do, Adarsh Kumarappan

---

## What are the emails of your team members?

manraj.mondair@gmail.com, hoanglong.bib@gmail.com, adarshk1234567@gmail.com

---

## What's a brief description of your project?

Tap any "someone should build this" post on X. Grok searches for real demand, validates the idea, builds a working prototype, generates a demo video with voiceover, and replies with the finished product. Post an idea. Build anything.

---

## Tell us about your project.

X is where product demand is expressed first. Every day, thousands of people post what they wish existed — tools, apps, products, solutions — and it dies in the replies. The engagement proves the demand. Nobody acts on it. Grok Forge does.

From any post on X, Grok Forge runs a seven-stage autonomous pipeline that turns an idea into four finished deliverables: a working prototype, a demo video, a voice narration, and a reply posted back to the original thread.

**How it works.** The post is fetched via X API v2 with full engagement metrics. Grok extracts the core idea and writes search queries to find other people asking for the same thing. Those queries run against X recent search — up to 18 candidates found and filtered down to genuine, independent demand signals. Grok then scores demand (0–100) and feasibility (0–100), names the concrete risks, and calls a verdict: build, risky, or skip. The system is designed to say no — if the idea is bad, Forge rejects it before any code is written. One of our captured runs scored 25/100 and was correctly stopped. If the verdict passes, Grok writes a product spec and Grok Build compiles a fully working, self-contained HTML prototype — inline CSS, inline JS, zero external dependencies, every button and input functional. Grok Imagine generates a demo video of the product. Grok Voice records a voiceover narration using a custom cloned voice explaining what was built and why. A 280-character reply is posted back to the original thread with the finished product.

**What made it technically complex.** The hardest problem was not code generation — it was building a reliable validation layer on top of noisy social data. X search returns promotional posts, jokes, bots, and unrelated content alongside real demand. We built a two-pass filtering system: Grok first generates targeted search queries from the extracted idea, then a second Grok call filters the raw results down to genuine demand signals, rejecting noise and explaining why each kept signal counts. The validation scoring had to be calibrated so that skip verdicts actually fire — our first version was too generous and approved everything. We tuned it until the flock-camera post correctly came back as risky at 35/100, with the first risk identifying that the original post reads as sarcasm.

The prototype sandbox was another deep challenge. Generated code runs in an iframe with `sandbox="allow-scripts"` and no `allow-same-origin`, giving it an opaque origin. Real `localStorage` and `sessionStorage` throw on opaque origins, so we inject a shim that replaces them with in-memory stores before any generated code executes. A CSP meta tag locks the prototype to `default-src 'none'` with only inline scripts and styles allowed. The builder post-processes every generated file: stripping external script tags, link tags, image sources, and CSS @imports — anything that would make a network request. The Tailwind runtime (400KB) is stored once in the app bundle and spliced back in at render time rather than duplicated into every prototype.

The pipeline had to be split across two HTTP requests to fit Vercel's serverless function duration ceiling. The first phase (fetch through validate) streams SSE events to the client, then returns a "handoff" payload. The client chains a second request for the build phase. Both streams feed the same reducer on the frontend, so the user sees one continuous pipeline. Reconnection, error recovery, and partial-result display all had to work across the split.

**How we built it.** pnpm monorepo with four packages: `artifact-schema` (frozen contract types shared across the stack), `orchestrator` (the Grok reasoning pipeline), `builders` (prototype compilation, image generation, reply drafting), and `x` (X API v2 client with OAuth 1.0a). The web app is Next.js 15 with App Router and Tailwind, deployed on Vercel. The Python orchestration layer (`blocks/`) runs the same pipeline from the command line with agents (Architect, Inspector, Interviewer), a Foreman for deterministic control flow, and browser-based probes for verification.

**Tools used.** Grok for all reasoning (six distinct prompt contracts, all JSON-constrained except codegen). Grok Build for prototype compilation. Grok Imagine for hero images and demo video. Grok Voice for narration with a custom cloned voice. X API v2 for post lookup, recent search, mention polling, and reply posting. Vercel for deployment and blob storage. GitHub Actions for CI (typecheck + tests + production build on every push).

**The two surfaces.** The standalone console lets you paste any X post URL and watch the pipeline stream. The Inside X surface is a pixel-accurate reproduction of X's interface — three columns, measured from x.com — with Forge sitting in the left sidebar directly under Grok. Users reply @grokforge to any post, the system picks up the mention via live polling, runs the full pipeline, and threads the result inline. Auto-forge mode starts runs automatically when mentions arrive.

**What we learned.** The validation stage is the product. Everyone at the hackathon built something that generates — we built something that refuses. The flock-camera post proved the thesis: 18 candidate posts found, zero kept as genuine demand, risky verdict at 35/100, first risk correctly identifying sarcasm. The reply draft told the original poster their idea scored 35. The system's willingness to say no is what makes the yes meaningful. When Forge says build, you know the demand is real, the risks are named, and the prototype actually works — because it already rejected everything that did not pass.

162 files. 40,000+ lines of code. 14 branches. 12 production runs captured. Three people. One weekend.

---

## What links can we use to see your work?

- **Live site:** https://forgegrok.vercel.app
- **Inside X surface:** https://forgegrok.vercel.app/x
- **GitHub:** https://github.com/manrajmondair/grokforge
- **Instant replay** (no API keys needed): https://forgegrok.vercel.app/x?autoplay=replay

---

## Video demo link?

[TODO — add link once recorded]

---

## Are you going for the most users prize?

No.
