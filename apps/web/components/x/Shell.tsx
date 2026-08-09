"use client";

// The X app shell. Owns the one live pipeline run the surface can have in
// flight, plus which post is composing, which threads are attached, and which
// prototype is open.

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { XPost } from "@forge/artifact-schema";
import type { XMention } from "@forge/x";
import { useForgeRun } from "@/components/useForgeRun";
import type { BuildItem } from "./BuildsView";
import { loadCaptureAssets, type CaptureAssets } from "./foundry-assets";
import { MentionStrip, type MentionWatchProps } from "./MentionWatch";
import { RightRail, type TrendItem } from "./RightRail";
import { Sidebar, type XView } from "./Sidebar";
import { Timeline, type TimelineTab } from "./Timeline";
import { useForkRun, type ForkThread } from "./useForkRun";
import { useMentions } from "./useMentions";
import {
  REPLAY_POST_ID,
  X,
  buildTimeline,
  fromRunState,
  toDoc,
  toResult,
  type CaptureLite,
  type ForgeDoc,
  type ForgeReply,
  type TimelineItem,
} from "./x-data";

// The overlay pulls in the Tailwind runtime — keep it out of the first load.
const PrototypeOverlay = dynamic(() => import("./PrototypeOverlay"), {
  ssr: false,
});

// Docs are a click most sessions never make; the panel loads when one does.
const DocsOverlay = dynamic(() => import("./DocsOverlay"), { ssr: false });

function focusPost(id: string) {
  window.setTimeout(() => {
    document
      .getElementById(`x-post-${id}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, 80);
}

export function Shell({ captures }: { captures: CaptureLite[] }) {
  const { state, start } = useForgeRun();
  const { forks, startFork } = useForkRun();

  const [view, setView] = useState<XView>("home");
  const [tab, setTab] = useState<TimelineTab>("foryou");
  const [assets, setAssets] = useState<Record<string, CaptureAssets>>({});
  const [extras, setExtras] = useState<TimelineItem[]>([]);
  const [composingId, setComposingId] = useState<string | null>(null);
  const [openThreads, setOpenThreads] = useState<Record<string, boolean>>({});
  const [results, setResults] = useState<Record<string, ForgeReply>>({});
  const [runErrors, setRunErrors] = useState<Record<string, string>>({});
  const [runPostId, setRunPostId] = useState<string | null>(null);
  const [overlay, setOverlay] = useState<ForgeReply | null>(null);
  const [docsFor, setDocsFor] = useState<ForgeReply | null>(null);
  const [autoForge, setAutoForge] = useState(false);
  const [mentionsOpen, setMentionsOpen] = useState(false);

  // Relative stamps need a clock the server does not have. Taking it once per
  // render keeps every row in a paint agreeing, with no timer anywhere; before
  // mount the rows fall back to the absolute date, so hydration matches.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const now = mounted ? Date.now() : null;

  // Switching views swaps the whole center column for one of a different
  // height, and the window keeps its scroll offset across the swap — clamped to
  // whatever the new column can reach. Builds would open partway down its grid
  // after a scrolled timeline, and Home would come back somewhere it was never
  // left. Skipped on the first pass so a deep link keeps the post it aimed at.
  const viewedOnce = useRef(false);
  useEffect(() => {
    if (!viewedOnce.current) {
      viewedOnce.current = true;
      return;
    }
    window.scrollTo({ top: 0 });
  }, [view]);

  // Runs whose outcome has already been folded into state — a finished run
  // keeps emitting the same terminal state, and it must land exactly once.
  const settled = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!runPostId || state.phase !== "result") return;
    if (settled.current.has(runPostId)) return;
    settled.current.add(runPostId);

    if (state.error) {
      setRunErrors((prev) => ({ ...prev, [runPostId]: state.error ?? "" }));
      return;
    }
    const reply = fromRunState(state);
    if (!reply) {
      setRunErrors((prev) => ({
        ...prev,
        [runPostId]: "The forge finished without a verdict. Run it again.",
      }));
      return;
    }
    setResults((prev) => ({ ...prev, [runPostId]: reply }));
    setOpenThreads((prev) => ({ ...prev, [runPostId]: true }));
  }, [state, runPostId]);

  // Pull the capture payloads on the first idle frame: they are a lazy chunk,
  // so they cost nothing on first load, and by the time a thread opens they
  // are already in memory.
  const wantAssets = useRef(false);
  const ensureAssets = useCallback(() => {
    if (wantAssets.current) return;
    wantAssets.current = true;
    void loadCaptureAssets().then((map) => {
      setAssets(Object.fromEntries(map));
    });
  }, []);

  useEffect(() => {
    const idle = window.requestIdleCallback
      ? window.requestIdleCallback(() => ensureAssets())
      : window.setTimeout(ensureAssets, 1200);
    return () => {
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
    };
  }, [ensureAssets]);

  const timeline = useMemo<TimelineItem[]>(() => buildTimeline(captures), [captures]);
  const items = useMemo<TimelineItem[]>(() => [...extras, ...timeline], [extras, timeline]);

  const replyFor = useCallback(
    (item: TimelineItem): ForgeReply | null => {
      const live = results[item.post.id];
      if (live) return live;
      const captured = item.captured;
      if (!captured) return null;
      const payload = captured.slug ? assets[captured.slug] : undefined;
      // Until the archive chunk lands, the reply renders without its payload —
      // `hasPrototype` keeps the card in place so nothing flickers.
      return payload
        ? {
            ...captured,
            prototypeHtml: payload.prototypeHtml,
            heroDataUri: payload.heroDataUri,
          }
        : captured;
    },
    [results, assets],
  );

  // Following is the forged feed: posts @grokforge has already answered, plus
  // whatever is being forged right now so a run started here does not vanish
  // out from under the person watching it.
  const forgedOnly = view === "forge" || tab === "following";
  const visible = useMemo(
    () =>
      forgedOnly
        ? items.filter(
            (item) => Boolean(replyFor(item)) || item.post.id === runPostId,
          )
        : items,
    [items, forgedOnly, replyFor, runPostId],
  );

  const trends = useMemo<TrendItem[]>(
    () =>
      timeline
        .filter((item) => item.captured)
        .slice(0, 5)
        .map((item) => ({
          postId: item.post.id,
          name: item.captured?.name ?? "",
          author: item.post.authorUsername,
          verdict: item.captured?.verdict ?? "risky",
          score: item.captured?.score ?? 0,
        })),
    [timeline],
  );

  const submit = useCallback(
    (item: TimelineItem, replay: boolean) => {
      const id = item.post.id;
      setComposingId(null);
      setRunErrors((prev) => {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });

      // A captured run already holds the answer — attach the reply, no call.
      if (!item.runnable) {
        ensureAssets();
        setOpenThreads((prev) => ({ ...prev, [id]: true }));
        focusPost(id);
        return;
      }

      settled.current.delete(id);
      setOpenThreads((prev) => ({ ...prev, [id]: false }));
      setRunPostId(id);
      void start(item.post.url, { replay: replay && id === REPLAY_POST_ID });
    },
    [start, ensureAssets],
  );

  // Handed a post by the mention watcher: put it at the top of the timeline and
  // forge it for real.
  const forgeMention = useCallback(
    (post: XPost) => {
      const id = post.id;
      setView("home");
      const known =
        timeline.some((item) => item.post.id === id) ||
        extras.some((item) => item.post.id === id);
      if (!known) {
        setExtras((prev) => [
          { post, captured: null, runnable: true },
          ...prev,
        ]);
      }
      setComposingId(null);
      settled.current.delete(id);
      setRunErrors((prev) => {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setOpenThreads((prev) => ({ ...prev, [id]: false }));
      setRunPostId(id);
      void start(post.url);
      focusPost(id);
    },
    [extras, timeline, start],
  );

  // Auto-forge: a mention lands and the run starts itself. Every parent post
  // fires at most once — the set below remembers what has already been claimed,
  // including the backlog the first poll returns — and while a run is in flight
  // arrivals are skipped rather than queued, leaving the manual button.
  const autoClaimed = useRef<Set<string>>(new Set());
  const onMentionBatch = useCallback(
    (entries: XMention[], announced: boolean) => {
      if (!announced) {
        for (const entry of entries) {
          autoClaimed.current.add((entry.parent ?? entry.mention).id);
        }
        return;
      }
      if (!autoForge || state.phase === "running") return;
      for (const entry of entries) {
        const target = entry.parent ?? entry.mention;
        if (autoClaimed.current.has(target.id)) continue;
        autoClaimed.current.add(target.id);
        forgeMention(target);
        return;
      }
    },
    [autoForge, state.phase, forgeMention],
  );

  const { mentions, fresh } = useMentions(onMentionBatch);

  const watch: MentionWatchProps = {
    mentions,
    fresh,
    auto: autoForge,
    onAuto: setAutoForge,
    onForge: forgeMention,
  };

  // Stage control. `?post=<id>` scrolls to a post and opens its composer;
  // `?autoplay=replay` runs the captured stream on the flock post outright.
  const deepLinked = useRef(false);
  useEffect(() => {
    if (deepLinked.current) return;
    deepLinked.current = true;

    const params = new URLSearchParams(window.location.search);
    if (params.get("autoplay") === "replay") {
      const target = items.find((item) => item.post.id === REPLAY_POST_ID);
      if (target) {
        focusPost(REPLAY_POST_ID);
        submit(target, true);
        return;
      }
    }

    const postId = params.get("post");
    if (!postId || !items.some((item) => item.post.id === postId)) return;
    setComposingId(postId);
    focusPost(postId);
  }, [items, submit]);

  const openTrend = useCallback(
    (postId: string) => {
      ensureAssets();
      setOpenThreads((prev) => ({ ...prev, [postId]: true }));
      focusPost(postId);
    },
    [ensureAssets],
  );

  const toggleThread = useCallback(
    (id: string) => {
      ensureAssets();
      setOpenThreads((prev) => ({ ...prev, [id]: !prev[id] }));
    },
    [ensureAssets],
  );

  const openPrototype = useCallback(
    (reply: ForgeReply) => {
      ensureAssets();
      setOverlay(reply);
    },
    [ensureAssets],
  );

  // Overlays and downloads hold snapshots taken at click time, so the archive is
  // re-read through here on every use: a payload that lands after the click
  // still opens, still downloads, still documents.
  const hydrate = useCallback(
    (reply: ForgeReply): ForgeReply => {
      if (reply.prototypeHtml || !reply.slug) return reply;
      const payload = assets[reply.slug];
      if (!payload) return reply;
      return {
        ...reply,
        prototypeHtml: payload.prototypeHtml,
        heroDataUri: reply.heroDataUri ?? payload.heroDataUri,
      };
    },
    [assets],
  );

  /**
   * The same hydration, for the two actions that cannot re-render their way to
   * a payload: a download and a fork each need the document in hand at the
   * moment they fire, so they wait on the archive chunk rather than no-op if the
   * click beat it. `loadCaptureAssets` memoizes, so this costs a microtask once
   * the chunk is in.
   */
  const resolve = useCallback(
    async (reply: ForgeReply): Promise<ForgeReply> => {
      const local = hydrate(reply);
      if (local.prototypeHtml || !local.slug) return local;
      const payload = (await loadCaptureAssets()).get(local.slug);
      return payload
        ? {
            ...local,
            prototypeHtml: payload.prototypeHtml,
            heroDataUri: local.heroDataUri ?? payload.heroDataUri,
          }
        : local;
    },
    [hydrate],
  );

  const openDocs = useCallback(
    (reply: ForgeReply) => {
      ensureAssets();
      setDocsFor(reply);
    },
    [ensureAssets],
  );

  /**
   * CODE. The archive stores documents without the Tailwind runtime, so the
   * file that leaves here is re-assembled first — what downloads has to open
   * standalone, offline, with no network of any kind. The splice module is
   * imported at click time: it carries the runtime, and the point of keeping the
   * prototype viewer lazy was to keep that out of the first load.
   */
  const downloadCode = useCallback(
    (reply: ForgeReply) => {
      ensureAssets();
      void (async () => {
        const html = (await resolve(reply)).prototypeHtml;
        if (!html) return;
        const { withPrototypeRuntime } = await import("@/lib/proto-runtime");
        const blob = new Blob([withPrototypeRuntime(html)], {
          type: "text/html;charset=utf-8",
        });
        const href = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = href;
        anchor.download = reply.filename;
        anchor.rel = "noopener";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        // Safari needs the object URL to outlive the click by a beat.
        window.setTimeout(() => URL.revokeObjectURL(href), 4000);
      })();
    },
    [ensureAssets, resolve],
  );

  const forkThreads = useMemo(() => {
    const groups: Record<string, ForkThread[]> = {};
    for (const fork of forks) {
      (groups[fork.parentId] ??= []).push(fork);
    }
    return groups;
  }, [forks]);

  const forkBusy = useMemo(
    () => forks.some((fork) => fork.state.phase === "running"),
    [forks],
  );

  /**
   * FORK. A capture never kept the run that produced it, so the branch point is
   * reconstructed from what it did keep — `toResult` rebuilds a well-formed
   * `ForgeRunResult` from either a live run or an archived entry, which is what
   * lets a two-week-old FOUNDRY build be forked on the same call as one forged
   * a second ago. Version numbers count off the post, not the parent, so a fork
   * of a fork still reads as the next one down the thread.
   */
  const forkBuild = useCallback(
    (postId: string, parent: ForgeReply, instruction: string) => {
      ensureAssets();
      const version = (forkThreads[postId]?.length ?? 0) + 2;
      setOpenThreads((prev) => ({ ...prev, [postId]: true }));
      void (async () => {
        const base = toResult(await resolve(parent));
        if (!base) return;
        await startFork({ postId, name: parent.name, version }, base, instruction);
      })();
    },
    [ensureAssets, resolve, forkThreads, startFork],
  );

  // Builds is the shelf of everything with a working prototype behind it —
  // `items`, not `timeline`, so a post forged from a live @grokforge mention
  // lands on the shelf too instead of only the curated feed's captures.
  const builds = useMemo<BuildItem[]>(() => {
    const out: BuildItem[] = [];
    for (const item of items) {
      const reply = replyFor(item);
      if (!reply?.hasPrototype) continue;
      out.push({
        postId: item.post.id,
        author: item.post.authorUsername,
        reply,
      });
    }
    return out;
  }, [items, replyFor]);

  // Hero images live in the lazy archive chunk; the grid is nothing without them.
  useEffect(() => {
    if (view === "builds") ensureAssets();
  }, [view, ensureAssets]);

  const overlayHtml = overlay ? hydrate(overlay).prototypeHtml : null;
  const doc: ForgeDoc | null = docsFor ? toDoc(hydrate(docsFor)) : null;

  return (
    <div
      className="min-h-screen"
      style={{ background: X.ground, color: X.ink, fontFamily: X.font }}
    >
      <div className="mx-auto flex w-full max-w-[1265px] justify-center">
        <Sidebar view={view} onView={setView} />

        <Timeline
          view={view}
          tab={tab}
          onTab={setTab}
          items={visible}
          replyFor={replyFor}
          openThreads={openThreads}
          composingId={composingId}
          runPostId={runPostId}
          runState={state}
          runErrors={runErrors}
          now={now}
          mentionStrip={
            <MentionStrip
              {...watch}
              open={mentionsOpen}
              onOpen={setMentionsOpen}
            />
          }
          forkThreads={forkThreads}
          forkBusy={forkBusy}
          builds={builds}
          onCompose={setComposingId}
          onCancelCompose={() => setComposingId(null)}
          onSubmit={submit}
          onToggleThread={toggleThread}
          onOpenPrototype={openPrototype}
          onDownloadCode={downloadCode}
          onOpenDocs={openDocs}
          onFork={forkBuild}
        />

        <RightRail watch={watch} trends={trends} onOpenTrend={openTrend} />
      </div>

      {overlay && overlayHtml ? (
        <PrototypeOverlay
          name={overlay.name}
          tagline={overlay.tagline}
          html={overlayHtml}
          onClose={() => setOverlay(null)}
        />
      ) : null}

      {doc ? <DocsOverlay doc={doc} onClose={() => setDocsFor(null)} /> : null}
    </div>
  );
}
