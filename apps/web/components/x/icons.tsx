// Inline SVG glyph set for the /x surface. Every icon inherits currentColor and
// sits on a 24x24 grid so nav rows and action rows can share the same shapes at
// different sizes.

interface GlyphProps {
  size?: number;
  className?: string;
}

function frame(size: number) {
  return {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    "aria-hidden": true as const,
    focusable: "false" as const,
  };
}

const STROKE = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export function XLogo({ size = 28, className }: GlyphProps) {
  return (
    <svg {...frame(size)} className={className} fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

export function IconHome({ size = 26, className }: GlyphProps) {
  return (
    <svg {...frame(size)} className={className} {...STROKE}>
      <path d="M3.5 10.2 12 3.3l8.5 6.9V20a.8.8 0 0 1-.8.8h-4.6v-6.1H8.9v6.1H4.3a.8.8 0 0 1-.8-.8z" />
    </svg>
  );
}

export function IconExplore({ size = 26, className }: GlyphProps) {
  return (
    <svg {...frame(size)} className={className} {...STROKE}>
      <circle cx="10.8" cy="10.8" r="7.3" />
      <path d="m16.2 16.2 4.3 4.3" />
    </svg>
  );
}

export function IconBell({ size = 26, className }: GlyphProps) {
  return (
    <svg {...frame(size)} className={className} {...STROKE}>
      <path d="M12 3.2a5.8 5.8 0 0 0-5.8 5.8v3.4L4.6 16h14.8l-1.6-3.6V9A5.8 5.8 0 0 0 12 3.2z" />
      <path d="M9.6 18.6a2.6 2.6 0 0 0 4.8 0" />
    </svg>
  );
}

export function IconMail({ size = 26, className }: GlyphProps) {
  return (
    <svg {...frame(size)} className={className} {...STROKE}>
      <rect x="3" y="4.8" width="18" height="14.4" rx="2.4" />
      <path d="m3.8 6.6 7.3 5.4a1.5 1.5 0 0 0 1.8 0l7.3-5.4" />
    </svg>
  );
}

/** Abstract slanted mark standing in for the Grok glyph. */
export function IconGrok({ size = 26, className }: GlyphProps) {
  return (
    <svg {...frame(size)} className={className} fill="currentColor">
      <path d="M9.9 3.6h4.4l-6.5 16.8H3.4z" />
      <path d="M17.4 3.6h3.2l-3.4 8.7h-3.2z" />
    </svg>
  );
}

/** The Forge mark: an anvil. */
export function IconAnvil({ size = 26, className }: GlyphProps) {
  return (
    <svg {...frame(size)} className={className} fill="currentColor">
      <path d="M1.7 8L6.4 5.8H20.3A1 1 0 0 1 21.3 6.8V9.1A1 1 0 0 1 20.3 10.1H15.6L13.8 14.5H17.6A1 1 0 0 1 18.6 15.5V18.1A1 1 0 0 1 17.6 19.1H6.4A1 1 0 0 1 5.4 18.1V15.5A1 1 0 0 1 6.4 14.5H10.2L8.4 10.1H6.4Z" />
    </svg>
  );
}

export function IconCommunities({ size = 26, className }: GlyphProps) {
  return (
    <svg {...frame(size)} className={className} {...STROKE}>
      <circle cx="9" cy="8.6" r="3.4" />
      <path d="M3.2 19.4a5.8 5.8 0 0 1 11.6 0" />
      <path d="M15.8 5.6a3.1 3.1 0 0 1 0 6.1" />
      <path d="M17.1 14.6a4.9 4.9 0 0 1 3.7 4.8" />
    </svg>
  );
}

export function IconProfile({ size = 26, className }: GlyphProps) {
  return (
    <svg {...frame(size)} className={className} {...STROKE}>
      <circle cx="12" cy="8.2" r="4" />
      <path d="M4.4 20.5a7.6 7.6 0 0 1 15.2 0" />
    </svg>
  );
}

/** The Builds tab mark: a four-up grid of artifacts. */
export function IconGrid({ size = 26, className }: GlyphProps) {
  return (
    <svg {...frame(size)} className={className} {...STROKE}>
      <rect x="3.4" y="3.4" width="7.4" height="7.4" rx="1.8" />
      <rect x="13.2" y="3.4" width="7.4" height="7.4" rx="1.8" />
      <rect x="3.4" y="13.2" width="7.4" height="7.4" rx="1.8" />
      <rect x="13.2" y="13.2" width="7.4" height="7.4" rx="1.8" />
    </svg>
  );
}

/** Fork: one build branching into another. */
export function IconFork({ size = 15, className }: GlyphProps) {
  return (
    <svg {...frame(size)} className={className} {...STROKE} strokeWidth={2}>
      <circle cx="6.4" cy="5" r="2.4" />
      <circle cx="17.6" cy="5" r="2.4" />
      <circle cx="12" cy="19" r="2.4" />
      <path d="M6.4 7.4v1.8a2.6 2.6 0 0 0 2.6 2.6h6a2.6 2.6 0 0 0 2.6-2.6V7.4" />
      <path d="M12 11.8v4.8" />
    </svg>
  );
}

export function IconMore({ size = 24, className }: GlyphProps) {
  return (
    <svg {...frame(size)} className={className} fill="currentColor">
      <circle cx="5.6" cy="12" r="1.9" />
      <circle cx="12" cy="12" r="1.9" />
      <circle cx="18.4" cy="12" r="1.9" />
    </svg>
  );
}

export function IconReply({ size = 19, className }: GlyphProps) {
  return (
    <svg {...frame(size)} className={className} {...STROKE} strokeWidth={1.9}>
      <path d="M4.2 6.1a2.6 2.6 0 0 1 2.6-2.6h10.4a2.6 2.6 0 0 1 2.6 2.6v7.6a2.6 2.6 0 0 1-2.6 2.6h-5.3l-4.8 4v-4H6.8a2.6 2.6 0 0 1-2.6-2.6z" />
    </svg>
  );
}

export function IconRepost({ size = 19, className }: GlyphProps) {
  return (
    <svg {...frame(size)} className={className} {...STROKE} strokeWidth={1.9}>
      <path d="M4.6 12.4V8.2a2.8 2.8 0 0 1 2.8-2.8h9.1" />
      <path d="m13.8 2.6 3 2.8-3 2.8" />
      <path d="M19.4 11.6v4.2a2.8 2.8 0 0 1-2.8 2.8H7.5" />
      <path d="m10.2 21.4-3-2.8 3-2.8" />
    </svg>
  );
}

export function IconLike({ size = 19, className }: GlyphProps) {
  return (
    <svg {...frame(size)} className={className} {...STROKE} strokeWidth={1.9}>
      <path d="M12 20.4c-1.3-.9-7.6-4.9-7.6-9.9a4.3 4.3 0 0 1 7.6-2.8 4.3 4.3 0 0 1 7.6 2.8c0 5-6.3 9-7.6 9.9z" />
    </svg>
  );
}

export function IconViews({ size = 19, className }: GlyphProps) {
  return (
    <svg {...frame(size)} className={className} {...STROKE} strokeWidth={2}>
      <path d="M4.4 20.2v-7.6" />
      <path d="M9.5 20.2V4.6" />
      <path d="M14.6 20.2v-5.1" />
      <path d="M19.7 20.2V8.4" />
    </svg>
  );
}

export function IconShare({ size = 19, className }: GlyphProps) {
  return (
    <svg {...frame(size)} className={className} {...STROKE} strokeWidth={1.9}>
      <path d="M12 15.4V3.2" />
      <path d="m8.2 6.8 3.8-3.6 3.8 3.6" />
      <path d="M5 12.4v6.4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6.4" />
    </svg>
  );
}

export function IconSearch({ size = 19, className }: GlyphProps) {
  return (
    <svg {...frame(size)} className={className} {...STROKE} strokeWidth={2}>
      <circle cx="10.8" cy="10.8" r="7.3" />
      <path d="m16.2 16.2 4.3 4.3" />
    </svg>
  );
}

export function IconClose({ size = 20, className }: GlyphProps) {
  return (
    <svg {...frame(size)} className={className} {...STROKE} strokeWidth={2}>
      <path d="m5.5 5.5 13 13" />
      <path d="m18.5 5.5-13 13" />
    </svg>
  );
}

export function IconFeather({ size = 24, className }: GlyphProps) {
  return (
    <svg {...frame(size)} className={className} {...STROKE} strokeWidth={2}>
      <path d="M20.4 3.6c-7 0-12.7 3.5-12.7 9.7v3.4l9.1-9.1" />
      <path d="M3.6 20.4 9.4 14.6" />
    </svg>
  );
}

/** X's scalloped verification badge, drawn rather than imported. */
export function IconVerified({ size = 18, className }: GlyphProps) {
  return (
    <svg {...frame(size)} className={className}>
      <path
        fill="currentColor"
        d="M15.29 4.05Q21.31 2.69 19.95 8.71Q25.16 12.00 19.95 15.29Q21.31 21.31 15.29 19.95Q12.00 25.16 8.71 19.95Q2.69 21.31 4.05 15.29Q-1.16 12.00 4.05 8.71Q2.69 2.69 8.71 4.05Q12.00 -1.16 15.29 4.05Z"
      />
      <path
        d="m8.4 12.2 2.6 2.6 4.8-5.4"
        fill="none"
        stroke="#000000"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
