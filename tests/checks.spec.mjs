import { test, expect, visit, javaScriptEnabled } from "./fixtures.mjs";

const CHECKS_BASE = "https://example.com/content/checks/";

/**
 * Expected text of every /checks card, grouped by feature. Each card's
 * "Actual" area must contain all strings, and with JavaScript enabled its
 * badge must report the same result.
 */
const GROUPS = {
  baseline: {
    standard: ["Standard RSC", "Bound heading"],
    override: ["Standard RSC", "Bound heading"],
  },
  mrf: {
    exports: ["Evaluated export", "Version: 1.0", "Result: 10"],
    alias: ["Scope: scope format", "Import: value 42"],
    "dynamic-mrf": ["Dynamic: January 15th, 2026"],
    "missing-registration": [
      '[module resolution in mdx] Module "date-fns" is not registered',
    ],
    "guard-modules": [
      '[module resolution in mdx] The "modules" option requires "enableModuleResolution" to be enabled.',
    ],
  },
  scf: {
    metadata: [
      "Inherited heading count: 2",
      "Nested heading count: 2",
      "Child title: Child frontmatter",
      "Unselected metadata: undefined",
    ],
    "bare-key": ["Shared note.", "Leaf resolved from root base."],
    "native-fallback": ["Native: January 15th, 2026"],
    "dynamic-reuse": ["Same namespace: true"],
    "dynamic-only": [
      `Dynamic only: [source composition in mdx] Module "${CHECKS_BASE}Later.mdx" is not registered`,
    ],
    cycle: [
      `[source composition in mdx] Circular MDX dependency: ${CHECKS_BASE}A.mdx -> ${CHECKS_BASE}B.mdx -> ${CHECKS_BASE}A.mdx`,
    ],
    duplicate: [
      `[source composition in mdx] The specifier "${CHECKS_BASE}Same.mdx" cannot be defined in both "modules" and "sources".`,
    ],
    "guard-sources": [
      '[source composition in mdx] The "sources" option requires "enableSourceComposition" to be enabled or "enableSourceInstanceComposition" to be enabled.',
    ],
    mixed: ["Plugin probe", "MDX", "42", "Old value"],
  },
  sicf: {
    "sicf-guard-both": [
      '[source instance composition in mdx] "enableSourceComposition" and "enableSourceInstanceComposition" cannot both be enabled.',
    ],
    "sicf-without-mrf": ["Note body.", "Note: note (parent: root)", "Note: note-1 (parent: root)"],
    "sicf-zones-without-cast": [
      "Root: no zone",
      "Note: note (parent: root)",
      "Note: note-1 (parent: root)",
    ],
    "sicf-dynamic-only": [
      `Dynamic only: [source instance composition in mdx] Module "${CHECKS_BASE}Later.mdx" is not registered in this document instance.`,
    ],
    "sicf-private-binding": [
      'Private key: [source instance composition in mdx] Internal instance key "nmrc-instance:1" is not importable.',
      "Note: note-1 (parent: root)",
    ],
    "sicf-module-only": ["Exported title: Note title", "Note: no zone"],
    "sicf-ineligible": ["Inline [note] use.", "Root: no zone | (no heading): no zone"],
    "sicf-nested": [
      "Box: box (parent: root)",
      "Note: note (parent: box)",
      "Box: box-1 (parent: root)",
      "Note: note-1 (parent: box-1)",
    ],
  },
  cast: {
    composed: [
      "Leaf heading",
      "Composed headings: root:Root heading | Child.mdx:Child heading | Leaf.mdx:Leaf heading",
    ],
    "cast-both": ["Root ✔", "Child ✔", "Composed heading total: 2"],
    "cast-only": ["Root", "Child", "Composed heading total: 2"],
    "composed-hast": ["Composed HAST ids: root, child-child"],
    "guard-cast": [
      '[composed ast in mdx] The "enableComposedAst" option requires "enableSourceComposition" to be enabled or "enableSourceInstanceComposition" to be enabled.',
    ],
  },
  footnotes: {
    "footnotes-generated-section": [
      "Note definition.",
      "Same text in two sources.",
      "case matters.",
      "Case matters.",
      "An emphasized word.",
      "TOC: #note-note | #aside-aside | #note-1-note | #footnote-label",
    ],
    "footnotes-none": ["Plain text.", "TOC: #plain-plain"],
    "footnotes-unbound": ["Loose [^nobody], [^shared] and [^shared] stay text.", "TOC: (empty)"],
    "footnotes-expression": [
      '[rehype-merged-footnotes] Footnote "bad-user-content-fn-bad" contains an MDX expression or JSX. Merged footnotes must be static Markdown.',
    ],
    "footnotes-jsx": [
      '[rehype-merged-footnotes] Footnote "bad-user-content-fn-bad" contains an MDX expression or JSX. Merged footnotes must be static Markdown.',
    ],
    "footnotes-nested-reference": [
      '[rehype-merged-footnotes] Footnote "bad-user-content-fn-bad" contains a footnote reference. Merged footnotes must be static Markdown.',
    ],
  },
  csr: {
    "csr-mrf": ["CSR: January 15th, 2026!"],
  },
};

test.beforeEach(async ({ page }) => {
  await visit(page, "/checks");
});

for (const [group, cards] of Object.entries(GROUPS)) {
  test.describe(group, () => {
    test("renders exactly these cards", async ({ page }) => {
      await expect(page.getByTestId(`group-${group}`).locator("[data-check]")).toHaveCount(
        Object.keys(cards).length,
      );
    });

    for (const [id, expected] of Object.entries(cards)) {
      test(`${id}: actual output matches expected`, async ({ page }, testInfo) => {
        const card = page.getByTestId(id);
        const actual = card.locator("[data-actual]");
        for (const value of expected) {
          await expect(actual).toContainText(value);
        }
        // The page lists the same expectations it is checked against.
        await expect(card.locator("dd:not([data-actual]) > ul > li")).toHaveText(expected);

        const status = card.getByTestId("status");
        if (javaScriptEnabled(testInfo)) {
          await expect(status).toHaveAttribute("data-state", "pass");
          await expect(status).toHaveText("✅ Verified");
        } else {
          await expect(status).toHaveAttribute("data-state", "pending");
        }
      });
    }
  });
}

test.describe("details beyond text", () => {
  test("baseline: provider styles and the override", async ({ page }) => {
    await expect(page.getByTestId("standard").locator("[data-actual]").getByText("Standard RSC")).toHaveCSS(
      "color",
      "rgb(128, 0, 128)",
    );
    const override = page.getByTestId("override");
    await expect(override.getByTestId("override-badge")).toHaveText("Standard RSC");
    await expect(override.getByRole("heading", { name: "Bound heading" })).toHaveCSS(
      "color",
      "rgb(0, 100, 0)",
    );
  });

  test("mrf: exported component keeps the provider style", async ({ page }) => {
    await expect(page.getByTestId("exports").locator("[data-actual]").getByText("Evaluated export")).toHaveCSS(
      "color",
      "rgb(128, 0, 128)",
    );
  });

  test("scf: mixed registry renders three probes with GFM and IDs", async ({ page }) => {
    const mixed = page.getByTestId("mixed").locator("[data-actual]");
    await expect(mixed.getByRole("heading", { name: "Plugin probe" })).toHaveCount(3);
    await expect(mixed.locator('h2[id="plugin-probe"]')).toHaveCount(3);
    await expect(mixed.getByRole("cell", { name: "42", exact: true })).toHaveCount(3);
    await expect(mixed.locator("del")).toHaveCount(3);
  });

  test("sicf: two static uses render two instances with two zones", async ({ page }) => {
    const card = page.getByTestId("sicf-without-mrf");
    await expect(card.locator("[data-actual]").getByRole("heading", { name: "Note" })).toHaveCount(2);
    await expect(card.getByTestId("zones")).toHaveText(
      "Zones: Root: no zone | Note: note (parent: root) | Note: note-1 (parent: root)",
    );
  });

  test("sicf: ineligible uses compile Note.mdx once and render it three times", async ({
    page,
  }) => {
    const card = page.getByTestId("sicf-ineligible");
    await expect(card.getByTestId("zones")).toHaveText("Zones: Root: no zone | (no heading): no zone");
    await expect(card.locator("[data-actual]")).toContainText(
      /Inline \[note\] use\.\s*\[note\]\s*\[note\]\s*Zones:/,
    );
  });

  test("sicf: module-only import compiles Note.mdx once without a zone", async ({ page }) => {
    await expect(page.getByTestId("sicf-module-only").getByTestId("zones")).toHaveText(
      "Zones: Root: no zone | Note: no zone",
    );
  });

  test("sicf: nested zones are allocated depth-first with their parents", async ({ page }) => {
    await expect(page.getByTestId("sicf-nested").getByTestId("zones")).toHaveText(
      "Zones: Root: no zone | Box: box (parent: root) | Note: note (parent: box) | Box: box-1 (parent: root) | Note: note-1 (parent: box-1)",
    );
  });

  test("cast: composed Leaf heading is rendered at level 3", async ({ page }) => {
    await expect(
      page.getByTestId("composed").getByRole("heading", { name: "Leaf heading", level: 3 }),
    ).toBeVisible();
  });

  test("cast: only the both-phases plugin marks rendered headings", async ({ page }) => {
    const both = page.getByTestId("cast-both").locator("[data-actual]");
    const only = page.getByTestId("cast-only").locator("[data-actual]");
    await expect(both.getByRole("heading", { name: "Root ✔" })).toBeVisible();
    await expect(both.getByRole("heading", { name: "Child ✔" })).toBeVisible();
    await expect(only.getByRole("heading", { name: "Root", exact: true })).toBeVisible();
    await expect(only.getByRole("heading", { name: "Child", exact: true })).toBeVisible();
    await expect(only).not.toContainText("✔");
  });

  test("cast: composed HAST IDs match the rendered IDs", async ({ page }) => {
    const actual = page.getByTestId("composed-hast").locator("[data-actual]");
    await expect(actual.locator('h2[id="root"]')).toHaveCount(1);
    await expect(actual.locator('h2[id="child-child"]')).toHaveCount(1);
  });

  test("footnotes: the generated section is the only one and comes last", async ({ page }) => {
    const card = page.getByTestId("footnotes-generated-section").locator("[data-actual]");
    const section = card.locator("section[data-footnotes]");
    await expect(page.locator("section[data-footnotes]")).toHaveCount(1);
    await expect(section).toHaveCount(1);
    await expect(page.locator('[id="footnote-label"]')).toHaveCount(1);
    await expect(section.locator("h2")).toHaveText("Footnotes");
    // DOM order: Note, Aside (a, lower, star), Note, Box (b, upper, under).
    // Identical definitions share a number; "case" and "Case" do not.
    await expect(card.locator("a[data-footnote-ref]")).toHaveText(["1", "2", "3", "4", "1", "2", "5", "4"]);
    await expect(section.locator("ol > li")).toHaveText([
      /^\s*Note definition\./,
      /^\s*Same text in two sources\./,
      /^\s*case matters\./,
      // The entry keeps the first definition: Aside's, with its line break.
      /^\s*An emphasized\s+word\./,
      /^\s*Case matters\./,
    ]);
    // The section is the last rendered content before the TOC line.
    const last = await card.evaluate((actual) => {
      const tocLine = actual.querySelector('[data-testid="toc-line"]');
      return tocLine?.previousElementSibling?.matches("section[data-footnotes]") ?? false;
    });
    expect(last).toBe(true);
  });

  test("footnotes: IDs are unique and every footnote link has one target", async ({ page }) => {
    const card = page.getByTestId("footnotes-generated-section").locator("[data-actual]");
    const ids = await page.locator("[id]").evaluateAll((all) => all.map((element) => element.id));
    const footnoteIds = ids.filter((id) => id.includes("user-content-") || id === "footnote-label");
    expect(footnoteIds.filter((id, index) => footnoteIds.indexOf(id) !== index)).toEqual([]);

    const targets = await card
      .locator("a[data-footnote-ref], a[data-footnote-backref]")
      .evaluateAll((links) => links.map((link) => link.getAttribute("href").slice(1)));
    const describedBy = await card
      .locator("a[data-footnote-ref]")
      .evaluateAll((links) => links.map((link) => link.getAttribute("aria-describedby")));
    expect(targets).toHaveLength(16);
    for (const id of [...targets, ...describedBy]) {
      await expect(page.locator(`[id="${id}"]`), `#${id}`).toHaveCount(1);
    }
  });

  test("footnotes: a reference and its backlink round-trip", async ({ page }) => {
    const card = page.getByTestId("footnotes-generated-section").locator("[data-actual]");
    // Box's [^b] lands on Aside's identical [^a] and returns by its own backlink.
    await card.locator('[id="box-user-content-fnref-b"]').click();
    await expect(page).toHaveURL(/#aside-user-content-fn-a$/);
    await expect(page.locator(":target")).toHaveText(/^\s*Same text in two sources/);
    await card.locator('a[data-footnote-backref][href="#box-user-content-fnref-b"]').click();
    await expect(page).toHaveURL(/#box-user-content-fnref-b$/);
    await expect(page.locator(":target")).toHaveAttribute("id", "box-user-content-fnref-b");
  });

  test("footnotes: identical definitions are one entry with a backlink per reference", async ({
    page,
  }) => {
    const card = page.getByTestId("footnotes-generated-section").locator("[data-actual]");
    const entries = card.locator("section[data-footnotes] ol > li");
    const backlinksOf = (index) =>
      entries
        .nth(index)
        .locator("a[data-footnote-backref]")
        .evaluateAll((links) => links.map((link) => [link.getAttribute("href"), link.getAttribute("aria-label")]));

    expect(await entries.evaluateAll((items) => items.map((item) => item.id))).toEqual([
      "note-user-content-fn-n",
      "aside-user-content-fn-a",
      "aside-user-content-fn-lower",
      "aside-user-content-fn-star",
      "box-user-content-fn-upper",
    ]);
    // A source used twice.
    expect(await backlinksOf(0)).toEqual([
      ["#note-user-content-fnref-n", "Back to reference 1"],
      ["#note-1-user-content-fnref-n", "Back to reference 1-2"],
    ]);
    // The same text under different names in two sources.
    expect(await backlinksOf(1)).toEqual([
      ["#aside-user-content-fnref-a", "Back to reference 2"],
      ["#box-user-content-fnref-b", "Back to reference 2-2"],
    ]);
    // Case counts: two entries.
    expect(await backlinksOf(2)).toEqual([["#aside-user-content-fnref-lower", "Back to reference 3"]]);
    expect(await backlinksOf(4)).toEqual([["#box-user-content-fnref-upper", "Back to reference 5"]]);
    // *x* and _x_, with and without a line break: one entry.
    expect(await backlinksOf(3)).toEqual([
      ["#aside-user-content-fnref-star", "Back to reference 4"],
      ["#box-user-content-fnref-under", "Back to reference 4-2"],
    ]);
    await expect(entries.nth(3).locator("em")).toHaveText("emphasized");
  });

  test("footnotes: references without a definition in their own file stay text", async ({ page }) => {
    const card = page.getByTestId("footnotes-unbound");
    await expect(card.locator("section[data-footnotes]")).toHaveCount(0);
    await expect(card.locator("a[data-footnote-ref]")).toHaveCount(0);
    await expect(card.locator("[data-actual]")).toContainText(
      "Loose [^nobody], [^shared] and [^shared] stay text.",
    );
  });

  test("footnotes: no footnotes anywhere renders no section and no TOC entry", async ({ page }) => {
    const card = page.getByTestId("footnotes-none");
    await expect(card.locator("section[data-footnotes]")).toHaveCount(0);
    await expect(card.getByTestId("toc-line")).toHaveText("TOC: #plain-plain");
  });

  test("csr: MDXClient renders on the server and hydrates", async ({ page }, testInfo) => {
    const csr = page.getByTestId("csr-article");
    await expect(csr.getByTestId("shout")).toHaveText("January 15th, 2026!");
    await expect(csr).toHaveAttribute(
      "data-hydrated",
      String(javaScriptEnabled(testInfo)),
    );
  });
});
