"use client";

// One timeline post, plus everything that can hang off it: the @grokforge
// composer, a live run strip, and the forged reply thread.

import type { ForgeRunState } from "@/components/useForgeRun";
import { Action, Avatar, RichText } from "./bits";
import { Composer } from "./Composer";
import { ForgeThread, ForkPending } from "./ForgeThread";
import { RunStrip } from "./RunStrip";
import type { ForkThread } from "./useForkRun";
import {
  IconAnvil,
  IconLike,
  IconMore,
  IconReply,
  IconRepost,
  IconViews,
} from "./icons";
import {
  X,
  displayName,
  isHandleFallback,
  postDate,
  xCount,
  xTimeAgo,
  type ForgeReply,
  type TimelineItem,
} from "./x-data";

export interface XPostRowProps {
  item: TimelineItem;
  /** captured or freshly forged reply, when one exists */
  reply: ForgeReply | null;
  threadOpen: boolean;
  composing: boolean;
  running: boolean;
  runState: ForgeRunState | null;
  runError: string | null;
  /** client clock for relative stamps; null until the shell has mounted */
  now: number | null;
  /** forks of this post's build, oldest first */
  forks: ForkThread[];
  /** a fork is streaming somewhere on the surface */
  forkBusy: boolean;
  onCompose: () => void;
  onCancelCompose: () => void;
  onSubmit: (replay: boolean) => void;
  onToggleThread: () => void;
  onOpenPrototype: (reply: ForgeReply) => void;
  onDownloadCode: (reply: ForgeReply) => void;
  onOpenDocs: (reply: ForgeReply) => void;
  onFork: (parent: ForgeReply, instruction: string) => void;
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
  now,
  forks,
  forkBusy,
  onCompose,
  onCancelCompose,
  onSubmit,
  onToggleThread,
  onOpenPrototype,
  onDownloadCode,
  onOpenDocs,
  onFork,
}: XPostRowProps) {
  const { post } = item;
  const connected = threadOpen || composing || running || Boolean(runError);
  const seed = seedOf(post.id);
  const handle = post.authorUsername;
  const name = displayName(post.authorName, handle);
  // Before mount the absolute date is the only stamp both sides can agree on;
  // the relative one takes over on the client's first paint.
  const stamp = now === null ? postDate(post.createdAt) : xTimeAgo(post.createdAt, now);

  return (
    <article
      id={`x-post-${post.id}`}
      className="border-b transition-colors hover:bg-[rgba(231,233,234,0.03)]"
      style={{ borderColor: X.border }}
    >
      <div className="flex gap-3 px-4 pt-3">
        <div className="flex w-10 shrink-0 flex-col items-center">
          <Avatar name={post.authorName} seed={handle} />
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
              {name}
            </span>
            {isHandleFallback(name, handle) ? null : (
              <span className="truncate" style={{ color: X.dim }}>
                @{handle}
              </span>
            )}
            <span style={{ color: X.dim }}>·</span>
            <span className="shrink-0" style={{ color: X.dim }}>
              {stamp}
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
              count={xCount(post.metrics.replies)}
              tone="blue"
              onClick={onCompose}
            />
            <Action
              icon={<IconRepost />}
              label="Repost"
              count={xCount(post.metrics.reposts)}
              tone="green"
            />
            <Action
              icon={<IconLike />}
              label="Like"
              count={xCount(post.metrics.likes)}
              tone="red"
            />
            {/* The narrowest phones cannot hold five actions and the Forge
                affordance at once — views is the one X itself sheds first. */}
            <span className="hidden min-[500px]:block">
              <Action
                icon={<IconViews />}
                label="Views"
                count={xCount(post.metrics.impressions)}
                tone="blue"
              />
            </span>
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

      {/* Everything between the post and its reply sits on the same 2px rail
          the avatar column draws: left 35px puts its center on 36px, which is
          the 16px gutter plus half of the 40px avatar. A run strip has no
          avatar of its own, so the rail carries straight through it; the
          composer draws its own segment and stops at the viewer's avatar. */}
      {connected ? (
        <div className="relative">
          {running || runError ? (
            <span
              aria-hidden
              className="absolute bottom-0 left-[35px] top-0 w-[2px] rounded-full"
              style={{ background: X.border }}
            />
          ) : null}

          {composing ? (
            <Composer
              replyingTo={handle}
              onSubmit={onSubmit}
              onCancel={onCancelCompose}
              busy={running}
            />
          ) : null}

          {running && runState ? <RunStrip state={runState} /> : null}

          {!running && runError ? (
            <RunStrip state={runState ?? EMPTY_RUN} error={runError} />
          ) : null}
        </div>
      ) : null}

      {threadOpen && reply ? (
        <ForgeThread
          reply={reply}
          seed={seed}
          canFork={Boolean(reply.post)}
          forkBusy={forkBusy}
          onOpenPrototype={() => onOpenPrototype(reply)}
          onDownloadCode={() => onDownloadCode(reply)}
          onOpenDocs={() => onOpenDocs(reply)}
          onFork={(instruction) => onFork(reply, instruction)}
        />
      ) : null}

      {/* Forks hang off the same thread, each one version further down. A fork
          in flight shows the run strip the first build showed; once it lands it
          becomes an ordinary Forge reply, forkable in its own right. */}
      {threadOpen && reply
        ? forks.map((fork) => {
            const forked = fork.reply;
            if (!forked) return <ForkPending key={fork.key} fork={fork} />;
            return (
              <ForgeThread
                key={fork.key}
                reply={forked}
                seed={seed + fork.version}
                canFork={Boolean(forked.post)}
                forkBusy={forkBusy}
                onOpenPrototype={() => onOpenPrototype(forked)}
                onDownloadCode={() => onDownloadCode(forked)}
                onOpenDocs={() => onOpenDocs(forked)}
                onFork={(instruction) => onFork(forked, instruction)}
              />
            );
          })
        : null}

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
