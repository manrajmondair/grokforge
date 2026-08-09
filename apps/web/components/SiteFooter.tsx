interface FooterColumn {
  heading: string;
  links: string[];
}

const COLUMNS: FooterColumn[] = [
  {
    heading: "Product",
    links: ["Forge a post", "Live specimens", "From the foundry"],
  },
  {
    heading: "Pipeline",
    links: ["Fetch & extract", "Demand evidence", "Verdict", "Prototype"],
  },
  {
    heading: "Stack",
    links: ["Grok 4.20", "Grok Imagine", "X API v2"],
  },
  {
    heading: "Team",
    links: ["Manraj", "Long", "Adarsh"],
  },
];

export function SiteFooter() {
  return (
    <footer
      className="w-full"
      style={{ borderTop: "1px solid rgba(255, 107, 53, 0.08)" }}
    >
      <div className="mx-auto flex min-h-[440px] w-full max-w-6xl flex-col px-6 pb-12 pt-20">
        <div className="grid grid-cols-2 gap-x-8 gap-y-12 sm:grid-cols-4">
          {COLUMNS.map((column) => (
            <div key={column.heading}>
              <h2
                className="mono text-[11px] font-bold uppercase tracking-[0.08em]"
                style={{ color: "var(--xai-orange)" }}
              >
                {column.heading}
              </h2>
              <ul className="mt-4 space-y-2">
                {column.links.map((link) => (
                  <li key={link}>
                    <a
                      href="#"
                      className="text-[13px] font-normal leading-[1.4] transition-colors duration-150 hover:text-[color:var(--xai-orange)]"
                      style={{ color: "var(--ink-dim)" }}
                    >
                      {link}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-auto pt-24">
          <div className="xai-divider mb-8" />
          <div className="flex items-center gap-3">
            <div
              className="flex h-6 w-6 items-center justify-center rounded"
              style={{ background: "var(--xai-orange)" }}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="#000">
                <path d="M1.7 8L6.4 5.8H20.3A1 1 0 0 1 21.3 6.8V9.1A1 1 0 0 1 20.3 10.1H15.6L13.8 14.5H17.6A1 1 0 0 1 18.6 15.5V18.1A1 1 0 0 1 17.6 19.1H6.4A1 1 0 0 1 5.4 18.1V15.5A1 1 0 0 1 6.4 14.5H10.2L8.4 10.1H6.4Z" />
              </svg>
            </div>
            <p
              className="mono text-[11px] font-bold uppercase tracking-[0.08em]"
              style={{ color: "var(--ink-whisper)" }}
            >
              Forged with Grok
            </p>
          </div>
          <p
            className="mt-3 text-[13px] leading-[1.4]"
            style={{ color: "var(--ink-dim)" }}
          >
            Grok Forge — SpaceXAI Hackathon 2026
          </p>
        </div>
      </div>
    </footer>
  );
}
