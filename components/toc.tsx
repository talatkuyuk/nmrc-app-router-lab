export type TocItem = {
  value: string;
  href: string;
  depth: number;
  numbering: number[];
};

/** Reads a TOC that a plugin stored in `file.data` and `vfileDataIntoScope` copied into scope. */
export function readToc(scope: Record<string, unknown>, name = "toc"): TocItem[] {
  const value = scope[name];
  return Array.isArray(value) ? (value as TocItem[]) : [];
}

/**
 * The plugins number every level, including the skipped h1 (the article
 * title), so `[1, 2, 1]` is the first h3 under the second h2. Dropping that
 * leading h1 position gives `2.1.`.
 */
function formatNumbering(numbering: number[]): string {
  return `${numbering.slice(1).join(".")}.`;
}

export function Toc({
  items,
  title = "Table of Contents",
  testId = "toc",
}: {
  items: TocItem[];
  title?: string;
  testId?: string;
}) {
  return (
    <nav className="toc" aria-label={title} data-testid={testId}>
      <h2>{title}</h2>
      {items.length === 0 ? (
        <p className="muted">No headings.</p>
      ) : (
        <ul>
          {items.map((item, index) => (
            <li
              key={`${item.href}-${index}`}
              style={{ paddingLeft: `${(item.depth - 2) * 1.1}rem` }}
            >
              <span className="toc-number">{formatNumbering(item.numbering)}</span>
              <a href={item.href}>{item.value}</a>
            </li>
          ))}
        </ul>
      )}
    </nav>
  );
}
