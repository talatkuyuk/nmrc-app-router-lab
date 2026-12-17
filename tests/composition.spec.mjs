import { test, expect } from "@playwright/test";

let errors;
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
});
test.afterEach(async () => {
  expect(errors, "Browser errors").toEqual([]);
});

async function visit(page, route) {
  const response = await page.goto(route, { waitUntil: "load" });
  expect(response?.status()).toBe(200);
}

for (const method of ["precompiled", "raw", "raw-glob", "evaluated"]) {
  test(`${method}: complete tutorial article`, async ({ page }) => {
    await visit(page, `/${method}`);
    const article = page.getByTestId(method);
    await expect(
      article.getByRole("heading", {
        name: "Understanding module resolution in MDX",
      }),
    ).toHaveCSS("color", "rgb(0, 0, 139)");
    await expect(
      article.getByRole("heading", { name: "Article content" }),
    ).toHaveAttribute("id", "article-content");
    const disclaimer = article.getByRole("heading", { name: "Disclaimer" });
    await expect(disclaimer).toHaveAttribute("id", "disclaimer");
    await expect(disclaimer).toHaveCSS("color", "rgb(0, 100, 0)");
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
    await expect(
      article.getByText("Please note:", { exact: true }),
    ).toHaveCount(2);
    await expect(
      article.getByText("The information may change over time.", {
        exact: false,
      }),
    ).toHaveCount(2);
    await expect(
      article.getByText("Read the entire article for more details.", {
        exact: false,
      }),
    ).toHaveCount(0);
  });
}

test("provider binding, exports, metadata, alias, flag guard, composed AST and mixed registries", async ({
  page,
}) => {
  await visit(page, "/checks");
  await expect(
    page.getByTestId("standard").getByText("Standard RSC"),
  ).toHaveCSS("color", "rgb(128, 0, 128)");
  const override = page.getByTestId("override");
  await expect(override.getByTestId("override-badge")).toHaveText(
    "Standard RSC",
  );
  await expect(
    override.getByRole("heading", { name: "Bound heading" }),
  ).toHaveCSS("color", "rgb(0, 100, 0)");
  const exports = page.getByTestId("exports");
  await expect(exports.getByText("Evaluated export")).toHaveCSS(
    "color",
    "rgb(128, 0, 128)",
  );
  await expect(exports).toContainText("Version: 1.0");
  await expect(exports).toContainText("Result: 10");
  const metadata = page.getByTestId("metadata");
  await expect(metadata).toContainText("Inherited heading count: 2");
  await expect(metadata).toContainText("Nested heading count: 2");
  await expect(metadata).toContainText("Child title: Child frontmatter");
  await expect(metadata).toContainText("Unselected metadata: undefined");
  await expect(page.getByTestId("alias")).toContainText("Scope: scope format");
  await expect(page.getByTestId("alias")).toContainText("Import: value 42");
  await expect(page.getByTestId("guard")).toContainText(
    'Guard: [module resolution in mdx] The "modules" option requires "enableModuleResolution" to be enabled.',
  );
  const composed = page.getByTestId("composed");
  await expect(
    composed.getByRole("heading", { name: "Leaf heading", level: 3 }),
  ).toBeVisible();
  await expect(composed).toContainText(
    "Composed headings: root:Root heading | Child.mdx:Child heading | Leaf.mdx:Leaf heading",
  );
  const mixed = page.getByTestId("mixed");
  await expect(
    mixed.getByRole("heading", { name: "Plugin probe" }),
  ).toHaveCount(3);
  await expect(mixed.locator('h2[id="plugin-probe"]')).toHaveCount(3);
  await expect(
    mixed.getByRole("cell", { name: "42", exact: true }),
  ).toHaveCount(3);
  await expect(mixed.locator("del")).toHaveCount(3);
});
