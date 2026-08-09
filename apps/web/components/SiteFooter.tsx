const COLUMNS = [
  { heading: "Product", links: ["Forge a post", "Live specimens", "From the foundry"] },
  { heading: "Pipeline", links: ["Fetch & extract", "Demand evidence", "Verdict", "Prototype"] },
  { heading: "Stack", links: ["Grok 4.20", "Grok Imagine", "X API v2"] },
  { heading: "Team", links: ["Manraj", "Long", "Adarsh"] },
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
                  <li key={link}>
                    <a
                      href="#"
                      className="text-[13px] transition-colors hover:text-[color:var(--ink)]"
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

        <div className="mt-auto pt-16 flex items-center justify-between">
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
