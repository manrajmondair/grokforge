# Grok Forge

Paste a "someone should build this" post from X. Get back a verdict backed by
live demand evidence, and a working prototype of the idea — in about ninety
seconds.

Live: **https://grok-forge-omega.vercel.app**

## The problem

X is where product demand is expressed first. Thousands of times a day someone
posts a real, specific, unmet need — and it dies in the replies.

It dies because validating an idea is slow. Finding out whether other people
actually want the thing, whether it can be built, and what the narrowest useful
version looks like is a week of work before a line of code exists. Nobody does
that week of work for a stranger's post. So the demand stays visible and
unserved, permanently.

Grok Forge compresses that week into one streamed run, and ends it where the
demand started: a reply to the person who asked.

## How it works

One post in — a URL pasted into the console, or an `@grokforge` mention that
`/api/mentions` picks up off X. Either entry point feeds the same seven stages,
streamed over SSE, each one emitting start / progress / complete events into a
live console.

```
  X post URL
      │
 01   fetch post           X API v2 lookup — text, author, likes, replies,
      │                    reposts, impressions. Real numbers, not scraped.
      ▼
 02   extract idea         Grok reduces the post to a problem, a target user,
      │                    a category — and writes 2-4 X search queries of its
      │                    own to go hunt for evidence.
      ▼
 03   search demand        Those queries run against X recent search. Up to 18
      │                    deduped candidates come back; Grok then throws out
      │                    everything that isn't genuine evidence and keeps at
      │                    most 8, each with a one-line reason it counts.
      ▼
 04   validate             Grok scores demand and feasibility, names concrete
      │                    failure modes, and calls a verdict.
      │
      ├──── skip ────────► run ends. No spec. No prototype. No reply.
      │
      ▼ build / risky
 05   build spec           The narrowest version worth shipping first: name,
      │                    tagline, 3-6 core features, exact UI behavior,
      │                    realistic sample data, visual direction.
      ▼
 06   generate prototype   One self-contained HTML file — inline CSS and JS,
      │                    zero network requests, rendered in a sandboxed
      │                    iframe. Controls actually work; nothing is a mock.
      ▼
 07   draft reply          ≤280 characters back to the original poster, landing
                           the verdict honestly. Risky means it names the risk.
```

The skip branch is the load-bearing part. Most ideas should not be built, and a
system that builds whatever you paste into it has told you nothing. Grok Forge
is allowed to refuse.

## Inside X

The console is the harness. The product is a surface inside X itself, and `/x`
is that surface — built to X's own measurements: three columns, pure black, a
600px center rail, real post rows.

Forge sits in the left sidebar directly under Grok, because it is the same class
of thing: a native tool one click from the timeline, not a second product you
paste links into. The post is already there. The other half is the mention —
`@grokforge` on any post works the way `@grok` does, same muscle memory, no new
interface to learn.

That loop is already listening. `/api/mentions` polls X recent search for the
handle server-side and the right rail shows what came in, live. Picking mentions
up is real today; replying from the @grokforge account needs user-context OAuth
on that account, which is the first integration step after this build. The X
chrome is a faithful mock — everything running behind it is not.

Route: **`/x`** — https://grok-forge-omega.vercel.app/x

## The xAI stack

| Surface | What it does here |
| --- | --- |
| **Grok 4.20** (`/v1/chat/completions`) | Every reasoning step: idea extraction, demand-signal filtering, the validation verdict, the build spec, prototype codegen, and the reply draft. Six distinct prompt contracts, all JSON-constrained except codegen. |
| **X API v2** | Post lookup for the source post, and recent search for demand evidence. This is the difference between an opinion and a finding — the verdict is grounded in other real people asking for the same thing this month. The same search surface backs the `@grokforge` mention poll behind `/api/mentions`, which is how the native loop starts. |
| **Grok Imagine** (`/v1/images/generations`) | The product hero shot for the forged concept. The hosted URL is temporary, so the bytes are downloaded and inlined as a `data:` URI — the artifact never depends on a link that expires. |

## Architecture

pnpm workspace. The contract package is frozen and everything else imports it,
so the orchestrator, the builders, and the UI can be built in parallel without
touching each other.

```
apps/web                        Next.js 15 App Router + Tailwind
  app/api/forge/route.ts        SSE endpoint — streams the run, owns the
                                prototype and reply stages, degrades gracefully
  app/api/mentions/route.ts     X recent-search poll for @grokforge mentions,
                                server-side only — the bearer token never
                                reaches the client
  app/api/runs/route.ts         archives a finished run and hands back its id
  app/api/health/route.ts       liveness plus which secrets are present —
                                presence only, never a value
  app/run/[id]/page.tsx         the shareable permalink for a stored run
  app/x/                        the native X surface: Forge in the left sidebar
                                where Grok sits, @grokforge on any post, live
                                mentions rail
  components/Intake.tsx         URL input + curated live specimens
  components/ForgeConsole.tsx   stage rail + live activity feed
  components/ResultView.tsx     verdict, meters, risks, prototype, reply
  lib/rate-limit.ts             per-instance token buckets and build slots
  lib/runstore.ts               run archive on Vercel Blob, over the REST API
  lib/replay-flock.ts           captured production run, for offline replay

packages/artifact-schema        the frozen contract — XPost, ForgeEvent,
                                ValidationReport, BuildSpec, ForgeRunResult
packages/x                      X API v2 client: URL parsing, lookup, recent
                                search, dedupe, caching, rate-limit handling
packages/orchestrator           the Grok pipeline: extract → search → filter
                                → validate → spec, with output normalization
packages/builders               spec → single-file HTML prototype, and the
                                reply draft; strips any external request the
                                model tries to sneak into the artifact
```

Failure is contained per stage. A dead search query logs a line and the run
continues with the evidence it has. A failed codegen call keeps the verdict and
spec intact and says so. Nothing takes the run down silently.

Every run that produces a prototype is archived as it finishes and gets a
permalink at **`/run/<id>`** — verdict, prototype, meters, reply and source
post, rendered server-side from the stored run, so a result outlives the tab it
was forged in.

## Run it

```bash
pnpm install
pnpm dev            # http://localhost:3000
pnpm test           # node's own test runner; needs Node 23, which strips the TS
```

`apps/web/.env`:

```
XAI_API_KEY=
X_BEARER_TOKEN=
BLOB_READ_WRITE_TOKEN=
```

All three are read through `process.env` only and never committed. The first two
are required; without the third, runs still complete and simply have no
permalink. `/api/health` reports which of them are present — presence only,
never a value.

CI runs on every push and pull request: typecheck each package against its own
tsconfig, then the tests, then a production build with placeholder secrets. No
badge — read the workflow, not a picture of it.

## Team

| Member | Branch | Area |
| --- | --- | --- |
| Manraj | `manraj` | product, web, X integration |
| Long | `long` | execution, builders |
| Adarsh | `adarsh` | orchestrator |
