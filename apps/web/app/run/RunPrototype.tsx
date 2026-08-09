"use client";

import dynamic from "next/dynamic";
import type { PrototypeArtifact } from "@forge/artifact-schema";

/**
 * Client-only seam for the permalink page.
 *
 * PrototypeFrame calls withPrototypeRuntime, which pulls the vendored ~400KB
 * Tailwind runtime in with it. A server component that imported it directly
 * would drag that payload through the server render path on every share view;
 * behind next/dynamic with ssr:false it stays a separate chunk the browser
 * fetches only once there is a prototype on screen.
 */
const PrototypeFrame = dynamic(
  () => import("@/components/PrototypeFrame").then((m) => m.PrototypeFrame),
  { ssr: false },
);

export function RunPrototype({
  prototype,
  title,
}: {
  prototype: PrototypeArtifact;
  title: string;
}) {
  return <PrototypeFrame prototype={prototype} title={title} />;
}
