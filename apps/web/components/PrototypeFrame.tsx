"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PrototypeArtifact } from "@forge/artifact-schema";
import { withPrototypeRuntime } from "@/lib/proto-runtime";

type Device = "desktop" | "phone";

export function PrototypeFrame({
  prototype,
  title,
}: {
  prototype: PrototypeArtifact;
  title: string;
}) {
  const [device, setDevice] = useState<Device>("desktop");
  const blobRef = useRef<string | null>(null);

  // The stored document omits the Tailwind runtime; splice it back in once
  // per document rather than on every render.
  const renderable = useMemo(
    () => withPrototypeRuntime(prototype.html),
    [prototype.html],
  );

  useEffect(
    () => () => {
      if (blobRef.current) URL.revokeObjectURL(blobRef.current);
    },
    [],
  );

  const makeBlobUrl = useCallback(() => {
    if (blobRef.current) URL.revokeObjectURL(blobRef.current);
    const url = URL.createObjectURL(
      new Blob([renderable], { type: "text/html;charset=utf-8" }),
    );
    blobRef.current = url;
    return url;
  }, [renderable]);

  function openFullScreen() {
    window.open(makeBlobUrl(), "_blank", "noopener,noreferrer");
  }

  function download() {
    const a = document.createElement("a");
    a.href = makeBlobUrl();
    a.download = prototype.filename || "prototype.html";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className="rounded-full px-2.5 py-1 text-[12px] font-medium"
            style={{ background: "var(--signal)", color: "#0a0a0a" }}
          >
            Live
          </span>
          <span className="mono text-[12px]" style={{ color: "var(--ink-dim)" }}>
            {prototype.filename}
          </span>
          <span className="mono text-[11px]" style={{ color: "var(--ink-faint)" }}>
            {prototype.html.length.toLocaleString()} B
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex overflow-hidden rounded-full border"
            style={{ borderColor: "var(--seam)" }}
          >
            {(["desktop", "phone"] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDevice(d)}
                className="px-3.5 py-2 text-[13px] font-medium transition-colors"
                style={{
                  background: device === d ? "var(--seam)" : "transparent",
                  color: device === d ? "var(--ink)" : "var(--ink-faint)",
                }}
              >
                {d}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={openFullScreen}
            className="rounded-full border px-4 py-2 text-[13px] font-medium transition-colors hover:border-[color:var(--seam-lit)]"
            style={{ borderColor: "var(--seam)", color: "var(--ink-dim)" }}
          >
            Open full screen
          </button>
          <button
            type="button"
            onClick={download}
            className="rounded-full px-4 py-2 text-[13px] font-medium"
            style={{ background: "var(--signal)", color: "#0a0a0a" }}
          >
            Download HTML
          </button>
        </div>
      </div>

      <div
        className="panel mt-4 overflow-hidden"
        style={{ background: "var(--panel)" }}
      >
        <div
          className="flex items-center gap-2 border-b px-4 py-2.5"
          style={{ borderColor: "var(--seam)" }}
        >
          <span
            className="h-2 w-2 rounded-full"
            style={{ background: "var(--seam-lit)" }}
          />
          <span
            className="h-2 w-2 rounded-full"
            style={{ background: "var(--seam-lit)" }}
          />
          <span
            className="h-2 w-2 rounded-full"
            style={{ background: "var(--seam-lit)" }}
          />
          <span
            className="mono ml-3 truncate text-[11px]"
            style={{ color: "var(--ink-faint)" }}
          >
            {title}
          </span>
        </div>

        <div
          className="flex justify-center p-0 sm:p-4"
          style={{ background: "var(--void)" }}
        >
          <iframe
            title={`${title} prototype`}
            srcDoc={renderable}
            sandbox="allow-scripts"
            className="block border-0 bg-white transition-[width] duration-300"
            style={{
              width: device === "phone" ? 390 : "100%",
              maxWidth: "100%",
              height: device === "phone" ? 780 : 720,
            }}
          />
        </div>
      </div>
    </div>
  );
}
