import { test, expect, visit, javaScriptEnabled } from "./fixtures.mjs";

/**
 * Baseline of the default GFM footnotes (remark-gfm, no footnote plugin) in
 * composed MDX. Article, Introduction, Disclaimer and Note each define their
 * own `[^info]`; Note references it twice and occurs three times.
 *
 * Every compiled document numbers and names its footnotes on its own, so the
 * footnote markup is the same in all variants: only the heading IDs differ.
 */

// DOM order: Intro, Note in Intro, Article, Disclaimer, Note in Disclaimer, Note in Article.
const REFERENCE_IDS = [
  "user-content-fnref-info",
  "user-content-fnref-info",
  "user-content-fnref-info-2",
  "user-content-fnref-info",
  "user-content-fnref-info",
  "user-content-fnref-info",
  "user-content-fnref-info-2",
  "user-content-fnref-info",
  "user-content-fnref-info-2",
];

// Each document's footnote section follows its content, so nested Notes come first.
const DEFINITIONS = [
  "Note footnote",
  "Introduction footnote",
  "Note footnote",
  "Disclaimer footnote",
  "Note footnote",
  "Article footnote",
];

const BY_ZONE = [
  "introduction-introduction",
  "note-heading-for-note",
  "article-content",
  "disclaimer-disclaimer",
  "note-1-heading-for-note",
  "note-2-heading-for-note",
];

const BY_DOCUMENT = [
  "introduction-introduction",
  "note-heading-for-note",
  "article-content",
  "disclaimer-disclaimer",
  "note-heading-for-note",
  "note-heading-for-note",
];

/** Composed TOC hrefs: every footnote section adds an h2 "Footnotes" entry. */
function tocOf(headings) {
  const [intro, introNote, article, disclaimer, disclaimerNote, articleNote] = headings;
  const label = "footnote-label";
  return [intro, introNote, label, label, article, disclaimer, disclaimerNote, label, label, articleNote, label, label];
}

const VARIANTS = [
  { variant: "sicf-cast", headings: BY_ZONE, toc: tocOf(BY_ZONE), duplicates: 4 },
  { variant: "sicf", headings: BY_ZONE, toc: null, duplicates: 4 },
  { variant: "scf-cast", headings: BY_DOCUMENT, toc: tocOf(BY_DOCUMENT), duplicates: 5 },
  {
    variant: "scf",
    headings: [
      "introduction",
      "heading-for-note",
      "article-content",
      "disclaimer",
      "heading-for-note",
      "heading-for-note",
    ],
    toc: null,
    duplicates: 5,
  },
];

const ids = (locator) => locator.evaluateAll((elements) => elements.map((element) => element.id));

for (const { variant, headings, toc, duplicates } of VARIANTS) {
  test.describe(variant, () => {
    test.beforeEach(async ({ page }) => {
      await visit(page, `/footnotes-raw-glob?variant=${variant}`);
      await expect(page.getByTestId("footnotes-raw-glob")).toHaveAttribute("data-variant", variant);
    });

    test("heading IDs", async ({ page }) => {
      const article = page.getByTestId("footnotes-raw-glob");
      const content = article.locator("h2:not([data-footnotes] *), h3:not([data-footnotes] *)");
      expect(await ids(content)).toEqual(headings);
    });

    test("each document renders its own footnote section with colliding IDs", async ({ page }) => {
      const article = page.getByTestId("footnotes-raw-glob");
      const references = article.locator("a[data-footnote-ref]");

      await expect(article.locator("section[data-footnotes]")).toHaveCount(6);
      await expect(article.locator('[id="footnote-label"]')).toHaveCount(6);
      await expect(article.locator('[id="user-content-fn-info"]')).toHaveText(
        DEFINITIONS.map((text) => new RegExp(`^\\s*${text}`)),
      );

      // Per-document numbering: every reference is "1" and links to the same ID.
      await expect(references).toHaveText(REFERENCE_IDS.map(() => "1"));
      expect(await ids(references)).toEqual(REFERENCE_IDS);
      for (const attribute of ["href", "aria-describedby"]) {
        expect(
          await references.evaluateAll((links, name) => links.map((link) => link.getAttribute(name)), attribute),
        ).toEqual(REFERENCE_IDS.map(() => (attribute === "href" ? "#user-content-fn-info" : "footnote-label")));
      }

      // Note's two references get "1" and "1-2" backlinks in every Note section.
      await expect(article.locator("a[data-footnote-backref]")).toHaveCount(9);
      await expect(article.locator('a[aria-label="Back to reference 1-2"]')).toHaveCount(3);
    });

    test("every footnote link reaches the first definition: Note in Introduction", async ({ page }) => {
      const first = page.locator('[id="user-content-fn-info"]').first();
      await expect(first).toHaveText(/^\s*Note footnote/);
    });

    test(toc ? "composed TOC lists every footnote label" : "no composed TOC without CAST", async ({ page }) => {
      if (!toc) {
        await expect(page.getByTestId("toc-off")).toBeVisible();
        return;
      }
      const links = page.getByTestId("toc").getByRole("link");
      expect(await links.evaluateAll((all) => all.map((link) => link.getAttribute("href")))).toEqual(
        toc.map((id) => `#${id}`),
      );
      await expect(links.filter({ hasText: /^Footnotes$/ })).toHaveCount(6);
    });

    test("browser report", async ({ page }, testInfo) => {
      const report = page.getByTestId("footnote-report");
      if (!javaScriptEnabled(testInfo)) {
        await expect(report).toContainText("needs JavaScript");
        return;
      }
      await expect(report.getByTestId("report-summary")).toHaveText(
        `Footnote sections: 6 · References: 9 · Duplicate IDs: ${duplicates} · Own definition reached: 2 · Round trips: 2`,
      );
      // Only the two references in the first Note reach their own definition.
      await expect(report.locator('td[data-own-definition="true"]')).toHaveCount(2);
      await expect(report.locator("tr[data-reference]").nth(1).locator("td").first()).toHaveText(
        "Heading For Note",
      );
      await expect(report.locator('tr[data-reference="1"] td[data-own-definition]')).toHaveText("✅ yes");
      await expect(report.locator('tr[data-reference="2"] td[data-own-definition]')).toHaveText("✅ yes");
      // Introduction's reference round-trips, but through Note's definition.
      await expect(report.locator('tr[data-reference="0"] td[data-own-definition]')).toHaveText("❌ no");
      await expect(report.locator('tr[data-reference="0"] td[data-round-trip]')).toHaveText("✅ yes");
    });
  });
}
