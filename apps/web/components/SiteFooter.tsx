/** The launch film, served straight from blob storage. */
const FILM_URL =
  "https://ioliezcgafv1jtqw.public.blob.vercel-storage.com/film/launch.mp4";

const COLUMNS = [
  {
    heading: "Product",
    links: [
      { label: "Forge a post", href: "#" },
      { label: "Live specimens", href: "#specimens" },
      { label: "Inside X", href: "/x" },
      { label: "Launch film", href: FILM_URL },
    ],
  },
  {
    heading: "Pipeline",
    links: [
      { label: "Understand", href: "#" },
      { label: "Validate", href: "#" },
      { label: "Build", href: "#" },
    ],
  },
  {
    heading: "Stack",
    links: [
      { label: "Grok 4.20", href: "https://x.ai" },
      { label: "Grok Imagine", href: "https://x.ai" },
      { label: "X API v2", href: "https://developer.x.com" },
    ],
  },
  {
    heading: "Team",
    links: [
      { label: "Manraj", href: "https://x.com/manraj" },
      { label: "Long", href: "https://x.com/long" },
      { label: "Adarsh", href: "https://x.com/adarsh" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t" style={{ borderColor: "var(--seam)" }}>
      <div className="mx-auto flex min-h-[380px] w-full max-w-7xl flex-col px-6 pb-12 pt-16">
        <div className="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-4">
          {COLUMNS.map((col) => (
            <div key={col.heading}>
              <h2 className="text-[13px] font-medium" style={{ color: "var(--ink)" }}>
                {col.heading}
              </h2>
              <ul className="mt-3 space-y-2">
                {col.links.map((link) => (
                  <li key={link.label}>
                    <a
                      href={link.href}
                      className="text-[13px] transition-colors hover:text-[color:var(--ink)]"
                      style={{ color: "var(--ink-dim)" }}
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-auto flex items-center justify-between pt-16">
          <p className="text-[13px]" style={{ color: "var(--ink-whisper)" }}>
            Grok Forge — SpaceXAI Hackathon 2026
          </p>
          <p className="text-[13px]" style={{ color: "var(--ink-whisper)" }}>
            Forged with Grok
          </p>
        </div>
      </div>
    </footer>
  );
}
