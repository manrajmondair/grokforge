"use client";

import { useState } from "react";

/**
 * Client-only seam for a run whose deliverable is a film.
 *
 * The clip is served from our own blob store, so it is played inline rather
 * than sandboxed the way a generated prototype is — there is no untrusted
 * markup here, only bytes we uploaded ourselves.
 *
 * It is a client component for the failure path, not the happy one: a blob that
 * has been pruned or never finished uploading would otherwise leave a dead
 * player on a shared link, and only an onError handler can catch that and fall
 * back to something a reader can still act on.
 */
export function RunFilm({
  url,
  title,
  durationSec,
}: {
  url: string;
  title: string;
  durationSec?: number | null;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="panel p-6">
        <p className="text-[15px] leading-relaxed" style={{ color: "var(--ink-dim)" }}>
          The concept film for this run could not be loaded.
        </p>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-block text-[13px] transition-colors duration-150 hover:text-[color:var(--ink)]"
          style={{ color: "var(--ink-faint)" }}
        >
          Open the file directly
        </a>
      </div>
    );
  }

  return (
    <figure className="panel overflow-hidden">
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <video
        src={url}
        controls
        playsInline
        // The share page is read before it is watched; metadata is enough to
        // draw the scrubber without pulling the whole clip for every visitor.
        preload="metadata"
        aria-label={`Concept film — ${title}`}
        onError={() => setFailed(true)}
        className="block h-auto w-full"
        style={{ background: "var(--ground, #000)" }}
      />
      <figcaption
        className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-[13px]"
        style={{ borderTop: "1px solid var(--seam)", color: "var(--ink-faint)" }}
      >
        <span>{title}</span>
        <span className="mono">
          {durationSec ? `${durationSec}s · ` : ""}Grok Imagine
        </span>
      </figcaption>
    </figure>
  );
}
