import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

// The console's ground is #0a0a0a and it is set on <body>, so it shows through
// this surface at the overscroll bounce and in mobile browser chrome. X sits on
// pure black — this route pins its own ground for as long as it is mounted.

export const metadata: Metadata = {
  title: "Grok Forge on X",
};

export const viewport: Viewport = {
  themeColor: "#000000",
};

export default function XLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <style>{`html, body { background-color: #000000; }`}</style>
      {children}
    </>
  );
}
