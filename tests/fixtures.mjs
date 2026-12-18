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
