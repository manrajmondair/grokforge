"use client";

// The center column: X's sticky header, the standing composer, and the rows.
// Forge-owned views (Forge, Builds) title in the orange accent; Home stays X's.

import type { ReactNode } from "react";
import type { ForgeRunState } from "@/components/useForgeRun";
import { ViewerAvatar } from "./bits";
import { BuildsView, type BuildItem } from "./BuildsView";
import type { XView } from "./Sidebar";
import type { ForkThread } from "./useForkRun";
import { XPostRow } from "./XPostRow";
import { X, type ForgeReply, type TimelineItem } from "./x-data";

const NO_FORKS: ForkThread[] = [];

/** Following is real here: it is the feed of posts the forge has answered. */
export type TimelineTab = "foryou" | "following";

const TABS: ReadonlyArray<{ id: TimelineTab; label: string }> = [
  { id: "foryou", label: "For you" },
  { id: "following", label: "Following" },
];

interface TimelineProps {
  view: XView;
  tab: TimelineTab;
  onTab: (tab: TimelineTab) => void;
  items: TimelineItem[];
  replyFor: (item: TimelineItem) => ForgeReply | null;
  openThreads: Record<string, boolean>;
  composingId: string | null;
  runPostId: string | null;
  runState: ForgeRunState;
  runErrors: Record<string, string>;
  now: number | null;
  mentionStrip: ReactNode;
  /** finished and in-flight forks, keyed by the post they hang under */
  forkThreads: Record<string, ForkThread[]>;
  /** a fork is streaming somewhere on the surface */
  forkBusy: boolean;
  /** every build with a prototype, for the Builds tab */
  builds: BuildItem[];
  onCompose: (id: string) => void;
  onCancelCompose: () => void;
  onSubmit: (item: TimelineItem, replay: boolean) => void;
  onToggleThread: (id: string) => void;
  onOpenPrototype: (reply: ForgeReply) => void;
  onDownloadCode: (reply: ForgeReply) => void;
  onOpenDocs: (reply: ForgeReply) => void;
  onFork: (postId: string, parent: ForgeReply, instruction: string) => void;
}

export function Timeline({
  view,
  tab,
  onTab,
  items,
  replyFor,
  openThreads,
  composingId,
  runPostId,
  runState,
  runErrors,
  now,
  mentionStrip,
  forkThreads,
  forkBusy,
  builds,
  onCompose,
  onCancelCompose,
  onSubmit,
  onToggleThread,
  onOpenPrototype,
  onDownloadCode,
  onOpenDocs,
  onFork,
}: TimelineProps) {
  const forgedOnly = view === "forge" || tab === "following";
  const isForgeView = view === "forge";
  const buildsView = view === "builds";

  if (buildsView) {
    return (
      <main
        className="min-h-screen w-full min-w-0 max-w-[600px] border-x"
        style={{ borderColor: X.border }}
      >
        <div
          className="sticky top-0 z-20 border-b backdrop-blur-md"
          style={{ background: "rgba(0,0,0,0.65)", borderColor: X.border }}
        >
          <div className="flex h-[53px] flex-col justify-center px-4">
            <h1
              className="text-[20px] font-extrabold leading-6"
              style={{ color: X.xaiOrange }}
            >
              Builds
            </h1>
            <p className="text-[13px] leading-4" style={{ color: X.dim }}>
              {builds.length} {builds.length === 1 ? "build" : "builds"}
            </p>
          </div>
        </div>

        <BuildsView builds={builds} onOpen={onOpenPrototype} />
        <div className="h-24" />
      </main>
    );
  }

  return (
    <main
      className="min-h-screen w-full min-w-0 max-w-[600px] border-x"
      style={{ borderColor: X.border }}
    >
      <div
        className="sticky top-0 z-20 backdrop-blur-md"
        style={{ background: "rgba(0,0,0,0.65)" }}
      >
        <div className="flex h-[53px] items-center px-4">
          <h1
            className="text-[20px] font-extrabold"
            style={{ color: isForgeView ? X.xaiOrange : X.ink }}
          >
            {isForgeView ? "Forge" : "Home"}
          </h1>
        </div>
        <div className="flex border-b" style={{ borderColor: X.border }}>
          {TABS.map(({ id, label }) => {
            const active = id === tab;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => onTab(id)}
                className="relative flex h-[53px] flex-1 items-center justify-center text-[15px] transition-colors hover:bg-[rgba(231,233,234,0.03)]"
                style={{
                  color: active ? X.ink : X.dim,
                  fontWeight: active ? 700 : 400,
                }}
              >
                {label}
                {active ? (
                  <span
                    aria-hidden
                    className="absolute bottom-0 h-1 w-14 rounded-full"
                    style={{ background: isForgeView ? X.xaiOrange : X.blue }}
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {mentionStrip}

      <div
        className="flex gap-3 border-b px-4 py-3"
        style={{ borderColor: X.border }}
      >
        <ViewerAvatar />
        <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
          <span className="truncate text-[20px]" style={{ color: X.dim }}>
            What is happening?!
          </span>
          <button
            type="button"
            className="h-9 shrink-0 rounded-full px-4 text-[15px] font-bold transition-opacity hover:opacity-90"
            style={{ background: X.blue, color: X.white }}
          >
            Post
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="px-4 py-10 text-[15px] leading-5" style={{ color: X.dim }}>
          {forgedOnly
            ? "Nothing forged yet — reply @grokforge to any post here and it shows up in this tab."
            : "Nothing to show. Reply to a post with @grokforge to start a run."}
        </p>
      ) : null}

      {items.map((item) => {
        const id = item.post.id;
        return (
          <XPostRow
            key={id}
            item={item}
            reply={replyFor(item)}
            threadOpen={Boolean(openThreads[id])}
            composing={composingId === id}
            running={runPostId === id && runState.phase === "running"}
            runState={runPostId === id ? runState : null}
            runError={runErrors[id] ?? null}
            now={now}
            forks={forkThreads[id] ?? NO_FORKS}
            forkBusy={forkBusy}
            onCompose={() => onCompose(id)}
            onCancelCompose={onCancelCompose}
            onSubmit={(replay) => onSubmit(item, replay)}
            onToggleThread={() => onToggleThread(id)}
            onOpenPrototype={onOpenPrototype}
            onDownloadCode={onDownloadCode}
            onOpenDocs={onOpenDocs}
            onFork={(parent, instruction) => onFork(id, parent, instruction)}
          />
        );
      })}

      <div className="h-24" />
    </main>
  );
}
