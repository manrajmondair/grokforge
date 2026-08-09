"use client";

// X's left navigation, with Forge sitting where a first-class X feature sits —
// one row below Grok.

import type { ReactNode } from "react";
import {
  IconAnvil,
  IconBell,
  IconCommunities,
  IconExplore,
  IconFeather,
  IconGrid,
  IconGrok,
  IconHome,
  IconMail,
  IconMore,
  IconProfile,
  XLogo,
} from "./icons";
import { X } from "./x-data";

export type XView = "home" | "forge" | "builds";

interface NavRow {
  id: string;
  label: string;
  icon: ReactNode;
  view?: XView;
}

// Forge renders with exactly the same treatment as every other row — no tint,
// no permanent bold. A row that shouts is a row that reads as bolted on.
const ROWS: NavRow[] = [
  { id: "home", label: "Home", icon: <IconHome />, view: "home" },
  { id: "explore", label: "Explore", icon: <IconExplore /> },
  { id: "notifications", label: "Notifications", icon: <IconBell /> },
  { id: "messages", label: "Messages", icon: <IconMail /> },
  { id: "grok", label: "Grok", icon: <IconGrok /> },
  { id: "forge", label: "Forge", icon: <IconAnvil />, view: "forge" },
  { id: "communities", label: "Communities", icon: <IconCommunities /> },
  { id: "premium", label: "Premium", icon: <XLogo size={26} /> },
  { id: "profile", label: "Profile", icon: <IconProfile /> },
  // A profile's Builds tab, promoted to the nav: it is the shelf of everything
  // this account has shipped, and it sits where the profile it belongs to sits.
  { id: "builds", label: "Builds", icon: <IconGrid />, view: "builds" },
];

interface SidebarProps {
  view: XView;
  onView: (view: XView) => void;
}

export function Sidebar({ view, onView }: SidebarProps) {
  return (
    // 56px below md: the 52px logo/Post buttons plus their 2px of air, and not
    // a pixel more — every phone pixel past that belongs to the timeline.
    <header className="sticky top-0 flex h-screen w-14 shrink-0 flex-col justify-between px-0 py-1 md:w-[68px] md:px-1 xl:w-[260px] xl:px-2">
      <nav className="flex flex-col items-center xl:items-stretch">
        <a
          href="/"
          aria-label="Grok Forge"
          className="mb-1 flex h-[52px] w-[52px] items-center justify-center rounded-full transition-colors hover:bg-[rgba(231,233,234,0.1)]"
          style={{ color: X.ink }}
        >
          <XLogo size={30} />
        </a>

        {ROWS.map((row) => {
          const active = row.view ? row.view === view : false;
          const interactive = Boolean(row.view);
          return (
            <button
              key={row.id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => (row.view ? onView(row.view) : undefined)}
              className={`group relative flex items-center justify-center rounded-full transition-colors hover:bg-[rgba(231,233,234,0.1)] xl:justify-start ${
                interactive ? "" : "cursor-default"
              }`}
              style={{ color: X.ink }}
            >
              {active ? (
                <span
                  aria-hidden
                  className="absolute left-0 top-1/2 hidden h-7 w-[3px] -translate-y-1/2 rounded-full xl:block"
                  style={{ background: X.blue }}
                />
              ) : null}
              <span className="flex h-[50px] w-[50px] items-center justify-center xl:w-auto xl:pl-3 xl:pr-4">
                {row.icon}
              </span>
              <span
                className="hidden pr-5 text-[20px] xl:block"
                style={{ fontWeight: active ? 700 : 400 }}
              >
                {row.label}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          className="mt-1 flex items-center justify-center rounded-full transition-colors hover:bg-[rgba(231,233,234,0.1)] xl:justify-start"
          style={{ color: X.ink }}
        >
          <span className="flex h-[50px] w-[50px] items-center justify-center xl:w-auto xl:pl-3 xl:pr-4">
            <IconMore />
          </span>
          <span className="hidden pr-5 text-[20px] xl:block">More</span>
        </button>

        <button
          type="button"
          className="mt-4 flex h-[52px] w-[52px] items-center justify-center rounded-full text-[17px] font-bold transition-opacity hover:opacity-90 xl:w-full"
          style={{ background: X.white, color: X.onWhite }}
        >
          <span className="hidden xl:block">Post</span>
          <span className="xl:hidden">
            <IconFeather />
          </span>
        </button>
      </nav>

      <div className="mb-3 flex items-center justify-center rounded-full p-2 transition-colors hover:bg-[rgba(231,233,234,0.1)] xl:justify-between xl:px-3">
        <span className="flex items-center gap-3">
          <span
            aria-hidden
            className="flex h-10 w-10 items-center justify-center rounded-full text-[13px] font-bold"
            style={{ background: X.avatar, color: X.avatarInk }}
          >
            YO
          </span>
          <span className="hidden flex-col leading-tight xl:flex">
            <span className="text-[15px] font-bold" style={{ color: X.ink }}>
              You
            </span>
            <span className="text-[15px]" style={{ color: X.dim }}>
              @you
            </span>
          </span>
        </span>
        <span className="hidden xl:block" style={{ color: X.ink }}>
          <IconMore size={20} />
        </span>
      </div>
    </header>
  );
}
