import { test, expect, visit } from "./fixtures.mjs";

const pseudo = (locator, which, property) =>
  locator.evaluate(
    (element, [which, property]) => getComputedStyle(element, which).getPropertyValue(property),
    [which, property],
  );

test("clicking a TOC link points a hand at the target heading without moving it", async ({
  page,
}) => {
  await visit(page, "/scf-raw");
  const heading = page.getByTestId("scf-raw").getByRole("heading", { name: "Disclaimer" });
  const before = await heading.boundingBox();
  expect(await pseudo(heading, "::before", "content")).toBe("none");

  await page.getByTestId("toc").getByRole("link", { name: "Disclaimer" }).click();

  await expect(page).toHaveURL(/#disclaimer-disclaimer$/);
  await expect(page.locator(":target")).toHaveAttribute("id", "disclaimer-disclaimer");
  expect(await pseudo(heading, "::before", "content")).toBe('"👉"');
  expect(await pseudo(heading, "::before", "position")).toBe("absolute");

  // Same size and same x position: the hand is drawn outside the text flow.
  const after = await heading.boundingBox();
  expect(after?.x).toBe(before?.x);
  expect(after?.width).toBe(before?.width);
  expect(after?.height).toBe(before?.height);
});

test("a duplicated ID marks only its first heading as the target", async ({ page }) => {
  await visit(page, "/scf-raw-glob");
  await page.getByTestId("toc").getByRole("link", { name: "Heading For Note" }).nth(1).click();

  const notes = page.getByTestId("scf-raw-glob").getByRole("heading", { name: "Heading For Note" });
  expect(await pseudo(notes.nth(0), "::before", "content")).toBe('"👉"');
  expect(await pseudo(notes.nth(1), "::before", "content")).toBe("none");
});

for (const route of ["sicf-raw", "sicf-raw-glob"]) {
  test(`${route}: the second Note link marks only the second Note heading`, async ({ page }) => {
    await visit(page, `/${route}`);
    await page.getByTestId("toc").getByRole("link", { name: "Heading For Note" }).nth(1).click();

    await expect(page).toHaveURL(/#note-1-heading-for-note$/);
    const notes = page.getByTestId(route).getByRole("heading", { name: "Heading For Note" });
    expect(await pseudo(notes.nth(0), "::before", "content")).toBe("none");
    expect(await pseudo(notes.nth(1), "::before", "content")).toBe('"👉"');
  });
}

for (const route of [
  "mrf-with-loader",
  "mrf-evaluated-module",
  "scf-raw",
  "scf-raw-glob",
  "sicf-raw",
  "sicf-raw-glob",
]) {
  test(`${route}: hovering a heading shows its #id in a tooltip`, async ({ page }) => {
    await visit(page, `/${route}`);
    const article = page.getByTestId(route);

    // The h1 renders {frontmatter.title}, an expression without text at rehype
    // time, so the slug plugin gives it an empty ID; it gets no tooltip.
    await expect(article.locator("h1")).toHaveAttribute("id", "");
    await expect(article.locator("h1 .tooltip")).toHaveCount(0);

    const headings = article.locator(':is(h1, h2, h3)[id]:not([id=""])');
    await expect(headings).toHaveCount(5);
    for (const heading of await headings.all()) {
      const id = await heading.getAttribute("id");
      const tooltip = heading.locator(":scope > .tooltip");
      await expect(tooltip).toHaveAttribute("data-tooltip", `#${id}`);
      // The label is CSS-only: not part of the heading's text.
      await expect(heading).not.toContainText("#");

      expect(await pseudo(tooltip, "::after", "opacity")).toBe("0");
      await heading.hover();
      expect(await pseudo(tooltip, "::after", "opacity")).toBe("1");
      expect(await pseudo(tooltip, "::after", "content")).toBe(`"#${id}"`);
    }
  });
}
