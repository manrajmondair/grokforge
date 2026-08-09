# SpaceXAI Hackathon Submission

---

## What's your project name?

**Grok Forge**

---

## What are the full names of your team members?

Manraj Mondair, Long Do, Adarsh Kumarappan

---

## What are the emails of your team members?

manraj.mondair@gmail.com, hoanglong.bib@gmail.com, adarshk1234567@gmail.com

---

## What's your elevator pitch?

X has a billion ideas and zero execution. Every day, someone posts "someone should build this" — it gets likes, replies, and dies. Grok Forge makes it real. Tap any post. Grok searches X for demand, validates the idea, builds a working prototype, generates a demo video with a voiceover, and replies to the original poster with the finished product. Post an idea. Build anything.

---

## Tell us about your project.

There is a gap between what people want and what gets built. That gap lives on X. Millions of posts describe products, tools, and solutions that should exist. The engagement proves the demand. But the conversation always ends at conversation.

Grok Forge closes the gap.

### The Pipeline

A user sees a post — "someone should make an app that…" — and taps Build with Grok. Forge takes it from there.

**Fetch.** The post is pulled from X. Full text, author, engagement metrics, thread context. Real data from the real API.

**Extract.** Grok reads the post and breaks it down: what is the idea, what problem does it solve, who is the user, and what should we search for to find out if anyone else wants this.

**Search.** Those queries hit X's recent search. Forge hunts for real people independently expressing the same need. Not retweets. Not bots. Not hype. Up to 18 candidates are found and filtered to genuine demand signals.

**Validate.** Grok scores demand and feasibility, each 0–100. It names the specific risks that would kill the project. Then it calls a verdict: **build**, **risky**, or **skip**. The system is designed to say no. If the idea is bad, Forge tells you. One of our captured runs scored 25/100 and was rejected before any code was written. That honesty is the product.

**Build.** Grok writes a tight product spec — name, features, UI layout, sample data — and Grok Build compiles a fully working prototype. One self-contained HTML file. Every button works. Every input responds. No external dependencies. Sandboxed, CSP-locked, zero network requests.

**Demo.** Grok Imagine generates a product video showing the concept in action. Grok Voice records a voiceover — in a custom cloned voice — narrating what was built, what the verdict was, and why it matters. The result is a polished demo you could tweet as-is.

**Reply.** A 280-character reply is drafted and posted back to the original thread. The post that said "someone should build this" now has a reply that says: here it is.

Four deliverables come out the other end: a **working prototype**, a **demo video**, a **voice narration**, and a **reply post**. The whole run streams over SSE. The user watches it happen in real time.

### Why This Matters

Everyone is building code generators. Nobody is building the step before the code — the step where you find out whether anyone actually wants the thing. Grok Forge is the only system that takes a raw social signal, hunts for independent demand evidence across X, quantifies it, names the failure modes, and is allowed to refuse. Then, only if the evidence supports it, builds the thing and ships it back into the conversation that asked for it.

The flock-camera post is the worked example. Someone posted about mapping surveillance cameras. Forge found 18 related posts, kept zero as genuine demand, scored it 35/100, and flagged the first risk: the original post reads as sarcasm. The reply told the author their idea scored 35 and explained why. That is what differentiates this from a toy.

### The xAI Stack

Every piece of Grok Forge runs on xAI infrastructure:

- **Grok** — powers all reasoning: idea extraction, demand filtering, validation scoring, spec writing, and reply drafting. Six distinct prompt contracts, all JSON-constrained.
- **Grok Build** — compiles the working prototype from the spec. One-shot, self-contained HTML with real interactivity.
- **Grok Imagine** — generates product hero images and demo video content for each build.
- **Grok Voice** — records the voiceover narration using a custom cloned voice, explaining the build and the verdict.
- **X API v2** — provides the raw material: post lookup, recent search for demand evidence, real-time @grokforge mention polling, and reply posting via OAuth 1.0a.

This is not a wrapper around one API. It is five xAI surfaces orchestrated into a single pipeline where each one does what it is best at.

### Two Surfaces

**The Console** — Paste any X post URL. Watch the pipeline stream. See the validation, the evidence, the risks, the prototype running live in an iframe, the demo video, and the reply ready to post.

**Inside X** — A pixel-accurate reproduction of X's interface. Forge sits in the left sidebar directly under Grok. Reply @grokforge to any post and the system picks it up via live mention polling, runs the pipeline, and threads the finished result — verdict, score, prototype card, video — directly under the original post. Auto-forge mode starts runs on its own when mentions arrive.

### The Foundry

Twelve production runs are captured and archived. Each from a real X post. Eleven produced working prototypes. One was correctly rejected. The archive includes FlockMap (camera tracker), Sideboard (sidebar-only task manager), AvatarScape (face-tracked travel photos), VestFlow (equity spending), and seven more — each with validation reports, demand evidence, risk assessments, working prototypes, and hero images.

### What Is Real

This is not a mockup and it is not a demo with canned responses. The pipeline calls live APIs, searches real X posts, generates real code, and produces real prototypes you can click through. The /x surface polls real @grokforge mentions from the live X API. The runs in the foundry are real runs against real posts from real users. The deployment is live on Vercel. CI type-checks all packages and runs the test suite on every push.

162 files. 40,000+ lines of code across 14 branches. Three people. One weekend.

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
