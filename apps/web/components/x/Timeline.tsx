"use client";

// The center column: X's sticky header, the standing composer, and the rows.

import type { ForgeRunState } from "@/components/useForgeRun";
import { ViewerAvatar } from "./bits";
import type { XView } from "./Sidebar";
import { XPostRow } from "./XPostRow";
import { X, type ForgeReply, type TimelineItem } from "./x-data";

const TABS = ["For you", "Following"] as const;

interface TimelineProps {
  view: XView;
  items: TimelineItem[];
  replyFor: (item: TimelineItem) => ForgeReply | null;
  openThreads: Record<string, boolean>;
  composingId: string | null;
  runPostId: string | null;
  runState: ForgeRunState;
  runErrors: Record<string, string>;
  onCompose: (id: string) => void;
  onCancelCompose: () => void;
  onSubmit: (item: TimelineItem, replay: boolean) => void;
  onToggleThread: (id: string) => void;
  onOpenPrototype: (reply: ForgeReply) => void;
}

export function Timeline({
  view,
  items,
  replyFor,
  openThreads,
  composingId,
  runPostId,
  runState,
  runErrors,
  onCompose,
  onCancelCompose,
  onSubmit,
  onToggleThread,
  onOpenPrototype,
}: TimelineProps) {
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
          <h1 className="text-[20px] font-extrabold" style={{ color: X.ink }}>
            {view === "forge" ? "Forge" : "Home"}
          </h1>
        </div>
        <div className="flex border-b" style={{ borderColor: X.border }}>
          {TABS.map((tab, index) => (
            <button
              key={tab}
              type="button"
              className="relative flex h-[53px] flex-1 items-center justify-center text-[15px] transition-colors hover:bg-[rgba(231,233,234,0.03)]"
              style={{
                color: index === 0 ? X.ink : X.dim,
                fontWeight: index === 0 ? 700 : 400,
              }}
            >
              {tab}
              {index === 0 ? (
                <span
                  aria-hidden
                  className="absolute bottom-0 h-1 w-14 rounded-full"
                  style={{ background: X.blue }}
                />
              ) : null}
            </button>
          ))}
        </div>
      </div>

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
            style={{ background: X.blue, color: "#ffffff" }}
          >
            Post
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="px-4 py-10 text-[15px]" style={{ color: X.dim }}>
          Nothing forged yet. Reply to a post with @grokforge to start a run.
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
            onCompose={() => onCompose(id)}
            onCancelCompose={onCancelCompose}
            onSubmit={(replay) => onSubmit(item, replay)}
            onToggleThread={() => onToggleThread(id)}
            onOpenPrototype={onOpenPrototype}
          />
        );
      })}

      <div className="h-24" />
    </main>
  );
}
