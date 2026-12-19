"use client";

import { useEffect, useState } from "react";

type Reference = {
  context: string;
  label: string;
  href: string;
  targets: number;
  resolvesTo: string;
  describedBy: string;
  describedByTargets: number;
  roundTrip: boolean;
};

type Report = {
  sections: number;
  duplicates: [id: string, count: number][];
  references: Reference[];
};

function textWithoutBacklinks(element: Element | null): string {
  if (!element) return "(no target)";
  const clone = element.cloneNode(true) as Element;
  clone.querySelectorAll("[data-footnote-backref]").forEach((link) => link.remove());
  return clone.textContent?.trim().replace(/\s+/g, " ") ?? "";
}

/** The nearest preceding content heading: the document a reference belongs to. */
function contextOf(element: Element, headings: Element[]): string {
  let context = "(none)";
  for (const heading of headings) {
    if (heading.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING) {
      context = heading.textContent?.trim() ?? "";
    }
  }
  return context;
}

function countIds(root: Element, id: string) {
  return root.querySelectorAll(`[id="${CSS.escape(id)}"]`).length;
}

function analyze(article: Element): Report {
  const counts = new Map<string, number>();
  for (const element of article.querySelectorAll("[id]")) {
    counts.set(element.id, (counts.get(element.id) ?? 0) + 1);
  }
  const headings = [...article.querySelectorAll("h1, h2, h3, h4, h5, h6")].filter(
    (heading) => !heading.closest("[data-footnotes]"),
  );

  const references = [...article.querySelectorAll("a[data-footnote-ref]")].map((link) => {
    const href = link.getAttribute("href") ?? "";
    const describedBy = link.getAttribute("aria-describedby") ?? "";
    // Browsers navigate to the first element with the ID.
    const target = href.startsWith("#") ? document.getElementById(href.slice(1)) : null;
    const backlinks = [...(target?.querySelectorAll("a[data-footnote-backref]") ?? [])];
    return {
      context: contextOf(link, headings),
      label: link.textContent?.trim() ?? "",
      href,
      targets: countIds(article, href.slice(1)),
      resolvesTo: textWithoutBacklinks(target),
      describedBy,
      describedByTargets: describedBy ? countIds(article, describedBy) : 0,
      roundTrip: backlinks.some(
        (backlink) =>
          document.getElementById(backlink.getAttribute("href")?.slice(1) ?? "") === link,
      ),
    };
  });

  return {
    sections: article.querySelectorAll("section[data-footnotes]").length,
    duplicates: [...counts].filter(([, count]) => count > 1),
    references,
  };
}

/** Client-side diagnostics of the rendered footnote markup. */
export function FootnoteReport({ articleTestId }: { articleTestId: string }) {
  const [report, setReport] = useState<Report | null>(null);

  useEffect(() => {
    const article = document.querySelector(`[data-testid="${articleTestId}"]`);
    if (article) setReport(analyze(article));
  }, [articleTestId]);

  return (
    <section className="panel" data-testid="footnote-report">
      <h2>Footnote report</h2>
      {!report ? (
        <p className="muted">The report runs in the browser and needs JavaScript.</p>
      ) : (
        <>
          <p data-testid="report-summary">
            Footnote sections: {report.sections} · References: {report.references.length} ·
            Duplicate IDs: {report.duplicates.length} · Round trips:{" "}
            {report.references.filter((reference) => reference.roundTrip).length}
          </p>
          <p className="muted">
            <em>Round trip</em>: a backlink of the reached definition leads
            back to this very reference.
          </p>
          {report.duplicates.length > 0 && (
            <p className="muted" data-testid="report-duplicates">
              {report.duplicates.map(([id, count]) => `#${id} ×${count}`).join(" · ")}
            </p>
          )}
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>In</th>
                  <th>Label</th>
                  <th>Link</th>
                  <th>Targets</th>
                  <th>Resolves to</th>
                  <th>aria-describedby</th>
                  <th>Round trip</th>
                </tr>
              </thead>
              <tbody>
                {report.references.map((reference, index) => (
                  <tr key={index} data-reference={index}>
                    <td>{reference.context}</td>
                    <td>{reference.label}</td>
                    <td>
                      <code>{reference.href}</code>
                    </td>
                    <td>{reference.targets}</td>
                    <td>{reference.resolvesTo}</td>
                    <td>
                      <code>{reference.describedBy || "(none)"}</code> ×
                      {reference.describedByTargets}
                    </td>
                    <td data-round-trip={reference.roundTrip}>
                      {reference.roundTrip ? "✅ yes" : "❌ no"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
