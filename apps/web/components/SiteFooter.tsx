const FILM_URL =
  "https://ioliezcgafv1jtqw.public.blob.vercel-storage.com/film/launch.mp4";

interface FooterColumn {
  heading: string;
  links: string[];
}

const COLUMNS: FooterColumn[] = [
  {
    heading: "Product",
    links: ["Launch film", "Forge a post", "Live specimens", "From the foundry"],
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
      className="w-full border-t"
      style={{ borderColor: "var(--seam)" }}
    >
      <div className="mx-auto flex min-h-[440px] w-full max-w-6xl flex-col px-6 pb-12 pt-20">
        <div className="grid grid-cols-2 gap-x-8 gap-y-12 sm:grid-cols-4">
          {COLUMNS.map((column) => (
            <div key={column.heading}>
              <h2
                className="text-[13px] font-medium leading-[1.4]"
                style={{ color: "var(--ink)" }}
              >
                {column.heading}
              </h2>
              <ul className="mt-4 space-y-2">
                {column.links.map((link) => (
                  <li key={link}>
                    <a
                      href={link === "Launch film" ? FILM_URL : "#"}
                      className="text-[13px] font-normal leading-[1.4] transition-colors duration-150 hover:text-[color:var(--ink)]"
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
          <p
            className="text-[13px] font-medium leading-[1.4]"
            style={{ color: "var(--ink-whisper)" }}
          >
            Forged with Grok
          </p>
          <p
            className="mt-3 text-[13px] leading-[1.4]"
            style={{ color: "var(--ink-faint)" }}
          >
            Grok Forge — SpaceXAI Hackathon 2026
          </p>
        </div>
      </div>
    </footer>
  );
}
