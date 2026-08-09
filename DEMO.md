# Demo script

Three minutes, one browser tab, one live run. Demo post is Ben's flock-camera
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

## 2:40 — Close

> "Right now X is where ideas go to be admired and forgotten. Every one of those
> posts is a real user telling you exactly what to build, with a like count
> attached that tells you how many others agree.
>
> This makes X the place where ideas get built. Paste the post, get the honest
> answer, ship the thing back to the person who asked for it. That's the whole
> product."

Stop talking. Leave the prototype on screen.

---

## Fallback plan

**Shift+click the Ben / flock card.** It streams a captured production run of the
exact same pipeline at live pacing — identical console, identical stage rail,
identical result. No X call, no model call, no wifi dependency.

What the replay produces, so you can narrate it from memory: 18 candidates and
zero kept, **risky at 35/100** (demand 25, feasibility 65), five named risks led
by the sarcasm risk, spec **FlockMap — "Track neighborhood Flock cameras"**, a
44,059-byte prototype, and a 274-character reply. The script above is written
against exactly these numbers.

- Only that card replays. The other three always run live.
- Use it if wifi is bad, if X rate-limits, or if a live run throws an error line.
- Don't announce it. The script above works verbatim over the replay.
- Recovery mid-run: if the console shows an error, say "let's run that again,"
  scroll up, Shift+click the card, and keep going from 0:25. Costs ~8 seconds.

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

**"What's real versus mocked?"**
X lookup and recent search are the live API. Every extraction, verdict, spec,
prototype, and reply is generated at run time — nothing is cached or templated.
The prototype is a real single-file app in a sandboxed iframe. The one canned
thing is the replay fallback, which is a recording of this same pipeline in
production.

**"What would you build next?"**
Auto-post the reply under OAuth user context, so the loop closes without a
copy-paste. Then iterate-from-thread-feedback: watch the replies the shipped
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
- [ ] Close every other tab, quit Slack and mail, notifications off, full screen
- [ ] Browser zoom ~125% so the activity feed reads from the back row
- [ ] Laptop plugged in, display sleep disabled
- [ ] Flock post URL already in the clipboard as a backup path to the input
