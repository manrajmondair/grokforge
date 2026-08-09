# Demo script

Three and a half minutes, one browser tab, one live run, ending inside X. Demo post is Ben's flock-camera
post — the same post the replay fallback covers, so a failure mid-demo costs you
nothing but a keystroke.

Spoken lines are quoted. Everything else is stage direction.

**On numbers:** the script quotes the figures from the captured run (risky,
35/100, 18 candidates, zero kept). A live run re-reasons from scratch and can
land anywhere — different score, different risks, possibly a build verdict. The
*shape* is stable, the digits aren't. Read whatever is on screen; never say a
number before it prints. Both branches are scripted at 0:50 and 1:05.

---

## 0:00 — Hook

Landing page up. Don't touch the keyboard yet. Read the flock card aloud, off
the screen, so the room sees you reading a real post.

> "This went up on X two weeks ago. 197 likes, 19 replies.
>
> *'Someone should make an app that shows where all these flock cameras are
> going up so that we can make sure nobody damages them.'*
>
> Nobody built it. Nobody ever builds these, and it's not because they're bad
> ideas — it's because finding out whether an idea is real takes a week.
> Who else wants this. Can it be built. What's the smallest version. Nobody
> does a week of work for a stranger's post, so the demand just sits there.
>
> We compressed that week into ninety seconds."

## 0:20 — Forge it

Click the flock card. It fills the input and starts a live run. Hit it and start
talking immediately — the console is the demo, don't wait for it in silence.

> "One URL in. Seven stages, streaming live."

## 0:25 — Fetch post

> "That's the X API, not a scrape. Real author, real engagement telemetry."

## 0:35 — Extract idea

> "Grok reduces the post to a problem and a target user — and then writes its
> own X search queries. It's deciding what evidence it needs to go find."

Point at the queries in the feed as they print.

## 0:50 — Search demand — *slow down here, this is the differentiator*

> "Now it runs those queries against X recent search and pulls back everything
> people are posting about this problem right now."

Wait for the candidate count, then the filter line. **Two possible outcomes —
know both cold, because they're equally good and the flock post gives you the
second one.**

*If it keeps signals* ("Kept 5 posts out of 18 candidates") — read the numbers
out loud:

> "Most of them got thrown out. It kept these, each with a reason it counts as
> evidence. This verdict isn't an opinion about whether the idea sounds good —
> it's grounded in other real people asking for the same thing this month."

*If it keeps none* — this is what the flock post does: 18 candidates, zero
survive. Do not treat it as a miss. It is the best moment in the demo:

> "Eighteen candidates, and it kept zero. It went looking for other people
> asking for this, and it couldn't find any. Watch what that does to the
> verdict — because this is the thing that separates a real validator from a
> yes-machine."

## 1:05 — Validate

On the flock post this comes back **risky, 35 out of 100 — demand 25,
feasibility 65.** Say the split, it does the work for you:

> "Risky. Thirty-five out of a hundred. Feasibility sixty-five — this is
> completely buildable in a weekend. Demand twenty-five — almost nobody is
> asking for it. It just told me the honest thing: you *can* build this, and
> you probably shouldn't."

Then the line that wins the room:

> "And if demand had come back low enough, the verdict is skip and the run
> stops right here. No spec, no prototype, no reply. Most ideas should not be
> built, and a tool that builds whatever you paste into it is telling you
> nothing. This one is allowed to say no."

Gesture at the risk list — the top one is that the post may be *opposition* to
surveillance rather than demand to protect the cameras.

> "Read that first risk. It caught that the post might be sarcastic — that the
> guy may not want this built at all. That's not a thing a code generator
> notices."

## 1:30 — Build spec

Risky still builds — it just builds with the risk named. (On a build verdict,
drop the first sentence and go straight to the spec line.)

> "Risky doesn't mean stop, it means proceed with your eyes open. So it specs
> the narrowest version worth shipping first. FlockMap. Not the roadmap — the
> first thing you'd actually put in front of someone."

## 1:40 — Generate prototype

> "One self-contained file. Inline everything, zero network calls."

## 2:00 — The reveal

Scroll to the verdict block. Two seconds on the score meters and the risk list —
don't read them, let them be seen.

Then the prototype in the iframe. **Click something inside it.** Drop a pin,
search the sidebar, open a camera's details.

> "That's live, in the page, right now — a zoomable map with pins, a search,
> a form that adds cameras. Forty-four kilobytes, one file, no build step. It's
> not a screenshot and it's not a wireframe. The controls work."

Then the reply draft. **Read it out loud, in full.** It is the strongest twenty
seconds in the demo:

> "*'@AtRealBen I built FlockMap … It's risky — your post may be opposition to
> surveillance rather than demand to protect them, so probably zero users.'*
>
> It built the thing, and then told the guy to his face it might have zero
> users. Nothing else does that. Everything else is incentivized to tell you
> your idea is great."

Land it:

> "That's the loop closed. His post, an honest verdict, a working thing, and
> the reply that ships it back to him."

## 2:40 — The vision: this is an X feature

Navigate to **`/x`**. Same tab. Let the timeline paint for a beat before you say
anything.

> "Everything you just saw ran in our console. That's not where this belongs."

Point at the left sidebar — at **Forge**, sitting in the nav rail with Grok.

> "This is X. Grok lives in that sidebar. Forge sits right under it, because
> it's the same kind of thing: a native surface, one click from the timeline.
> You don't paste a link into a second product. The post is already here."

Scroll a few posts down the timeline — **past the first four** — and hit **Forge**
on one. The composer opens already addressed: "Replying to @handle" on top,
`@grokforge` sitting in the field in X blue, Reply pill on the right. It is X's
reply box, nothing else. Point at the mention while you say this.

> "And you don't even need the sidebar. You @grokforge a post the way you @grok
> a post — same muscle memory, nothing new to learn. It reads the post it was
> mentioned on, runs everything you just watched, and comes back with the
> verdict and the working thing."

Hit **Reply**. The forged reply threads in under the post — verdict, score, and
the prototype as a link card. Click the card, let the prototype fill the screen
for two seconds, then Escape out.

**Which rows do what — this matters for the timing.** The top four rows are
live-runnable: Reply there starts a real ~90-second pipeline that reports as a
single progress hairline in the thread, which is far too slow for this beat.
Every row below them already carries a forged reply and attaches it the instant
you hit Reply. Use one of those. (Any row will also drop its reply straight in
via the "Show Grok Forge's reply" link, if you'd rather skip the composer.)

Now hand the demo to the room. Say this looking at the audience, not the screen.

> "So do it. Anyone with a phone — find a 'someone should build this' post, any
> one, and tweet @grokforge at it right now. Watch this card."

Point at the mentions card in the right rail. Say the handle twice; the beat
dies if the room doesn't catch it. Leave the card on screen while you close and
read out whatever handle lands. If nothing lands in ten seconds, don't wait on
it — close over it and check back at the end.

**Mechanics, if a judge cuts in here:** mention pickup is live. The app polls X
recent search for `@grokforge`, so that card is real data off the API, not a
prop. Replying *back* from the @grokforge account is the one piece that isn't
wired — it needs user-context OAuth on that account, and it's the first
integration step after the hackathon. Say that plainly. Don't oversell the card.

## 3:10 — Close

> "Right now X is where ideas go to be admired and forgotten. Every one of those
> posts is a real user telling you exactly what to build, with a like count
> attached that tells you how many others agree.
>
> This makes X the place where ideas get built. Tag the post, get the honest
> answer, ship the thing back to the person who asked for it. That's the whole
> product."

Stop talking. Leave `/x` on screen with the mentions card visible.

---

## Fallback plan

**Shift+click the Ben / flock card.** It streams a captured production run of the
exact same pipeline at live pacing — identical console, identical stage rail,
identical result. No X call, no model call, no wifi dependency.

What the replay produces, so you can narrate it from memory: 18 candidates and
zero kept, **risky at 35/100** (demand 20, feasibility 65), five named risks led
by the sarcasm risk, spec **FlockMap — "Track neighborhood Flock cameras"**, a
49,727-byte prototype, and a 237-character reply. The script above is written
against exactly these numbers.

- Only that card replays. The other three always run live.
- Use it if wifi is bad, if X rate-limits, or if a live run throws an error line.
- Don't announce it. The script above works verbatim over the replay.
- Recovery mid-run: if the console shows an error, say "let's run that again,"
  scroll up, Shift+click the card, and keep going from 0:25. Costs ~8 seconds.

The 2:40 vision beat is independent of all of this. `/x` doesn't depend on the
run you just did, so it lands the same way whether the pipeline flew or you
replayed it. And the replay is available there too: **Shift+Reply** in the
composer on the top row — Ben's flock post — streams the same capture into the
timeline instead of calling out. Only that row replays; the beat as scripted
never needs it, because the rows below the top four attach instantly anyway.

If the prototype stage specifically fails on a live run, the verdict and spec
still render and the console says so. That's a fine moment, not a broken one:
"the analysis stands and it told us the build missed — it doesn't pretend."
Then fall back for the second half.

## Judge Q&A

**"How is this different from a codegen wrapper?"**
Three things a wrapper structurally can't do. One, live demand evidence — it
searches X, finds other people asking for the same thing, and discards the ones
that don't count. Two, honest verdicts — skip stops the run; it will refuse to
build. Three, the full loop — it ends with a reply to the person who posted the
problem. A wrapper starts at a spec you already wrote. This starts at a
stranger's post and ends in their replies.

**"How would this actually ship inside X?"**
As a sidebar surface and a mention — that's what `/x` is. Forge sits in the left
nav where Grok sits, one click from the timeline, and `@grokforge` on any post
is the zero-UI path for everyone who never opens a sidebar. The mention loop is
already listening: `/api/mentions` polls X recent search for the handle, which
is why a post tagged during this demo shows up in that card. It doesn't need to
be a new product. It needs a nav row and a bot account.

**"What's real versus simulated?"**
X lookup, recent search, and the `@grokforge` mention feed are the live API.
Every extraction, verdict, spec, prototype, and reply is generated at run time —
nothing is cached or templated, and the prototype is a real single-file app in a
sandboxed iframe. Two things are not live: the X chrome at `/x` is a faithful
mock of x.com rather than X's own codebase, and the replay fallback is a
recording of this same pipeline in production. The one missing capability is
posting the reply back from @grokforge, which is a user-context OAuth scope on
that account — not a piece of the system we haven't built.

**"What would you build next?"**
Auto-post the reply from @grokforge under OAuth user context, so the mention
loop closes without a copy-paste. Then iterate-from-thread-feedback: watch the replies the shipped
prototype gets, feed them back as a spec revision, and re-forge — the thread
becomes the product feedback loop. After that, a standing watch on a search
query that forges the strongest "someone should build" post every morning.

**"What happens when it's wrong?"**
It gets to be wrong out loud. The risks are printed, the demand evidence is
linked so you can go read the posts yourself, and the verdict is in the reply
draft rather than buried. It's a first pass that shows its work, not an oracle.

**"Rate limits / cost?"**
Search is capped at three queries and ten results each per run, deduped and
cached. A failed query logs a line and the run continues on the evidence it has.
Codegen is the expensive call, and it only fires on ideas that survived the
verdict — that's the point of validating first.

## Pre-demo checklist

- [ ] Open **https://grok-forge-omega.vercel.app** — hard refresh, one tab only
- [ ] Shift+click the Ben card once, let the replay finish — warms the route and
      confirms the fallback works today
- [ ] Do one full live run on a *different* card, ~10 minutes out, to confirm
      both keys are good without burning search quota on the demo post
- [ ] Open **/x** once, confirm the sidebar and the mentions card load, hit
      **Forge → Reply** on a row below the top four and open its prototype once,
      then go back to `/` — warms the route and the prototype so the 2:40
      navigation and the card click are both instant
- [ ] Have **@grokforge** on the last slide or written somewhere visible; the
      audience-participation beat only works if the room catches the handle
- [ ] Close every other tab, quit Slack and mail, notifications off, full screen
- [ ] Browser zoom ~125% so the activity feed reads from the back row
- [ ] Laptop plugged in, display sleep disabled
- [ ] Flock post URL already in the clipboard as a backup path to the input
