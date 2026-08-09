"use client";

// The X app shell. Owns the one live pipeline run the surface can have in
// flight, plus which post is composing, which threads are attached, and which
// prototype is open.

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { XPost } from "@forge/artifact-schema";
import { useForgeRun } from "@/components/useForgeRun";
import { loadCaptureAssets, type CaptureAssets } from "./foundry-assets";
import { RightRail, type TrendItem } from "./RightRail";
import { Sidebar, type XView } from "./Sidebar";
import { Timeline } from "./Timeline";
import {
  REPLAY_POST_ID,
  X,
  buildTimeline,
  fromRunState,
  type CaptureLite,
  type ForgeReply,
  type TimelineItem,
} from "./x-data";

// The overlay pulls in the Tailwind runtime — keep it out of the first load.
const PrototypeOverlay = dynamic(() => import("./PrototypeOverlay"), {
  ssr: false,
});

function focusPost(id: string) {
  window.setTimeout(() => {
    document
      .getElementById(`x-post-${id}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, 80);
}

export function Shell({ captures }: { captures: CaptureLite[] }) {
  const { state, start } = useForgeRun();

  const [view, setView] = useState<XView>("home");
  const [assets, setAssets] = useState<Record<string, CaptureAssets>>({});
  const [extras, setExtras] = useState<TimelineItem[]>([]);
  const [composingId, setComposingId] = useState<string | null>(null);
  const [openThreads, setOpenThreads] = useState<Record<string, boolean>>({});
  const [results, setResults] = useState<Record<string, ForgeReply>>({});
  const [runErrors, setRunErrors] = useState<Record<string, string>>({});
  const [runPostId, setRunPostId] = useState<string | null>(null);
  const [overlay, setOverlay] = useState<ForgeReply | null>(null);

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

  const visible = useMemo(
    () =>
      view === "forge"
        ? items.filter((item) => Boolean(replyFor(item)))
        : items,
    [items, view, replyFor],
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

  // The overlay holds a snapshot, so its document is re-read from the archive
  // on every render — a payload that lands after the click still opens it.
  const overlayHtml =
    overlay?.prototypeHtml ??
    (overlay?.slug ? assets[overlay.slug]?.prototypeHtml ?? null : null);

  return (
    <div
      className="min-h-screen"
      style={{ background: X.ground, color: X.ink, fontFamily: X.font }}
    >
      <div className="mx-auto flex w-full max-w-[1265px] justify-center">
        <Sidebar view={view} onView={setView} />

        <Timeline
          view={view}
          items={visible}
          replyFor={replyFor}
          openThreads={openThreads}
          composingId={composingId}
          runPostId={runPostId}
          runState={state}
          runErrors={runErrors}
          onCompose={setComposingId}
          onCancelCompose={() => setComposingId(null)}
          onSubmit={submit}
          onToggleThread={toggleThread}
          onOpenPrototype={openPrototype}
        />

        <RightRail onForge={forgeMention} trends={trends} onOpenTrend={openTrend} />
      </div>

      {overlay && overlayHtml ? (
        <PrototypeOverlay
          name={overlay.name}
          tagline={overlay.tagline}
          html={overlayHtml}
          onClose={() => setOverlay(null)}
        />
      ) : null}
    </div>
  );
}
