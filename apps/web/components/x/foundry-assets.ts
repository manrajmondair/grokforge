"use client";

// The capture archive is ~2MB (626KB of prototype HTML, 1.3MB of hero JPEG
// data URIs). The X shell renders its timeline from a 7KB index handed down by
// the server component, and pulls the payloads through here — one dynamic
// import, one shared chunk, fetched once and memoized for the session.

export interface CaptureAssets {
  prototypeHtml: string | null;
  heroDataUri: string | null;
}

let pending: Promise<Map<string, CaptureAssets>> | null = null;

export function loadCaptureAssets(): Promise<Map<string, CaptureAssets>> {
  pending ??= import("@/lib/foundry")
    .then(
      (mod) =>
        new Map(
          mod.FOUNDRY.map((entry) => [
            entry.slug,
            {
              prototypeHtml: entry.prototypeHtml,
              heroDataUri: entry.heroDataUri ?? null,
            },
          ]),
        ),
    )
    .catch(() => {
      // A failed chunk must not poison the cache — the next open retries.
      pending = null;
      return new Map<string, CaptureAssets>();
    });
  return pending;
}
