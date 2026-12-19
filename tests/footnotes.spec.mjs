import { test, expect, visit, javaScriptEnabled } from "./fixtures.mjs";

/**
 * GFM footnotes (remark-gfm) in composed MDX under SICF + CAST, with
 * lib/rehype-zone-footnotes.ts and lib/rehype-merged-footnotes.ts. Every document
 * defines its own footnotes. Article, Introduction (as `[^intro]`) and
 * Disclaimer define the same text; Note references its own twice and occurs
 * three times. Identical definitions are one entry.
 *
 * Footnote IDs keep the zone prefix of their occurrence, so they are unique.
 * All definitions are gathered in one section at the end of the root document
 * and numbered in reading order across documents. An entry keeps the ID of the
 * first definition compiled; the root document (Article) is compiled first
 * and has no zone.
 */

// Zone prefix, name and suffix of each reference, its merged number and the
// zone of its entry, in DOM order: Intro, Note in Intro ×2, Article,
// Disclaimer, Note in Disclaimer ×2, Note in Article ×2.
const REFERENCES = [
  ["introduction-", "intro", "", 1, ""],
  ["note-", "info", "", 2, "note-"],
  ["note-", "info", "-2", 2, "note-"],
  ["", "info", "", 1, ""],
  ["disclaimer-", "info", "", 1, ""],
  ["note-1-", "info", "", 2, "note-"],
  ["note-1-", "info", "-2", 2, "note-"],
  ["note-2-", "info", "", 2, "note-"],
  ["note-2-", "info", "-2", 2, "note-"],
];

// Entries in the merged section, in numbering order, with their text.
const DEFINITIONS = [
  ["", "Article footnote"],
  ["note-", "Note footnote"],
];

const BACKLINK_LABELS = ["1", "1-2", "1-3", "2", "2-2", "2-3", "2-4", "2-5", "2-6"];

const BY_ZONE = [
  "introduction-introduction",
  "note-heading-for-note",
  "article-content",
  "disclaimer-disclaimer",
  "note-1-heading-for-note",
  "note-2-heading-for-note",
];

const textOf = Object.fromEntries(DEFINITIONS);
const referenceId = ([zone, name, suffix]) => `${zone}user-content-fnref-${name}${suffix}`;
const entryOf = (reference) => reference[4];
const numberOf = (reference) => reference[3];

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
  expect(await ids(references)).toEqual(REFERENCES.map(referenceId));
  expect(await attributes(references, "href")).toEqual(
    REFERENCES.map((reference) => `#${entryOf(reference)}user-content-fn-info`),
  );
  expect(await attributes(references, "aria-describedby")).toEqual(REFERENCES.map(() => "footnote-label"));
  await expect(references).toHaveText(REFERENCES.map((reference) => String(numberOf(reference))));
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
  // Grouped by entry, backlinks return to the references in DOM order: the
  // Article's entry to Introduction, Article and Disclaimer, Note's to all six.
  expect(await attributes(backlinks, "href")).toEqual(
    DEFINITIONS.flatMap(([zone]) =>
      REFERENCES.filter((reference) => entryOf(reference) === zone).map(
        (reference) => `#${referenceId(reference)}`,
      ),
    ),
  );
  expect(await attributes(definitions.first().locator("a[data-footnote-backref]"), "href")).toEqual([
    "#introduction-user-content-fnref-intro",
    "#user-content-fnref-info",
    "#disclaimer-user-content-fnref-info",
  ]);
  await expect(definitions.nth(1).locator("a[data-footnote-backref]")).toHaveCount(6);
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

test("each reference resolves to the entry with its own definition's text", async ({ page }) => {
  const article = page.getByTestId("footnotes-raw-glob");
  const hrefs = await attributes(article.locator("a[data-footnote-ref]"), "href");
  for (const [index, reference] of REFERENCES.entries()) {
    expect(hrefs[index]).toBe(`#${entryOf(reference)}user-content-fn-info`);
    await expect(article.locator(`[id="${hrefs[index].slice(1)}"]`)).toHaveText(
      new RegExp(`^\\s*${textOf[entryOf(reference)]}`),
    );
  }
});

test("clicking a reference in the third Note and its backlink round-trips", async ({ page }) => {
  const article = page.getByTestId("footnotes-raw-glob");
  // The three Note occurrences share one entry, with the first one's ID.
  const definition = article.locator('[id="note-user-content-fn-info"]');

  for (const suffix of ["", "-2"]) {
    const reference = `note-2-user-content-fnref-info${suffix}`;
    await article.locator(`[id="${reference}"]`).click();
    await expect(page).toHaveURL(/#note-user-content-fn-info$/);
    await expect(page.locator(":target")).toHaveAttribute("id", "note-user-content-fn-info");
    await expect(definition).toHaveText(/^\s*Note footnote/);

    await definition.locator(`a[data-footnote-backref][href="#${reference}"]`).click();
    await expect(page).toHaveURL(new RegExp(`#${reference}$`));
    await expect(page.locator(":target")).toHaveAttribute("id", reference);
  }
});

test("clicking the Disclaimer reference lands on the identical Article note and returns", async ({ page }) => {
  const article = page.getByTestId("footnotes-raw-glob");
  const definition = article.locator('[id="user-content-fn-info"]');
  const reference = "disclaimer-user-content-fnref-info";

  await article.locator(`[id="${reference}"]`).click();
  await expect(page).toHaveURL(/#user-content-fn-info$/);
  await expect(page.locator(":target")).toHaveAttribute("id", "user-content-fn-info");
  await expect(definition).toHaveText(/^\s*Article footnote/);

  await definition.locator(`a[data-footnote-backref][href="#${reference}"]`).click();
  await expect(page).toHaveURL(new RegExp(`#${reference}$`));
  await expect(page.locator(":target")).toHaveAttribute("id", reference);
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
