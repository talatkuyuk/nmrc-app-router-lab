import { test, expect, visit } from "./fixtures.mjs";

// Heading IDs differ by method. Without a composition feature they are not
// prefixed. SCF + CAST prefixes them with the source document, so both Note.mdx
// occurrences share one ID. SICF prefixes them with the source occurrence
// (Composition Zone), so the two Note headings get different IDs.
const UNPREFIXED = {
  introduction: "introduction",
  disclaimer: "disclaimer",
  notes: ["heading-for-note", "heading-for-note"],
};
const BY_DOCUMENT = {
  introduction: "introduction-introduction",
  disclaimer: "disclaimer-disclaimer",
  notes: ["note-heading-for-note", "note-heading-for-note"],
};
const BY_OCCURRENCE = {
  introduction: "introduction-introduction",
  disclaimer: "disclaimer-disclaimer",
  notes: ["note-heading-for-note", "note-1-heading-for-note"],
};
const ROUTES = [
  { route: "mrf-with-loader", ids: UNPREFIXED },
  { route: "mrf-evaluated-module", ids: UNPREFIXED },
  { route: "scf-raw", ids: BY_DOCUMENT },
  { route: "scf-raw-glob", ids: BY_DOCUMENT },
  { route: "sicf-raw", ids: BY_OCCURRENCE },
  { route: "sicf-raw-glob", ids: BY_OCCURRENCE },
];

for (const { route, ids } of ROUTES) {

  test(`${route}: renders the complete tutorial article`, async ({ page }) => {
    await visit(page, `/${route}`);
    const article = page.getByTestId(route);

    await expect(
      article.getByRole("heading", { name: "Understanding module resolution in MDX" }),
    ).toHaveCSS("color", "rgb(0, 0, 139)");
    await expect(
      article.getByRole("heading", { name: "Article content" }),
    ).toHaveAttribute("id", "article-content");

    const introduction = article.getByRole("heading", { name: "Introduction", level: 2 });
    await expect(introduction).toHaveAttribute("id", ids.introduction);
    await expect(introduction).toHaveCSS("color", "rgb(0, 100, 0)");

    const disclaimer = article.getByRole("heading", { name: "Disclaimer" });
    await expect(disclaimer).toHaveAttribute("id", ids.disclaimer);
    await expect(disclaimer).toHaveCSS("color", "rgb(0, 100, 0)");

    // Note.mdx is imported by both partials, so it renders twice.
    const noteHeadings = article.getByRole("heading", { name: "Heading For Note", level: 3 });
    await expect(noteHeadings).toHaveCount(2);
    for (const [index, id] of ids.notes.entries()) {
      await expect(noteHeadings.nth(index)).toHaveAttribute("id", id);
    }

    await expect(article.getByText("Alice", { exact: true })).toBeVisible();
    await expect(
      article.getByText("Published on January 15th, 2026.", { exact: true }),
    ).toBeVisible();
    await expect(article.getByText("Author", { exact: true })).toHaveCSS(
      "color",
      "rgb(128, 0, 128)",
    );
    await expect(article.getByText("Featured", { exact: true })).toHaveCSS(
      "color",
      "rgb(128, 0, 128)",
    );
    await expect(
      article.getByText("informational purposes only", { exact: true }),
    ).toBeVisible();
    await expect(article.getByText("Please note:", { exact: true })).toHaveCount(2);
    await expect(
      article.getByText("The information may change over time.", { exact: false }),
    ).toHaveCount(2);
    await expect(
      article.getByText("Read the entire article for more details.", { exact: false }),
    ).toHaveCount(0);
  });
}
