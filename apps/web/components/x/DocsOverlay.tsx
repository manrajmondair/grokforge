"use client";

// DOCS. The build's own spec sheet, on the same panel chrome the prototype
// viewer uses — X's black, X's hairlines, X's 15px body. Sections the run never
// produced simply do not render: an archived capture kept its verdict and its
// document, not the sub-scores behind them, and inventing those would be worse
// than leaving them out.

import { useEffect, type ReactNode } from "react";
import { IconClose } from "./icons";
import { VERDICT_COLOR, VERDICT_WORD, X, type ForgeDoc } from "./x-data";

interface DocsOverlayProps {
  doc: ForgeDoc;
  onClose: () => void;
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="border-t px-4 py-3.5" style={{ borderColor: X.border }}>
      <h3
        className="text-[13px] uppercase leading-4 tracking-[0.06em]"
        style={{ color: X.dim, fontWeight: 700 }}
      >
        {label}
      </h3>
      <div className="mt-2 text-[15px] leading-5" style={{ color: X.ink }}>
        {children}
      </div>
    </section>
  );
}

function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {items.map((item, index) => (
        <li key={`${index}-${item}`} className="flex gap-2.5">
          <span
            aria-hidden
            className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ background: X.dim }}
          />
          <span className="min-w-0">{item}</span>
        </li>
      ))}
    </ul>
  );
}

function Meter({
  label,
  score,
  summary,
}: {
  label: string;
  score: number;
  summary: string;
}) {
  return (
    <div className="min-w-0 flex-1">
      <p className="flex items-baseline gap-2">
        <span className="text-[13px] leading-4" style={{ color: X.dim }}>
          {label}
        </span>
        <span
          className="text-[15px] font-bold leading-5 tabular-nums"
          style={{ color: X.ink }}
        >
          {score}
          <span style={{ color: X.dim }}>/100</span>
        </span>
      </p>
      <span
        aria-hidden
        className="mt-1.5 block h-[3px] w-full overflow-hidden rounded-full"
        style={{ background: X.border }}
      >
        <span
          className="block h-full rounded-full"
          style={{ width: `${score}%`, background: X.blue }}
        />
      </span>
      {summary ? (
        <p className="mt-1.5 text-[13px] leading-4" style={{ color: X.dim }}>
          {summary}
        </p>
      ) : null}
    </div>
  );
}

export default function DocsOverlay({ doc, onClose }: DocsOverlayProps) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const tone = VERDICT_COLOR[doc.verdict];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${doc.name} docs`}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-8"
      style={{ background: "rgba(0,0,0,0.86)", fontFamily: X.font }}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[86vh] w-full max-w-[560px] flex-col overflow-hidden rounded-2xl border"
        style={{ borderColor: X.border, background: X.ground }}
      >
        <div
          className="flex shrink-0 items-start justify-between gap-4 px-4 py-3"
          style={{ borderColor: X.border }}
        >
          <div className="min-w-0">
            <p className="text-[13px] leading-4" style={{ color: X.dim }}>
              Docs {doc.version > 1 ? `· V${doc.version}` : null}
            </p>
            <p
              className="mt-0.5 truncate text-[17px] font-bold leading-6"
              style={{ color: X.ink }}
            >
              {doc.name}
            </p>
            <p className="mt-0.5 text-[15px] leading-5" style={{ color: X.dim }}>
              {doc.tagline}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close docs"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[rgba(231,233,234,0.1)]"
            style={{ color: X.ink }}
          >
            <IconClose />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <Section label="Verdict">
            <p className="flex items-center gap-2">
              <span
                aria-hidden
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ background: tone }}
              />
              <span className="font-bold" style={{ color: tone }}>
                {VERDICT_WORD[doc.verdict]}
              </span>
              <span className="tabular-nums" style={{ color: X.dim }}>
                {doc.score}/100 composite
              </span>
            </p>

            {doc.demand && doc.feasibility ? (
              <div className="mt-3 flex flex-col gap-4 min-[420px]:flex-row min-[420px]:gap-5">
                <Meter
                  label="Demand"
                  score={doc.demand.score}
                  summary={doc.demand.summary}
                />
                <Meter
                  label="Feasibility"
                  score={doc.feasibility.score}
                  summary={doc.feasibility.summary}
                />
              </div>
            ) : null}
          </Section>

          {doc.coreFeatures.length > 0 ? (
            <Section label="Core features">
              <Bullets items={doc.coreFeatures} />
            </Section>
          ) : null}

          <Section label="Sample data">
            {doc.sampleData ? (
              doc.sampleData
            ) : (
              <span style={{ color: X.dim }}>
                Embedded in the document — the prototype ships with its own
                realistic data and makes no network calls.
              </span>
            )}
          </Section>

          {doc.styleDirection ? (
            <Section label="Style direction">{doc.styleDirection}</Section>
          ) : null}

          {doc.risks.length > 0 ? (
            <Section label="Risks">
              <Bullets items={doc.risks} />
            </Section>
          ) : null}

          {doc.mvp ? <Section label="Narrowest MVP">{doc.mvp}</Section> : null}

          {doc.forkedFrom ? (
            <Section label="Forked with">&ldquo;{doc.forkedFrom}&rdquo;</Section>
          ) : null}

          {doc.source ? (
            <Section label="Source post">
              <p style={{ color: X.blue }}>@{doc.source.handle}</p>
              <p className="mt-1 whitespace-pre-wrap">{doc.source.text}</p>
            </Section>
          ) : null}

          <Section label="Ships as">
            <span style={{ fontFamily: X.mono }}>{doc.filename}</span>
          </Section>
        </div>
      </div>
    </div>
  );
}
