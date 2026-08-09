"use client";

// One timeline post, plus everything that can hang off it: the @grokforge
// composer, a live run strip, and the forged reply thread.

import { compactNumber } from "@/components/demo-posts";
import type { ForgeRunState } from "@/components/useForgeRun";
import { Action, Avatar, RichText } from "./bits";
import { Composer } from "./Composer";
import { ForgeThread } from "./ForgeThread";
import { RunStrip } from "./RunStrip";
import {
  IconAnvil,
  IconLike,
  IconMore,
  IconReply,
  IconRepost,
  IconViews,
} from "./icons";
import { X, postDate, type ForgeReply, type TimelineItem } from "./x-data";

export interface XPostRowProps {
  item: TimelineItem;
  /** captured or freshly forged reply, when one exists */
  reply: ForgeReply | null;
  threadOpen: boolean;
  composing: boolean;
  running: boolean;
  runState: ForgeRunState | null;
  runError: string | null;
  onCompose: () => void;
  onCancelCompose: () => void;
  onSubmit: (replay: boolean) => void;
  onToggleThread: () => void;
  onOpenPrototype: (reply: ForgeReply) => void;
}

function seedOf(id: string): number {
  const tail = Number.parseInt(id.slice(-6), 10);
  return Number.isFinite(tail) ? tail : 7;
}

export function XPostRow({
  item,
  reply,
  threadOpen,
  composing,
  running,
  runState,
  runError,
  onCompose,
  onCancelCompose,
  onSubmit,
  onToggleThread,
  onOpenPrototype,
}: XPostRowProps) {
  const { post } = item;
  const connected = threadOpen || composing || running || Boolean(runError);
  const seed = seedOf(post.id);

  return (
    <article
      id={`x-post-${post.id}`}
      className="border-b transition-colors hover:bg-[rgba(231,233,234,0.03)]"
      style={{ borderColor: X.border }}
    >
      <div className="flex gap-3 px-4 pt-3">
        <div className="flex w-10 shrink-0 flex-col items-center">
          <Avatar name={post.authorName} seed={post.authorUsername} />
          {connected ? (
            <span
              aria-hidden
              className="mt-1 w-[2px] flex-1 rounded-full"
              style={{ background: X.border }}
            />
          ) : null}
        </div>

        <div className="min-w-0 flex-1 pb-1">
          <div className="flex items-center gap-1 text-[15px] leading-5">
            <span className="truncate font-bold" style={{ color: X.ink }}>
              {post.authorName}
            </span>
            <span className="truncate" style={{ color: X.dim }}>
              @{post.authorUsername}
            </span>
            <span style={{ color: X.dim }}>·</span>
            <span className="shrink-0" style={{ color: X.dim }}>
              {postDate(post.createdAt)}
            </span>
            <span className="ml-auto shrink-0" style={{ color: X.dim }}>
              <IconMore size={18} />
            </span>
          </div>

          <p
            className="mt-0.5 whitespace-pre-wrap text-[15px] leading-5"
            style={{ color: X.ink }}
          >
            <RichText text={post.text} />
          </p>

          {reply && !threadOpen && !running ? (
            <button
              type="button"
              onClick={onToggleThread}
              className="mt-1.5 text-[15px] leading-5 hover:underline"
              style={{ color: X.blue }}
            >
              Show Grok Forge&apos;s reply
            </button>
          ) : null}

          <div className="mt-2 flex max-w-[460px] items-center justify-between">
            <Action
              icon={<IconReply />}
              label="Reply"
              count={compactNumber(post.metrics.replies)}
              tone="blue"
              onClick={onCompose}
            />
            <Action
              icon={<IconRepost />}
              label="Repost"
              count={compactNumber(post.metrics.reposts)}
              tone="green"
            />
            <Action
              icon={<IconLike />}
              label="Like"
              count={compactNumber(post.metrics.likes)}
              tone="red"
            />
            <Action
              icon={<IconViews />}
              label="Views"
              count={compactNumber(post.metrics.impressions)}
              tone="blue"
            />
            <Action
              icon={<IconAnvil size={19} />}
              label="Forge this post"
              text="Forge"
              tone="blue"
              lit
              onClick={onCompose}
            />
          </div>
        </div>
      </div>

      {composing ? (
        <Composer
          replyingTo={post.authorUsername}
          onSubmit={onSubmit}
          onCancel={onCancelCompose}
          busy={running}
        />
      ) : null}

      {running && runState ? <RunStrip state={runState} /> : null}

      {!running && runError ? (
        <RunStrip
          state={runState ?? EMPTY_RUN}
          error={runError}
        />
      ) : null}

      {threadOpen && reply ? (
        <ForgeThread
          reply={reply}
          seed={seed}
          onOpenPrototype={() => onOpenPrototype(reply)}
        />
      ) : null}

      {threadOpen && reply ? (
        <button
          type="button"
          onClick={onToggleThread}
          className="w-full px-4 pb-3 pl-[68px] text-left text-[15px] leading-5 hover:underline"
          style={{ color: X.blue }}
        >
          Hide reply
        </button>
      ) : null}
    </article>
  );
}

/** Placeholder state for an error strip on a run that never produced stages. */
const EMPTY_RUN = {
  phase: "result",
  submittedUrl: "",
  feed: [],
  stages: {} as ForgeRunState["stages"],
  post: null,
  extraction: null,
  signals: [],
  validation: null,
  spec: null,
  prototype: null,
  heroImage: null,
  reply: null,
  result: null,
  error: null,
  startedAt: null,
  finishedAt: null,
} as ForgeRunState;
