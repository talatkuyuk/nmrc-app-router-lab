import { test as base, expect } from "@playwright/test";

/** Every test fails on uncaught page errors or console errors. */
export const test = base.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await use(page);
    expect(errors, "Browser errors").toEqual([]);
  },
});

export { expect };

export async function visit(page, route) {
  const response = await page.goto(route, { waitUntil: "load" });
  expect(response?.status()).toBe(200);
}

export function javaScriptEnabled(testInfo) {
  return testInfo.project.use.javaScriptEnabled !== false;
}

/** Asserts that every expected string of a probe card is in its actual output. */
export async function expectCard(page, id, testInfo) {
  const card = page.getByTestId(id);
  const actual = card.locator("[data-actual]");
  const expected = await card.locator("dd:not([data-actual]) > ul > li").allTextContents();
  expect(expected.length, `${id} lists expectations`).toBeGreaterThan(0);
  for (const value of expected) await expect(actual).toContainText(value);
  if (javaScriptEnabled(testInfo)) {
    await expect(card.getByTestId("status")).toHaveAttribute("data-state", "pass");
  }
}
