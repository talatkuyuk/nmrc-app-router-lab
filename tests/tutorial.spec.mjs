import { test, expect, visit } from "./fixtures.mjs";

// Heading IDs differ by method: with SCF + CAST, raw partial headings get a
// document prefix from rehype-flexible-slug; without it they do not.
const ROUTES = [
  { route: "mrf-with-loader", prefix: { Introduction: "", Disclaimer: "", Note: "" } },
  { route: "mrf-evaluated-module", prefix: { Introduction: "", Disclaimer: "", Note: "" } },
  { route: "scf-raw", prefix: { Introduction: "introduction-", Disclaimer: "disclaimer-", Note: "note-" } },
  { route: "scf-raw-glob", prefix: { Introduction: "introduction-", Disclaimer: "disclaimer-", Note: "note-" } },
];

for (const { route, prefix } of ROUTES) {
  const introductionId = `${prefix.Introduction}introduction`;
  const disclaimerId = `${prefix.Disclaimer}disclaimer`;
  const noteId = `${prefix.Note}heading-for-note`;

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
    await expect(introduction).toHaveAttribute("id", introductionId);
    await expect(introduction).toHaveCSS("color", "rgb(0, 100, 0)");

    const disclaimer = article.getByRole("heading", { name: "Disclaimer" });
    await expect(disclaimer).toHaveAttribute("id", disclaimerId);
    await expect(disclaimer).toHaveCSS("color", "rgb(0, 100, 0)");

    // Note.mdx is imported by both partials, so it renders twice with one ID.
    const noteHeadings = article.getByRole("heading", { name: "Heading For Note", level: 3 });
    await expect(noteHeadings).toHaveCount(2);
    for (const heading of await noteHeadings.all()) {
      await expect(heading).toHaveAttribute("id", noteId);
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
