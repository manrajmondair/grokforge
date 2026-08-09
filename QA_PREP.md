# Grok Forge — Judge Q&A Prep

Every answer below is grounded in what the code actually does. No speculation.

---

### How do you search for relevant people who want the same thing?

Grok reads the original post and writes 3–4 X search queries — the way a real person would type them. Not keyword extraction. It writes things like "flock camera app" or "track surveillance cameras" — the actual phrases someone complaining about this problem would use. Those queries run against X's recent search API. Up to 3 queries, 10 results each, deduplicated, capped at 18 candidates. Then a second Grok call filters them. It reads every candidate post and decides: is this person actually expressing the same pain, or is this promotional, off-topic, or just sharing a keyword? Each kept signal gets a one-line reason explaining why it counts as evidence. At most 8 survive. If none qualify, that's a valid answer — it returns an empty array, and the demand score drops.

---

### How do you validate whether the idea is actually good?

Grok gets the original post, the extracted idea, and whatever demand signals survived filtering. It scores two dimensions independently: demand (0–100) based on the evidence, and feasibility (0–100) based on whether one developer could ship a working prototype in a weekend. It names 3–5 concrete failure modes ranked by severity — not vague stuff like "adoption may be slow," but specific things like "the original post reads as sarcasm" or "this requires a hardware component that can't be prototyped in HTML." Then it calls a verdict. Build means real demand and weekend-buildable. Risky means buildable but the evidence is thin — build the prototype to find out. Skip means infeasible, incoherent, or the evidence actively contradicts demand. The prompt explicitly tells Grok that absence of evidence in the 7-day search window is weak evidence of absence, so it doesn't over-punish new ideas.

---

### Why not just build everything? Why does the system say no?

Because most ideas should not be built. If you build everything, you're just a code generator. The value is in the filter. When Forge says "build," you know the demand is real and the risks are named — because everything that didn't pass already got rejected. The skip verdict is what makes the build verdict credible. In our runs, one idea scored 25/100 and was stopped before any code was written. That's the product working correctly.

---

### What xAI products did you use?

Five. Grok for all reasoning — six distinct prompt contracts across the pipeline, all JSON-constrained except codegen. Grok Build for compiling the prototype from the spec. Grok Imagine for the product hero image and demo video. Grok Voice for the voiceover narration using a custom cloned voice. And X API v2 for post lookup, recent search for demand evidence, real-time mention polling, and reply posting with OAuth 1.0a. Every layer of the product runs on xAI.

---

### How does the prototype actually work? Is it a template?

No templates. Grok Build generates the entire HTML file from scratch every time based on the spec. Inline CSS, inline JavaScript, embedded sample data as JS literals, zero external dependencies. The spec tells Grok Build what to build — the name, features, UI layout, sample data, style direction — but the code is generated fresh. The prototype runs in a sandboxed iframe with `sandbox="allow-scripts"` and no `allow-same-origin`. A CSP meta tag blocks all network requests. The builder post-processes the output: strips any external script tags, link tags, image sources, and CSS imports. We also inject a localStorage/sessionStorage shim because the opaque origin would throw on real storage calls. The Tailwind runtime is 400KB — we store it once in the app bundle and splice it in at render time rather than duplicating it into every prototype.

---

### How does the prototype sandbox prevent malicious code?

Three layers. First, the iframe has `sandbox="allow-scripts"` without `allow-same-origin`, so the generated code runs on an opaque origin with no access to the parent page's cookies, storage, or DOM. Second, a CSP meta tag is injected: `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:` — no network requests can be made. Third, the builder strips all external references from the generated HTML before it ever reaches the iframe — script src tags, link href tags, image sources, CSS @imports. The codegen model also never sees the original post — it only sees the normalized BuildSpec, so there's no prompt injection path from user content to generated code.

---

### Is this real or a mockup?

Real. The pipeline calls live APIs, searches real X posts, generates real code, and produces real prototypes you can click through. The /x surface polls real @grokforge mentions from the live X API. The 12 runs in the foundry are real runs against real posts from real users. We have a replay fallback for demos — Shift+click streams a captured run at live pacing with zero API calls — but every captured run was a real run when it was recorded.

---

### How long does a run take? What does it cost?

About 90 seconds end to end. The pipeline is split into two HTTP requests (analyze phase and build phase) to fit Vercel's serverless function ceiling. Cost per run: Grok calls are roughly $0.05–$0.15 depending on how many stages fire (a skip verdict stops early at 3 calls instead of 6), Grok Imagine is about $0.02, X API reads are quota-limited not billed. Total under $0.25 per run.

---

### Could this actually ship on X?

The pipeline works end to end today. The architecture document describes four entry points: left nav, @mention, share sheet, and Grok handoff. What's left before it could go public: a moderation layer before artifact URLs go live (generated code needs review before it gets a permalink), a filtered stream to replace client-side mention polling (polling at scale doesn't work), and a refusal classifier for three categories we've designed but haven't coded — harassment-adjacent requests, surveillance tools, and credential harvesting.

---

### How does the @grokforge mention flow work?

The `/api/mentions` endpoint polls X recent search for `@grokforge -is:retweet` every 12 seconds. It uses referenced_tweets expansion to resolve the parent post — the actual idea — not the mention itself. The client-side hook skips polls while the browser tab is hidden and fires immediately on visibility return. When a mention arrives, the user can click "Forge it" to run the pipeline on the parent post. There's also an auto-forge toggle that starts runs automatically on new mentions. Rate limited at 12 polls per address per minute.

---

### What's the Inside X surface? Why did you build it?

It's a pixel-accurate reproduction of X's interface — three columns, pure black background, all colors measured from x.com. Forge sits in the left sidebar directly under Grok as a first-class nav item. We built it to show what Forge looks like as a native X feature, not a separate website. The demo is more convincing when you see the forged reply thread directly under the original post, with the verdict, score, and prototype card, exactly how it would appear in a real X timeline.

---

### What happens if the Grok API fails mid-run?

Each stage has error handling that either retries or emits an error event and stops the run. The SSE stream always sends a terminal event — either done or error — so the client never hangs. The prototype stage has one corrective retry if the first generation produces invalid HTML. If the X search API fails on one query, the pipeline continues with whatever results it already has rather than aborting the whole run. The replay fallback means we can always demo even with zero connectivity.

---

### How is this different from [Cursor / Replit / v0 / Bolt]?

Those are code editors. You tell them what to build and they build it. Grok Forge starts one step earlier: it finds out whether anyone wants the thing. It takes a raw social signal — a post on X — searches for independent demand evidence, quantifies it, names the failure modes, and is allowed to refuse. The prototype is a deliverable, not the product. The product is the validation.

---

### Who on the team did what?

Manraj built the Grok Forge web pipeline — the Next.js console, the X API integration, the /x native surface, the SSE streaming, the Vercel deployment, and the production hardening. Long built the audio sensing layer for our earlier GrokCare prototype — YAMNet ML impact detection, speech recognition, and the browser audio monitoring system. Adarsh built the Python orchestration layer (Grok Blocks) — the agent pipeline with Architect, Inspector, and Interviewer agents, Vercel deployment, browser-based verification probes, and the repair loop — plus the backend incident state machine and the caregiver dashboard.

---

### You said you have 12 production runs. Can you show me one?

Yes. The foundry on the landing page has all 12. Click any card with a prototype. FlockMap is the camera tracker (risky, 35/100). Sideboard is the sidebar-only task manager (risky, 40/100). VestFlow is the startup equity spending app (risky, 40/100). Every prototype is interactive — click through it. One run (adfeed, 25/100) was correctly skipped before any code was written.

---

### What would you build next if you had more time?

Three things. First, post the reply from @grokforge for real — the OAuth signing is implemented, the reply drafting works, we just need user-context auth on the bot account. Second, a fork button — anyone seeing a forged prototype can say "make it cheaper" or "make it accessible" and Forge creates a new branch of the build. Third, multiplayer Forge — multiple people watching and steering the same run, the way the vision document describes it.
