// Small shared pieces of the X shell: avatars and the action-row button.

import type { ReactNode } from "react";
import { IconAnvil } from "./icons";
import { X, avatarTint, xInitials } from "./x-data";

interface AvatarProps {
  name: string;
  seed: string;
  size?: number;
}

export function Avatar({ name, seed, size = 40 }: AvatarProps) {
  return (
    <span
      aria-hidden
      className="flex shrink-0 select-none items-center justify-center rounded-full font-bold"
      style={{
        width: size,
        height: size,
        background: avatarTint(seed),
        color: "#ffffff",
        fontSize: Math.round(size * 0.34),
      }}
    >
      {xInitials(name, seed)}
    </span>
  );
}

/** @grokforge's own avatar — an anvil on X blue. */
export function ForgeAvatar({ size = 40 }: { size?: number }) {
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center rounded-full"
      style={{
        width: size,
        height: size,
        background: "linear-gradient(140deg, #1d9bf0 0%, #0d5c94 100%)",
        color: "#ffffff",
      }}
    >
      <IconAnvil size={Math.round(size * 0.55)} />
    </span>
  );
}

/** The signed-in viewer's avatar in composers. */
export function ViewerAvatar({ size = 40 }: { size?: number }) {
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center rounded-full"
      style={{ width: size, height: size, background: "#333639", color: "#8b98a5" }}
    >
      <svg
        width={Math.round(size * 0.62)}
        height={Math.round(size * 0.62)}
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden
        focusable="false"
      >
        <circle cx="12" cy="8.4" r="4.2" />
        <path d="M12 13.6c-4.3 0-7.8 2.9-7.8 6.5h15.6c0-3.6-3.5-6.5-7.8-6.5z" />
      </svg>
    </span>
  );
}

/** Renders @mentions and #tags in X blue, everything else as body text. */
export function RichText({ text }: { text: string }) {
  const parts = text.split(/([@#][A-Za-z0-9_]+)/g);
  return (
    <>
      {parts.map((part, index) =>
        /^[@#][A-Za-z0-9_]+$/.test(part) ? (
          <span key={index} style={{ color: X.blue }}>
            {part}
          </span>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  );
}

type Tone = "blue" | "green" | "red";

// Written as literal class strings so Tailwind emits the hover variants.
const TONE: Record<Tone, { text: string; wash: string }> = {
  blue: { text: "group-hover:text-[#1d9bf0]", wash: "group-hover:bg-[#1d9bf0]/10" },
  green: { text: "group-hover:text-[#00ba7c]", wash: "group-hover:bg-[#00ba7c]/10" },
  red: { text: "group-hover:text-[#f4212e]", wash: "group-hover:bg-[#f4212e]/10" },
};

interface ActionProps {
  icon: ReactNode;
  label: string;
  count?: string;
  tone?: Tone;
  /** paints the resting state in the tone color — used by the Forge action */
  lit?: boolean;
  text?: string;
  onClick?: () => void;
}

export function Action({
  icon,
  label,
  count,
  tone = "blue",
  lit = false,
  text,
  onClick,
}: ActionProps) {
  const palette = TONE[tone];
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`group -ml-2 flex items-center transition-colors ${palette.text}`}
      style={{ color: lit ? X.blue : X.dim }}
    >
      <span
        className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${palette.wash}`}
      >
        {icon}
      </span>
      {text ? (
        <span className="pr-2 text-[13px] font-bold leading-none">{text}</span>
      ) : null}
      {count ? (
        <span className="pr-2 text-[13px] leading-none tabular-nums">{count}</span>
      ) : null}
    </button>
  );
}
