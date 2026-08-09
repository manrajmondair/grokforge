# SpaceXAI Hackathon Submission

---

## What's your project name?

**Grok Forge**

---

## What are the full names of your team members?

Manraj Mondair, Long Do, Adarsh Kumarappan

---

## What are the emails of your team members?

manrajmondair@gmail.com, longdo@gmail.com, adarshk1234567@gmail.com

---

## What's your elevator pitch?

Every day, millions of people post ideas on X that never get built. "Someone should make an app that…" gets likes, gets replies, gets forgotten. Grok Forge closes that loop. Tap any post, and Grok reads it, searches X for real demand, validates whether it's worth building, and if it is — compiles a working prototype and replies with it. Ninety seconds. Idea to product. The conversation that started it becomes the launch thread.

---

## Tell us about your project.

X is the largest repository of unrealized ideas on the internet. Every day, people post what they wish existed — tools, apps, products, solutions — and the conversation ends at conversation. The ideas sit there, validated by engagement but never acted on.

Grok Forge adds an execution layer to X.

### What it does

From any post on X, a user can invoke Grok Forge. The system runs a seven-stage autonomous pipeline:

**Stage 1 — Fetch.** The post is pulled from X via API v2: the full text, the author, engagement metrics, the thread context.

**Stage 2 — Extract.** Grok reads the post and distills it into a structured idea: the core concept, the problem it solves, who it's for, and search queries to find others asking for the same thing.

**Stage 3 — Search Demand.** Those queries run against X's recent search. Grok Forge hunts for real people expressing the same need independently — not retweets, not jokes, not bots. Up to 18 candidate posts are found and filtered down to genuine demand signals, each with a reason it counts.

**Stage 4 — Validate.** This is the stage that matters most. Grok scores demand (0–100) and feasibility (0–100), names the concrete risks that would kill the project, and calls a verdict: **build**, **risky**, or **skip**. The system is designed to say no. Most ideas should not be built, and Forge tells you that honestly. In our captured runs, one idea scored 25/100 and was correctly rejected before any code was written.

**Stage 5 — Spec.** If the verdict passes, Grok writes a narrow, buildable spec: a product name, tagline, 3–6 core features, exact UI behavior, sample data, and visual direction.

**Stage 6 — Prototype.** A fully working, self-contained HTML application is generated — inline CSS, inline JavaScript, zero external dependencies. Every button works. Every input responds. It runs in a sandboxed iframe with a strict CSP that blocks all network requests. Concurrently, Grok Imagine generates a product hero image.

**Stage 7 — Reply.** A 280-character reply is drafted back to the original poster: the product name, the verdict, and the score — delivered honestly. If the idea was risky, the reply says why.

The entire pipeline streams over SSE. The user watches each stage complete in real time. A run costs less than $0.25 in API calls and finishes in about 90 seconds.

### What makes it different

The internet does not need another code generator. What it needs is the honesty step before the code. Grok Forge is the only system that searches for real demand evidence on X, scores it quantitatively, names the failure modes, and is allowed to refuse. The flock-camera post in our demo is the worked example: 18 candidate posts were found and searched, zero survived filtering, the verdict came back risky at 35/100, and the first identified risk was that the original post reads as sarcasm. The reply draft told the author their idea scored 35. Nothing else in this space does that.

### The xAI stack

Every layer of the product runs on xAI:

- **Grok 4.20** powers all six reasoning steps — idea extraction, demand filtering, validation scoring, spec generation, prototype compilation, and reply drafting — each with its own structured JSON contract.
- **X API v2** provides the raw material: post lookup, recent search for demand evidence, and real-time mention polling for the @grokforge handle.
- **Grok Imagine** generates product hero shots, downloaded and inlined as data URIs directly into the prototype frame.
- **Grok Voice** narrates the pipeline with a custom voice (Adarsh's voice, cloned through the xAI console).

### The two surfaces

**The Console** (grok-forge-omega.vercel.app) — Paste any X post URL. Watch the seven stages stream. See the validation report, the demand evidence, the risks, the working prototype in a live iframe, and the reply ready to ship.

**Inside X** (/x) — A faithful reproduction of X's interface, pixel-measured from x.com. Forge sits in the left sidebar directly under Grok as a first-class navigation item. Users can reply @grokforge to any post, and the system picks up the mention via live polling, runs the pipeline inline, and threads the result — verdict, score, prototype link card — directly under the original post. Auto-forge mode starts runs automatically when mentions arrive.

### The Foundry

Twelve production runs are captured and archived, each from a real X post. Eleven produced working prototypes. One was correctly rejected. The archive includes FlockMap (camera tracker), Sideboard (sidebar-only task manager), AvatarScape (face-tracked travel photos), VestFlow (equity spending), and seven more — each with its validation report, demand evidence, risk assessment, working prototype, and hero image.

### What we actually built

This is not a mockup. The pipeline calls real APIs, searches real X posts, generates real code, and produces real prototypes you can click through. The /x surface polls real @grokforge mentions from the live X API. The runs in the foundry are real runs against real posts. The deployment is live on Vercel. The CI pipeline type-checks all packages and runs the test suite on every push.

162 files. 40,000+ lines of code across 14 branches. Three people. One weekend.

---

## What links can we use to see your work?

- **Live site:** https://grok-forge-omega.vercel.app
- **Inside X surface:** https://grok-forge-omega.vercel.app/x
- **GitHub:** https://github.com/manrajmondair/grokforge
- **Instant replay** (no API keys needed): https://grok-forge-omega.vercel.app/x?autoplay=replay

---

## Video demo link?

[TODO — add link once recorded]

---

## Are you going for the most users prize?

No.
