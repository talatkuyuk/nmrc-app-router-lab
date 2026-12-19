import { test, expect, visit, javaScriptEnabled } from "./fixtures.mjs";

/**
 * GFM footnotes (remark-gfm) in composed MDX under SICF + CAST, with
 * lib/rehype-zone-footnotes.ts and lib/merged-footnotes.ts. Article,
 * Introduction, Disclaimer and Note each define their own `[^info]`; Note
 * references it twice and occurs three times.
 *
 * Footnote IDs keep the zone prefix of their occurrence, so they are unique.
 * All definitions are gathered in the root document's single section and
 * numbered in reading order across documents. The root document (Article) has
 * no zone and keeps the default IDs.
 */

// Zone prefix, suffix and merged number of each reference, in DOM order:
// Intro, Note in Intro ×2, Article, Disclaimer, Note in Disclaimer ×2, Note in Article ×2.
const REFERENCES = [
  ["introduction-", "", 1],
  ["note-", "", 2],
  ["note-", "-2", 2],
  ["", "", 3],
  ["disclaimer-", "", 4],
  ["note-1-", "", 5],
  ["note-1-", "-2", 5],
  ["note-2-", "", 6],
  ["note-2-", "-2", 6],
];

// Definitions in the merged section, in numbering order, with their own text.
const DEFINITIONS = [
  ["introduction-", "Introduction footnote"],
  ["note-", "Note footnote"],
  ["", "Article footnote"],
  ["disclaimer-", "Disclaimer footnote"],
  ["note-1-", "Note footnote"],
  ["note-2-", "Note footnote"],
];

const BACKLINK_LABELS = ["1", "2", "2-2", "3", "4", "5", "5-2", "6", "6-2"];

const BY_ZONE = [
  "introduction-introduction",
  "note-heading-for-note",
  "article-content",
  "disclaimer-disclaimer",
  "note-1-heading-for-note",
  "note-2-heading-for-note",
];

const textOf = Object.fromEntries(DEFINITIONS);

const ids = (locator) => locator.evaluateAll((elements) => elements.map((element) => element.id));
const attributes = (locator, name) =>
  locator.evaluateAll((elements, name) => elements.map((element) => element.getAttribute(name)), name);

test.beforeEach(async ({ page }) => {
  await visit(page, "/footnotes-raw-glob");
});

test("heading IDs", async ({ page }) => {
  const article = page.getByTestId("footnotes-raw-glob");
  const content = article.locator("h2:not([data-footnotes] *), h3:not([data-footnotes] *)");
  expect(await ids(content)).toEqual(BY_ZONE);
});

test("one footnote section after all article content", async ({ page }) => {
  const article = page.getByTestId("footnotes-raw-glob");
  const section = article.locator("section[data-footnotes]");
  await expect(section).toHaveCount(1);
  await expect(section.locator("h2")).toHaveCount(1);
  await expect(section.locator("h2")).toHaveId("footnote-label");
  await expect(section.locator("h2")).toHaveText("Footnotes");
  await expect(section.locator("h2")).toBeVisible();

  // Nothing of the article follows the section.
  const isLast = await section.evaluate((element) => {
    const walker = document.createTreeWalker(
      element.closest("article"),
      NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    );
    let last = null;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeType === Node.ELEMENT_NODE || node.textContent.trim()) last = node;
    }
    return element.contains(last);
  });
  expect(isLast).toBe(true);
});

test("references keep zone IDs and get merged numbers", async ({ page }) => {
  const references = page.getByTestId("footnotes-raw-glob").locator("a[data-footnote-ref]");
  expect(await ids(references)).toEqual(
    REFERENCES.map(([zone, suffix]) => `${zone}user-content-fnref-info${suffix}`),
  );
  expect(await attributes(references, "href")).toEqual(
    REFERENCES.map(([zone]) => `#${zone}user-content-fn-info`),
  );
  expect(await attributes(references, "aria-describedby")).toEqual(REFERENCES.map(() => "footnote-label"));
  await expect(references).toHaveText(REFERENCES.map(([, , number]) => String(number)));
});

test("definitions are listed in numbering order with matching backlinks", async ({ page }) => {
  const section = page.getByTestId("footnotes-raw-glob").locator("section[data-footnotes]");
  const definitions = section.locator("ol > li");
  expect(await ids(definitions)).toEqual(DEFINITIONS.map(([zone]) => `${zone}user-content-fn-info`));
  await expect(definitions).toHaveText(DEFINITIONS.map(([, text]) => new RegExp(`^\\s*${text}`)));

  const backlinks = section.locator("a[data-footnote-backref]");
  expect(await attributes(backlinks, "aria-label")).toEqual(
    BACKLINK_LABELS.map((label) => `Back to reference ${label}`),
  );
  // Grouped by definition, backlinks return to the references in DOM order.
  expect(await attributes(backlinks, "href")).toEqual(
    DEFINITIONS.flatMap(([zone]) =>
      REFERENCES.filter(([z]) => z === zone).map(([, suffix]) => `#${zone}user-content-fnref-info${suffix}`),
    ),
  );
});

test("all IDs are unique and every footnote link has exactly one target", async ({ page }) => {
  const article = page.getByTestId("footnotes-raw-glob");
  const all = await ids(article.locator("[id]"));
  expect(all.filter((id, index) => all.indexOf(id) !== index)).toEqual([]);

  const targets = [
    ...(await attributes(article.locator("a[data-footnote-ref], a[data-footnote-backref]"), "href")).map(
      (href) => href.slice(1),
    ),
    ...(await attributes(article.locator("a[data-footnote-ref]"), "aria-describedby")),
  ];
  expect(targets).toHaveLength(9 + 9 + 9);
  for (const id of targets) {
    await expect(article.locator(`[id="${id}"]`), `#${id}`).toHaveCount(1);
  }
});

test("each reference resolves to the definition of its own document", async ({ page }) => {
  const article = page.getByTestId("footnotes-raw-glob");
  const hrefs = await attributes(article.locator("a[data-footnote-ref]"), "href");
  for (const [index, [zone]] of REFERENCES.entries()) {
    expect(hrefs[index]).toBe(`#${zone}user-content-fn-info`);
    await expect(article.locator(`[id="${hrefs[index].slice(1)}"]`)).toHaveText(
      new RegExp(`^\\s*${textOf[zone]}`),
    );
  }
});

test("clicking a reference in the third Note and its backlink round-trips", async ({ page }) => {
  const article = page.getByTestId("footnotes-raw-glob");
  const definition = article.locator('[id="note-2-user-content-fn-info"]');

  for (const suffix of ["", "-2"]) {
    const reference = `note-2-user-content-fnref-info${suffix}`;
    await article.locator(`[id="${reference}"]`).click();
    await expect(page).toHaveURL(/#note-2-user-content-fn-info$/);
    await expect(page.locator(":target")).toHaveAttribute("id", "note-2-user-content-fn-info");
    await expect(definition).toHaveText(/^\s*Note footnote/);

    await definition.locator(`a[data-footnote-backref][href="#${reference}"]`).click();
    await expect(page).toHaveURL(new RegExp(`#${reference}$`));
    await expect(page.locator(":target")).toHaveAttribute("id", reference);
  }
});

test("composed TOC lists the article headings, then the footnote label once", async ({ page }) => {
  const links = page.getByTestId("toc").getByRole("link");
  expect(await attributes(links, "href")).toEqual([...BY_ZONE, "footnote-label"].map((id) => `#${id}`));
  await expect(links.last()).toHaveText("Footnotes");
});

test("browser report", async ({ page }, testInfo) => {
  const report = page.getByTestId("footnote-report");
  if (!javaScriptEnabled(testInfo)) {
    await expect(report).toContainText("needs JavaScript");
    return;
  }
  await expect(report.getByTestId("report-summary")).toHaveText(
    "Footnote sections: 1 · References: 9 · Duplicate IDs: 0 · Round trips: 9",
  );
  await expect(report.getByTestId("report-duplicates")).toHaveCount(0);
  await expect(report.locator('td[data-round-trip="true"]')).toHaveCount(9);
});
