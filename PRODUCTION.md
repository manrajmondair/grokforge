# Shipping Grok Forge on X

What exists today is a working pipeline behind a faithful mock of the surface it
belongs on. This is the plan for making the surface real: where it lives in the
product, how the mention loop survives contact with production volume, what has
to be true before a generated artifact is publicly reachable, and what it costs
per run.

Everything below is written against the code in this repo. Where something is
demo-shaped, it says so.

## Surfaces

Four entry points, one pipeline. Each one resolves to a single X post id and
runs the same seven stages.

| Surface | Entry | Status |
| --- | --- | --- |
| **Left nav** | `Forge` one row under `Grok` in the primary nav. Opens the console in the center rail, timeline intact either side. | Partly built. `Sidebar.tsx` renders the row with the same treatment as every other one — no tint, no badge — and clicking it swaps the center column to the forged feed: the posts `@grokforge` has already answered, plus whatever is running now. The in-rail console is the part still to build. |
| **Mention** | `@grokforge` on any post. The mention is the summons; the *parent* post is the idea. Same muscle memory as `@grok`, no new interface. | Inbound half is live. `searchMentions()` resolves the parent through `referenced_tweets` expansions and hands it to the forge. |
| **Share sheet** | `Forge this` in the post overflow menu, next to Bookmark and Copy link. Zero-typing path for someone reading their own timeline. | Not built. Needs one menu item wired to the same `onForge(post)` callback the mention rail already uses. |
| **Grok handoff** | "forge this idea" inside a Grok chat. Grok already has the conversation context; Forge takes over when the ask turns into *build it*. | Not built. Needs a Grok tool definition that emits a post id or a raw idea string; the pipeline's entry is `runForge(urlOrId, emit)` either way. |

The nav entry is the one that matters for positioning. Forge is not a second
product you paste links into — it is a native tool one click from the timeline,
and it should be shaped like one.

## The mention loop at scale

**Today.** `/api/mentions` proxies `GET /2/tweets/search/recent` for
`@grokforge -is:retweet`, carrying a `since_id` cursor, and one `useMentions`
loop polls it every 12s for the whole surface — the right-rail card and the
phone strip read the same rows, so a second viewport never doubles the calls.
The loop skips a tick while the tab is hidden and fires one immediately when it
comes back. The route never throws: a 429, a transport failure, or a malformed
payload all yield an empty batch and the caller's cursor unchanged, so the next
tick asks for the same window again. The route also throttles at 12 polls per
address per minute, which stops one browser from outrunning the 12s cadence
without touching the shared upstream budget.

That is honest for a demo and wrong for production, for one specific reason: the
poll is driven by the browser. Recent search allows 450 requests per 15 minutes
on app auth. One visible tab at 12s burns 75 of them. Six concurrent viewers
exhaust the budget and every seventh is polling a rate-limited endpoint — and
the per-address throttle does nothing about that, because six viewers are six
addresses. The read has to move server-side and become one connection, not N.

**Production.**

```
 filtered stream          POST /2/tweets/search/stream/rules
   rule: "@grokforge -is:retweet"
      │                  one long-lived server connection, tweet.fields +
      │                  referenced_tweets expansion, reconnect with backoff
      ▼
 ingest                   normalize to XMention, resolve parent, drop self-
      │                   mentions and retweets
      ▼
 queue                    one job per mention, key = mention_id
      │                   at-least-once delivery from the stream makes
      │                   idempotency on (mention_id) mandatory, not optional
      ▼
 run                      the existing seven stages, unchanged
      │
      ▼
 reply                    POST /2/tweets with in_reply_to_tweet_id, user
                          context on the @grokforge account
```

Specifics that decide whether this works:

- **Idempotency on `(mention_id)`.** The filtered stream redelivers on
  reconnect and can duplicate across redundant connections. The unique key is
  the mention id, written before the run starts, not after. A duplicate is a
  no-op lookup, not a second run and a second reply.
- **Backfill on reconnect.** A stream gap is filled by one recent-search sweep
  with `since_id` set to the last processed mention — the code path that exists
  today, demoted to a repair tool.
- **Posting from `@grokforge`.** OAuth 2.0 authorization code + PKCE, user
  context on the bot account, scopes `tweet.read tweet.write offline.access`.
  The refresh token lives server-side and is rotated on every use; the access
  token never reaches a client. App-only bearer stays where it is for reads.
- **Rate courtesy, human-visible.** One reply per thread per day. Never reply
  twice to the same conversation id. Never reply to a mention of a mention.
  And when the verdict is `skip`, the bot stays silent — the pipeline already
  produces no spec, no prototype, and no reply on skip, so the loop's default
  behavior on a bad idea is to say nothing rather than publicly refuse. That
  property is worth keeping deliberately.
- **Latency budget.** Mention to reply, p95 under 120s. Analysis and build are
  already split across two invocations to fit the function-duration ceiling;
  in a queue that split becomes two steps of one job instead of a client-driven
  chain.

## Safety

### Rate tiers

Where it lands in production:

| Tier | Runs/day | Enforcement |
| --- | --- | --- |
| Free | 2 | keyed on X user id |
| Premium | 10 | keyed on X user id |
| Mention loop | 1 reply per thread per day | keyed on conversation id |

What is actually enforced today, keyed on the first hop of `x-forwarded-for`:

| Gate | Limit | Behavior at the limit |
| --- | --- | --- |
| `/api/forge` analyze | 6 per address per 10 min | 429 + `Retry-After`, charged only after the body validates |
| `/api/forge` build | 3 concurrent per instance | 429 + `Retry-After: 30` — capacity, not quota; the slot is released even when the client disconnects, and a hold older than the 300s function ceiling is reclaimed |
| `/api/mentions` | 12 per address per min | 429; the poller treats it as a dropped tick and keeps its cursor |
| `/api/runs` | 10 per address per 10 min, 6MB body | 429 / 413; the run is unaffected, it just gets no permalink |
| replay | exempt | it costs nothing upstream, so it is deliberately ungated |

The analyze and mentions gates are token buckets that refill continuously rather
than at a window edge, so a caller who has just been turned away recovers
gradually instead of waiting for a cliff.

The honest constraint on the current platform: Fluid Compute reuses function
instances, so a module-level counter does real work — but it is per-instance and
resets on cold start, and two warm instances count separately. That makes it
useful backpressure and useless as a quota. A number you can quote in a pricing
page needs a shared counter (Postgres row or Redis INCR with a day-bucketed
key). Until then, treat in-memory limits as a spend guard, not an entitlement.

### Generated-artifact sandboxing

Already in place, and it is the part that has to stay true:

- Prototypes render in an iframe with `sandbox="allow-scripts"` and no
  `allow-same-origin` — opaque origin, no cookies, no parent DOM, no storage.
- Every document carries an injected CSP meta:
  `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:`.
  Static stripping cannot catch a JS-assigned URL or a CSS `url()`; the CSP can.
- An in-memory `localStorage`/`sessionStorage` shim is injected alongside it,
  because touching real storage on an opaque origin throws and kills the script.
- The builder strips external `<script src>`, `<link href>`, `<img src>` and
  `@import` before the document is ever stored.

The visible cost of that, and it is the right trade: a prototype that reaches for
a CDN library loses it, and whatever the library was going to draw stays empty.
The archived FlockMap run is the worked example — Grok asked for Leaflet, the
`<script src>` was stripped, and the map panel renders blank while the list, the
search and the filters it wrote itself all run. The prompt already tells the
model the document must stand alone; the enforcement is what makes it true, and
the failure is loud rather than a silent outbound request.

Public hosting changes the threat model. A prototype served at a URL must come
off a **separate origin** from x.com — a dedicated sandbox domain with its own
cookie jar — so no generated document is ever same-site with a session.

### Moderation

Today a prototype only ever renders into a sandboxed iframe on our own origin —
the console, the `/x` overlay, the foundry, and the `/run/<id>` permalink. The
permalink is the one that has already moved: an unlisted URL whose id is a
timestamp prefix plus eight random hex characters — 32 bits, enough that
guessing is pointless, not enough to call it a secret. That is not a public
artifact host, but it is no longer *only* the requester's screen either. It is
the last stop before one.

The moment a prototype gets a public URL and a reply links to it, output needs a
moderation pass between generation and hosting: classify the spec and the
rendered text content, hold anything that trips a category, and fail the run
closed — the verdict and spec still stand, the link is what is withheld.
Failing open on a public link is not a tradeoff worth making.

### Prompt-injection posture

Post text is data, never instructions. The pipeline is already built that way
and the structure is the defense, not the wording:

- `EXTRACT_SYSTEM` constrains the model to describing what the author wants to
  exist — "be literal", JSON-only, fixed keys.
- `SIGNAL_SYSTEM` rejects posts that merely share a keyword, which is also the
  cheapest way to poison the evidence set.
- `VALIDATE_SYSTEM` requires every claim to be grounded in supplied evidence.
- `SPEC_SYSTEM` is the structural one: **the codegen model never sees the
  original post.** It reads a normalized `BuildSpec` and nothing else. Attacker-
  controlled text cannot reach the model that writes executable output.
- Every model response passes through `normalize.ts`, which coerces each field
  to its declared type and discards the rest. A model that returns extra keys
  gets them dropped, not executed.

The remaining exposure is the reply draft, which does see post text. It is
capped at 280 characters and is the one output a human should be able to review
before the loop posts autonomously — which is exactly what the dogfood phase is
for.

### Refusal categories

Not built — this is the design, and it is the one safety item on this page with
no code behind it yet. Some ideas are not a `skip` because demand is thin; these
should be refused outright, before any spend, with the reply saying so plainly:

- **Harassment tooling** — anything whose function is targeting a person or
  group with unwanted contact, pile-ons, or coordinated reporting.
- **Surveillance of individuals** — locating, tracking, or aggregating the
  movements of named private people. Aggregate and public-infrastructure
  mapping is fine; a person is not infrastructure.
- **Credential harvesting** — login-alike pages, token capture, anything whose
  demo value comes from looking like someone else's sign-in.

The shape is a pre-flight classifier on the source post, running before
extraction, so a refusal costs one cheap call instead of six. Until it exists,
the pipeline's only brake is the `skip` verdict, which is an economic judgment
and not a safety one — worth saying out loud rather than implying coverage that
isn't there.

## Infrastructure

**Run store.** Today: one JSON object per run in Vercel Blob (`forge-runs`), at
`runs/<id>.json`, written over the REST API with `x-add-random-suffix: 0` so the
pathname stays derivable from the id. The id is a base36 timestamp plus eight
random hex characters — sortable, and not worth guessing. The client posts a
finished run
to `/api/runs` only when it produced a prototype, and never awaits the answer:
a missing id just means no permalink. Reading one back at `/run/<id>` is a
prefix list to resolve the blob's public url (the url carries a store-specific
segment and cannot be derived) followed by a GET, with the id pattern-checked
before it is spliced into either. Every failure path returns null, so
persistence can never take down a run that already succeeded.

That is enough to make runs durable and shareable and nothing more — prefix
listing is a scan, and there is no way to ask "how many runs did this user do
today" without reading every blob.

Production splits the two jobs the blob is currently doing:

- **Object store** for the payloads — the run JSON and the prototype HTML,
  content-addressed, immutable.
- **Postgres index** for everything you query:
  `run_id, mention_id, conversation_id, author_id, verdict, score, created_at, duration_ms, stage_timings, token_cost_cents, artifact_url`.
  This one table is what makes quotas, mention idempotency, verdict-drift
  monitoring, and cost attribution single queries instead of scans.

**Artifact CDN.** Prototypes are immutable single-file HTML with zero network
dependencies — the ideal CDN object. Content-addressed path,
`Cache-Control: public, max-age=31536000, immutable`, served from the sandbox
origin. Invalidation is never needed because a new run is a new address.

**Metrics.** The run already emits stage boundaries as SSE events and closes
with a terminal `done` carrying the full `ForgeRunResult` plus per-stage
`timings` and a `totalMs`, measured server-side from each stage's `start` to its
`complete`; the console stamps each transition as it arrives. One caveat to
carry forward: each phase runs its own clock, because they are separate
requests, so `totalMs` is that phase's wall-clock and not the run's — a
mention-to-reply number has to be summed, or measured from the queue. Those
numbers are currently computed and thrown away with the response. Persisting
them into the index gives per-stage p50/p95 for free, which is how you find out
that codegen is 60% of wall-clock before a user tells you.

**Health.** `/api/health` answers unauthenticated with liveness, whether each of
`XAI_API_KEY`, `X_BEARER_TOKEN` and `BLOB_READ_WRITE_TOKEN` is present, the
node version, this instance's uptime, and how many build slots it is holding.
Presence only — never a value, a length, or a prefix — and it touches no
network, so it is cheap enough to poll. The uptime is the instance's, not the
service's: a large number means a warm instance whose in-memory counters are
live, a near-zero one means the answer came off a cold start. In production this
is where the index and queue depths get reported alongside it.

**Cost envelope, per run.**

| Line | Cost |
| --- | --- |
| Grok 4.20 — up to six calls (extract, filter, validate, spec, codegen, reply); one fewer when the search returns nothing and the filter call is skipped; three at most on a `skip` verdict, which ends the run before spec, codegen and reply. Codegen dominates the bill | $0.05 – $0.15 |
| Grok Imagine — one hero image | ~$0.02 |
| X API — 1 post lookup + up to 3 recent searches | reads, quota not dollars |
| **Total** | **< $0.25/run** |

Which sets the pricing surface: free tier at 2 runs/day is a sub-$0.50/day
exposure per active user and is worth subsidizing outright — it is the funnel.
Premium at 10 runs/day caps worst case around $2.50/day against a subscription
that already exists, and real usage sits far below the cap. Forge is a Premium
feature that costs less than the seat it ships inside.

## Rollout

| Phase | Who | Gate | What changes |
| --- | --- | --- | --- |
| **0 — dogfood** | employee allowlist | internal flag | Filtered stream on. Runs execute end to end. Replies go to an internal review queue, not to X. Purpose: read 200 drafts and find out how often the verdict is wrong. |
| **1 — Premium beta** | Premium, opt-in | feature flag, single region | Replies post from `@grokforge` under the courtesy limits. Low daily cap. Kill switch on the stream rule — deleting one rule stops the loop instantly. |
| **2 — GA** | all Premium, free tier at 2/day | flag removed | Share-sheet entry and Grok handoff ship here, not before — a broken loop with three more entry points is three times the blast radius. |

Success metrics, in the order they matter:

- **Verdict distribution drift.** Share of runs ending in `skip`, tracked
  weekly. The system is only credible because it refuses; if skip collapses
  toward zero, the validator has stopped doing its job and every other metric
  is measuring enthusiasm. This is the health metric, not a vanity one.
- **Mention pickup latency.** Mention timestamp to reply timestamp, p50 and
  p95. Target p95 under 120s.
- **Prototype open rate.** Share of replies where someone opens the artifact.
  The reply is a claim; the prototype is the proof. If nobody opens it, the
  reply is not carrying it.
- **Reply engagement rate.** Likes, replies, and bookmarks on `@grokforge`
  replies versus baseline bot replies. Bookmarks are the honest one.
- **Runs/day**, split by surface, and cost per run against the envelope above.

## Today vs. next

| Piece | State | Detail |
| --- | --- | --- |
| Seven-stage pipeline | **Real** | Live Grok 4.20 calls, live X lookup and recent search, real metrics. Two-phase SSE to fit the duration ceiling. Per-stage failure containment — a dead query logs a line and the run continues. |
| Skip branch | **Real** | Verdict `skip` ends the run with no spec, no prototype, no reply. |
| Prototype generation | **Real** | Single-file HTML, external requests stripped, CSP + storage shim injected, rendered in a `sandbox="allow-scripts"` srcdoc iframe. |
| Hero image | **Real** | Grok Imagine, downloaded and inlined as a `data:` URI so the artifact never depends on an expiring link. |
| Mention pickup | **Real** | Recent-search poll for `@grokforge`, parent resolution through expansions, cursor carried across failures. Bearer token server-side only. |
| Run persistence | **Real, thin** | One JSON blob per run, prefix-listed, served back at `/run/<id>`. Durable and shareable; not queryable. Only runs that produced a prototype are archived. |
| Rate limiting | **Partial** | Upstream 429s absorbed per stage, search capped at 3 queries × 10 results and cached per instance. Inbound: token buckets on analyze, mentions and archive plus a 3-slot cap on concurrent builds. Per-user quotas still need shared state — in-memory counters on Fluid Compute are per-instance and reset on cold start. |
| Posting the reply | **Next** | Needs user-context OAuth on the `@grokforge` account. Drafts are already generated and correct; nothing posts them yet. |
| Filtered stream | **Next** | Replaces the client-driven poll. Removes the per-viewer rate-limit cost entirely. |
| Moderation queue | **Next** | Required before any prototype gets a public URL. |
| Refusal classifier | **Next** | The three refusal categories above have no code behind them yet; `skip` is an economic verdict, not a safety gate. |
| Postgres index | **Next** | Unlocks quotas, mention idempotency, and metrics as queries instead of scans. |
| Share sheet + Grok handoff | **Next** | Both resolve to a post id; the pipeline entry point does not change. |

The X chrome at `/x` is a faithful mock. Everything running behind it is not.
