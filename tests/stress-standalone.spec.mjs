import { test, expect, visit, expectCard } from "./fixtures.mjs";

/**
 * The stress routes with native imports, against the isolated standalone copy
 * (scripts/standalone-server.mjs, Node.js permission model). Both bundlers
 * trace `join(process.cwd(), "content/stress/native/")`, so the local modules
 * are present with and without NMRC_TRACE_NATIVE. react-icons, which only MDX
 * imports natively (the page imports it through the bundler), is present only
 * with NMRC_TRACE_NATIVE=1, which adds it to outputFileTracingIncludes.
 */

const CARDS = {
  "/stress/native-hooks-runtime": [
    "native-runtime-react-plain",
    "native-runtime-react-mrf",
    "native-share-react-named",
    "native-share-react-default",
    "native-share-react-scf",
    "native-share-react-sicf",
  ],
  "/stress/native-load-order": [
    "load-order-plain-first",
    "load-order-plugin-second",
    "load-order-plugin-first",
    "load-order-plain-second",
  ],
  "/stress/native-throws": ["native-throws-on-load"],
};

for (const [route, cards] of Object.entries(CARDS)) {
  test(`standalone: ${route} matches its probe cards`, async ({ page }, testInfo) => {
    await visit(page, route);
    for (const id of cards) await expectCard(page, id, testInfo);
  });
}

test("standalone: react-icons, imported only natively, needs outputFileTracingIncludes", async ({ page }) => {
  // /native-fallback reports how the build was made.
  await visit(page, "/native-fallback");
  const traced = (await page.getByTestId("trace-native").textContent()) === "on";
  await visit(page, "/stress/third-party");
  await expect(page.getByTestId("third-party-registered").locator("[data-actual]")).toContainText("Registered: GitHub");
  await expect(page.getByTestId("third-party-share-react").locator("[data-actual]")).toContainText(
    traced ? "Icon: GitHub" : /Cannot find package 'react-icons' imported from /,
  );
});
