"use client";

// Transport for the @grokforge mention feed. One poll loop serves the whole
// surface — the right-rail card on desktop and the collapsible strip on a
// phone read the same rows, so a second viewport never doubles the calls into
// a rate-limited search endpoint.

import { useEffect, useRef, useState } from "react";
import type { XMention } from "@forge/x";

const POLL_MS = 12_000;
const MAX_ROWS = 5;

/** How long a newly arrived row stays flashed. */
export const HIGHLIGHT_MS = 2400;

interface MentionsResponse {
  mentions: XMention[];
  newestId: string | null;
}

function isMentionsResponse(value: unknown): value is MentionsResponse {
  return (
    !!value &&
    typeof value === "object" &&
    Array.isArray((value as MentionsResponse).mentions)
  );
}

export interface MentionFeed {
  mentions: XMention[];
  /** ids currently flashing as new */
  fresh: string[];
}

/**
 * `onBatch` fires for every set of rows the poll turned up that were not
 * already on screen. `announced` is false for the very first answer — that one
 * is backlog, not news, so it neither flashes nor triggers anything.
 */
export function useMentions(
  onBatch?: (entries: XMention[], announced: boolean) => void,
): MentionFeed {
  const [mentions, setMentions] = useState<XMention[]>([]);
  const [fresh, setFresh] = useState<string[]>([]);

  // Latest-callback ref: the poll loop is mounted once, and reading the
  // callback through a ref keeps it from tearing down on every render.
  const batchRef = useRef(onBatch);
  useEffect(() => {
    batchRef.current = onBatch;
  });

  // Every in-flight poll carries the epoch it started in; a response from an
  // older epoch is dropped, so a slow request can never overwrite a newer one.
  const epochRef = useRef(0);
  const sinceRef = useRef<string | null>(null);
  const seededRef = useRef(false);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  // Every mention id this loop has ever surfaced. Kept outside React state so
  // arrivals are diffed before the update, not inside the updater — an updater
  // is allowed to run twice, and announcing a mention twice would forge twice.
  const knownRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let alive = true;

    const markFresh = (ids: string[]): void => {
      if (!ids.length) return;
      setFresh((prev) => [...prev, ...ids]);
      const timer = setTimeout(() => {
        setFresh((prev) => prev.filter((id) => !ids.includes(id)));
      }, HIGHLIGHT_MS);
      timersRef.current.push(timer);
    };

    const tick = async (): Promise<void> => {
      if (typeof document !== "undefined" && document.hidden) return;
      const epoch = ++epochRef.current;
      try {
        const since = sinceRef.current;
        const res = await fetch(
          `/api/mentions${since ? `?sinceId=${encodeURIComponent(since)}` : ""}`,
          { cache: "no-store" },
        );
        if (!res.ok) return;
        const json: unknown = await res.json();
        if (!alive || epoch !== epochRef.current || !isMentionsResponse(json)) return;

        if (typeof json.newestId === "string" && json.newestId) {
          sinceRef.current = json.newestId;
        }

        const batch = json.mentions.filter((m) => m?.mention?.id);
        const added = batch.filter((m) => !knownRef.current.has(m.mention.id));
        // The first answer is backlog, not news — it arrives without a flash.
        const announce = seededRef.current;
        if (batch.length) seededRef.current = true;
        if (!added.length) return;

        for (const entry of added) knownRef.current.add(entry.mention.id);
        if (announce) markFresh(added.map((m) => m.mention.id));
        batchRef.current?.(added, announce);
        setMentions((prev) => [...added, ...prev].slice(0, MAX_ROWS));
      } catch {
        // A dropped poll is not an error state — the next tick retries with
        // the same cursor, so the card just stays as it is.
      }
    };

    void tick();
    const interval = setInterval(() => void tick(), POLL_MS);
    const onVisible = (): void => {
      if (!document.hidden) void tick();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      alive = false;
      epochRef.current += 1;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      for (const timer of timersRef.current) clearTimeout(timer);
      timersRef.current = [];
    };
  }, []);

  return { mentions, fresh };
}
