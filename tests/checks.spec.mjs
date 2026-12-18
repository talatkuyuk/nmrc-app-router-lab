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

  test("csr: MDXClient renders on the server and hydrates", async ({ page }, testInfo) => {
    const csr = page.getByTestId("csr-article");
    await expect(csr.getByTestId("shout")).toHaveText("January 15th, 2026!");
    await expect(csr).toHaveAttribute(
      "data-hydrated",
      String(javaScriptEnabled(testInfo)),
    );
  });
});
