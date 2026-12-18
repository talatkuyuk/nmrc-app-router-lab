import { test, expect, visit } from "./fixtures.mjs";

/**
 * Each entry: [numbering, heading text, href, elements in the article with that ID].
 * Numbering comes from the plugin with the skipped h1 position dropped.
 * Targets: 0 = broken link, 1 = unique, 2 = ID exists twice (SCF renders one Note.mdx module twice).
 */
const ROOT_ONLY = [["1.", "Article content", "#article-content", 1]];

const BY_OCCURRENCE = [
  ["1.", "Introduction", "#introduction-introduction", 1],
  ["1.1.", "Heading For Note", "#note-heading-for-note", 1],
  ["2.", "Article content", "#article-content", 1],
  ["3.", "Disclaimer", "#disclaimer-disclaimer", 1],
  ["3.1.", "Heading For Note", "#note-1-heading-for-note", 1],
];

const CASES = [
  {
    route: "mrf-with-loader",
    title: "SCF/CAST off: ordinary remark-flexible-toc sees only the root document",
    toc: ROOT_ONLY,
  },
  {
    route: "mrf-evaluated-module",
    title: "SCF/CAST off: the root TOC does not see the evaluated partials",
    toc: ROOT_ONLY,
  },
  {
    route: "scf-raw",
    title: "SCF + CAST: composed remark TOC lists all documents; the re-slugged duplicate has no target",
    toc: [
      ["1.", "Introduction", "#introduction-introduction", 1],
      ["1.1.", "Heading For Note", "#note-heading-for-note", 2],
      ["2.", "Article content", "#article-content", 1],
      ["3.", "Disclaimer", "#disclaimer-disclaimer", 1],
      ["3.1.", "Heading For Note", "#note-heading-for-note-1", 0],
    ],
  },
  {
    route: "scf-raw-glob",
    title: "SCF + CAST: composed rehype TOC lists all documents and reuses existing IDs",
    toc: [
      ["1.", "Introduction", "#introduction-introduction", 1],
      ["1.1.", "Heading For Note", "#note-heading-for-note", 2],
      ["2.", "Article content", "#article-content", 1],
      ["3.", "Disclaimer", "#disclaimer-disclaimer", 1],
      ["3.1.", "Heading For Note", "#note-heading-for-note", 2],
    ],
  },
  {
    route: "sicf-raw",
    title: "SICF + CAST: composed remark TOC re-slugs occurrence-prefixed text; every link has one target",
    toc: BY_OCCURRENCE,
  },
  {
    route: "sicf-raw-glob",
    title: "SICF + CAST: composed rehype TOC reads occurrence-prefixed IDs; every link has one target",
    toc: BY_OCCURRENCE,
  },
];

for (const { route, title, toc: items } of CASES) {
  test(`${route}: ${title}`, async ({ page }) => {
    await visit(page, `/${route}`);
    const article = page.getByTestId(route);
    const toc = page.getByTestId("toc");

    await expect(toc.getByRole("heading", { level: 2 })).toHaveText("Table of Contents");
    const rows = toc.locator("li");
    await expect(rows).toHaveText(items.map(([numbering, text]) => `${numbering}${text}`));

    for (const [index, [, , href, targets]] of items.entries()) {
      await expect(rows.nth(index).getByRole("link")).toHaveAttribute("href", href);
      await expect(article.locator(`[id="${href.slice(1)}"]`), `${href} targets`).toHaveCount(
        targets,
      );
    }
  });
}
