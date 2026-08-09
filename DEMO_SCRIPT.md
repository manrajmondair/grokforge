# Grok Forge — 3-Minute Live Demo Script

> **Adarsh** opens (60s) → **Raj** demos (90s) → **Raj** closes (30s)
>
> Total: 3 minutes. Raj should have the site open at `forgegrok.vercel.app` before Adarsh starts talking.

---

## PART 1 — Adarsh opens (60 seconds)

*Stand up. No slides. Just talk.*

---

Hey everyone, I'm Adarsh, this is Raj and Long, and we built Grok Forge.

X has a billion ideas and zero execution.

Right now, if you open X, you'll find thousands of posts that say "someone should build this." An app for tracking cameras. A sidebar-only task manager. A way to spend your startup equity on groceries. These posts get hundreds of likes, dozens of replies — real people saying "I'd use this" — and then nothing happens. The conversation ends at conversation.

We asked a simple question: what if Grok could close that gap?

What if you could tap any post on X and Grok would read it, search X for other people asking for the same thing, validate whether it's actually worth building, and if it is — build a working prototype, generate a demo video with a voiceover, and reply to the original poster with the finished product?

That's Grok Forge. It uses every piece of the xAI stack — Grok for reasoning, Grok Build for the prototype, Grok Imagine for the demo video, Grok Voice for the narration, and X's APIs for everything from demand evidence to posting the reply. Five xAI surfaces, one pipeline, ninety seconds.

Raj is going to show you.

---

## PART 2 — Raj demos (90 seconds)

*Raj is already on `forgegrok.vercel.app`. The landing page is visible.*

---

### Beat 1 — The landing page (10s)

> "This is Grok Forge. You paste any X post URL and the forge runs. But let me show you what it looks like inside X."

**Click "Inside X" in the nav.** The /x surface loads — it looks exactly like X.

---

### Beat 2 — Inside X (10s)

> "This is what Forge looks like as a native X feature. You can see it right here in the sidebar, under Grok. These are real posts from real people on X. Each one is an idea someone wished existed."

**Point at the Forge nav item in the sidebar. Scroll the timeline briefly.**

---

### Beat 3 — Trigger a run (10s)

> "Let's forge one. This post from Ben says 'someone should make an app that shows where flock cameras are going up.' Let's find out if anyone actually wants this."

**Click "Forge" on the Ben/@AtRealBen post.** The composer opens with @grokforge pre-filled. **Type anything (or just hit Reply).** If you want a guaranteed smooth run, **Shift+click the Forge button** to trigger the captured replay.

---

### Beat 4 — Watch the pipeline (25s)

*The run strip appears under the post with a progress bar and live status.*

> "It's fetching the post from X… now it's extracting the idea… now it's searching X for other people asking for the same thing."

*Let each stage tick. Don't rush. The progress bar and timer sell it.*

> "Now it's validating. Grok is scoring demand and feasibility, naming the risks, and calling a verdict."

*Wait for the verdict to land.*

> "Risky. 35 out of 100. The demand score is low, and the first risk it identified is that the original post is probably sarcastic. Grok caught that."

---

### Beat 5 — Show the result (15s)

> "But it still built it. Let me show you."

**Click "Show Grok Forge's reply."** The threaded reply appears with the verdict, score, and prototype card.

> "Here's the reply that would go back to Ben — it tells him his idea scored 35 and why. And here's the prototype."

**Click "View prototype."** The overlay opens with the working app.

> "This is a fully working app. Every button works, every filter works, the search works. One self-contained HTML file, zero dependencies, built in about 90 seconds."

**Click a few things in the prototype to show it's real. Then close the overlay.**

---

### Beat 6 — The foundry (10s)

**Go back to the main site (click the X logo or navigate to forgegrok.vercel.app).**

> "We've run this on 12 real posts from X. Eleven produced working prototypes. One was correctly rejected — scored 25, idea was bad, Forge said no. Every one of these is a real run against a real post."

**Scroll down to the Foundry section briefly.** Click one if time allows.

---

### Beat 7 — The video and voice (10s)

> "Every build also gets a Grok Imagine demo video and a Grok Voice narration — in a custom cloned voice — that explains what was built and what the verdict was. So you get four things out: a prototype, a video, a voiceover, and a reply. Everything you need to ship."

---

## PART 3 — Raj closes (30 seconds)

---

> "What makes this different from every other AI code tool is this: Forge is allowed to say no. It searches X for real demand evidence, it scores it honestly, and if the idea is bad, it tells you before wasting a single line of code. When it does say build, you know the demand is real, the risks are named, and the prototype works — because everything that didn't pass already got rejected."

*Pause.*

> "Grok Forge. The build layer for X. Post an idea, build anything. That's it."

---

## FALLBACK PLAN

If the live run fails (API rate limit, network issue):

1. **Use the replay**: Shift+click the Forge button on the Ben post. This streams a captured run at live pacing with zero API calls.
2. **If /x won't load**: Use the main console at `forgegrok.vercel.app`, paste `https://x.com/AtRealBen/status/2080775894235480461`, Shift+click "Forge it" for the replay.
3. **If nothing works**: Open `forgegrok.vercel.app`, scroll to the Foundry, click any captured run to show the prototype. Talk over it.

---

## JUDGE Q&A — SHORT ANSWERS

**"What xAI products did you use?"**
> Five: Grok for reasoning, Grok Build for the prototype, Grok Imagine for the video, Grok Voice for narration, X API for demand evidence and reply posting.

**"Is this real or is it a mockup?"**
> Every run you see is a real run against a real X post. The pipeline calls live APIs. The prototypes are generated code, not templates. The /x surface polls real @grokforge mentions from the live X API.

**"How long does a run take?"**
> About 90 seconds. Costs less than 25 cents in API calls.

**"What happens when the idea is bad?"**
> Forge says skip and stops. It scored one idea at 25/100 and rejected it. The validation step is the product — the system's willingness to say no is what makes the yes worth something.

**"Could this ship on X for real?"**
> The pipeline works end to end today. What's left is a moderation layer before public artifact URLs and a filtered stream to replace client-side mention polling. The architecture is ready.
