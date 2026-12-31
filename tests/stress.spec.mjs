import { test as base } from "@playwright/test";
import { test, expect, visit, javaScriptEnabled, expectCard } from "./fixtures.mjs";

/**
 * Stress routes (STRESS-TEST-PLAN.md). Expected values are the observed
 * behavior of NMRC 3.1.0-beta.27; cards titled "Finding S…" document a break
 * (STRESS-FINDINGS.md), so a fixed NMRC makes these tests fail and the
 * finding can be closed.
 */

const CARDS = {
  "/stress/guide": ["guide-props-twice", "guide-expression-headings", "guide-conditional", "guide-conditional-resolved", "guide-wrapper"],
  "/stress/inline-partial": ["inline-nesting", "inline-span-components"],
  "/stress/blog": ["blog-repeated-ids", "blog-vfile-data", "blog-markdown-partial", "blog-markdown-as-mdx", "blog-markdown-detect"],
  "/stress/modules": [
    "modules-client-component",
    "modules-server-component",
    "modules-hook-component",
    "modules-not-a-namespace",
    "modules-missing-default-registry",
    "modules-subpath-registry-only",
    "modules-subpath-fallback",
    "modules-missing-binding",
    "modules-misspelled-native",
    "modules-missing-default-native",
    "modules-namespace-native",
    "modules-native-elements",
  ],
  "/stress/errors": [
    "errors-syntax-in-partial",
    "errors-misspelled-partial",
    "errors-misspelled-partial-variants",
    "errors-export-vs-scope",
    "errors-export-vs-scope-in-root",
    "errors-yaml-in-partial",
    "errors-yaml-in-root",
    "errors-article-path",
    "errors-article-path-markdown",
    "errors-missing-component",
    "errors-on-error-control",
  ],
  "/stress/listing": ["listing-duplicate-ids", "listing-shared-scope", "listing-article-prefix"],
  "/stress/footnotes": ["footnotes-jsx-expressions"],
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
  "/stress/third-party": ["third-party-registered", "third-party-share-react"],
  "/stress/native-throws": ["native-throws-on-load"],
};

const ids = (locator) => locator.evaluateAll((elements) => elements.map((element) => element.id));

test("index lists every stress route", async ({ page }) => {
  await visit(page, "/stress");
  await expect(page.getByTestId("stress-routes").getByRole("link")).toHaveCount(16);
});

for (const [route, cards] of Object.entries(CARDS)) {
  // The inline partial page has a hydration error by design; see below.
  const run = route === "/stress/inline-partial" ? base : test;
  run.describe(route, () => {
    run(`renders ${cards.length} probe cards that match their expectations`, async ({ page }, testInfo) => {
      const response = await page.goto(route, { waitUntil: "load" });
      expect(response?.status()).toBe(200);
      await expect(page.getByTestId(`group-stress-${route.split("/")[2]}`).locator("[data-check]")).toHaveCount(
        cards.length,
      );
      for (const id of cards) await expectCard(page, id, testInfo);
    });
  });
}

test.describe("/stress/guide", () => {
  test.beforeEach(async ({ page }) => visit(page, "/stress/guide"));

  test("the two Install uses render their props and have unique heading IDs", async ({ page }) => {
    const article = page.getByTestId("stress-guide");
    await expect(article.locator("h3", { hasText: "Install" })).toHaveText([
      "Install @acme/cli",
      "Install @acme/next-plugin",
    ]);
    expect(await ids(article.locator("h3", { hasText: "Install" }))).toEqual([
      "install-install-",
      "install-1-install-",
    ]);
  });

  test("every TOC link has exactly one target; the conditional FAQ is not listed", async ({ page }) => {
    const hrefs = await page.getByTestId("toc").getByRole("link").evaluateAll((links) =>
      links.map((link) => link.getAttribute("href")),
    );
    expect(hrefs).not.toContain("#frequently-asked-questions");
    for (const href of hrefs) {
      await expect(page.locator(`[id="${href.slice(1)}"]`), href).toHaveCount(1);
    }
    // Finding S2: the FAQ is on the page but not in the TOC.
    await expect(page.getByTestId("stress-guide").locator("#frequently-asked-questions")).toHaveCount(1);
  });

  test("Note N1: an expression in a code block stays literal", async ({ page }) => {
    await expect(page.getByTestId("stress-guide").locator("pre code").first()).toHaveText(
      "npm install {props.pkg}",
    );
  });

  test("Finding S1: the h1 with an expression has an empty ID", async ({ page }) => {
    const h1 = page.getByTestId("stress-guide").locator("h1");
    await expect(h1).toHaveText("Getting started with Acme CLI");
    await expect(h1).toHaveAttribute("id", "");
  });
});

base.describe("/stress/inline-partial", () => {
  base("Finding S3: the browser splits the nested paragraph; React reports a hydration error", async ({
    page,
  }, testInfo) => {
    const errors = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/stress/inline-partial", { waitUntil: "load" });
    const article = page.getByTestId("stress-inline");
    if (javaScriptEnabled(testInfo)) {
      await expect.poll(() => errors.join("\n")).toMatch(
        // React 19 production: #418 is a hydration mismatch.
        /Minified React error #418|<p> cannot be a descendant of <p>|hydrat/i,
      );
    } else {
      // The HTML parser closes the outer <p> before the partial's <p>.
      await expect(article.locator("p p")).toHaveCount(0);
      await expect(article.locator("p").first()).toHaveText("Before you upgrade,");
      expect(errors).toEqual([]);
    }
  });
});

base("S3 solved: the inline use with components={{ p: \"span\" }} keeps one paragraph", async ({ page }) => {
  await page.goto("/stress/inline-partial", { waitUntil: "load" });
  for (const id of ["inline-fixed-once", "inline-fixed-per-occurrence"]) {
    const fixed = page.getByTestId(id);
    await expect(fixed.locator("p")).toHaveCount(1);
    await expect(fixed.locator("p > span > strong")).toHaveText("back up your configuration.");
    await expect(fixed.locator("p p")).toHaveCount(0);
  }
});

test.describe("/stress/blog", () => {
  test.beforeEach(async ({ page }) => visit(page, "/stress/blog"));

  test("the bio reads its own frontmatter and the post's reading time", async ({ page }) => {
    const article = page.getByTestId("stress-blog");
    await expect(article.getByText("Ada Lovelace, Staff engineer.", { exact: false }).first()).toBeVisible();
    // Finding S5: the bio shows the root's value.
    await expect(article.getByText("Reading time of this bio: 7 min.", { exact: false })).toHaveCount(2);
  });

  test("Note N2: both bio headings share one ID", async ({ page }) => {
    await expect(page.getByTestId("stress-blog").locator('[id="about-the-author"]')).toHaveCount(2);
  });

  test("the root reads a named export of a partial", async ({ page }) => {
    const article = page.getByTestId("stress-blog");
    await expect(article).toContainText("This post links to 2 related posts.");
    await expect(article.getByRole("link")).toHaveText(["Choosing a static host", "Caching for static sites"]);
  });

  test("S4: with format 'detect', an HTML block in a .md partial is dropped with its text", async ({ page }) => {
    const card = page.getByTestId("blog-markdown-detect").locator("[data-actual]");
    await expect(card).toContainText("After the block.");
    await expect(card).not.toContainText("Inside a block div.");
    await expect(card.locator("div", { hasText: "Inside a block div." })).toHaveCount(0);
  });

  test("Note N3: the imported Callout partial shadows components.Callout", async ({ page }) => {
    const article = page.getByTestId("stress-blog");
    await expect(article).toContainText("This callout comes from the partial Callout.mdx.");
    await expect(article).not.toContainText("This callout comes from the components prop.");
  });
});

test.describe("/stress/modules", () => {
  test("a Client Component from modules hydrates", async ({ page }, testInfo) => {
    await visit(page, "/stress/modules");
    const counter = page.getByTestId("counter");
    await expect(counter).toHaveText("Clicked 2 times");
    if (javaScriptEnabled(testInfo)) {
      await counter.click();
      await expect(counter).toHaveText("Clicked 3 times");
    }
  });

  test("a registered component that imports react renders with useId() IDs", async ({ page }) => {
    await visit(page, "/stress/modules");
    const badges = page.locator('[data-badge="registry-id"]');
    await expect(badges).toHaveText(["default badge", "named pill"]);
    const [first, second] = await ids(badges);
    expect(first).toMatch(/^_[A-Za-z]+_\w+_$/);
    expect(second).toMatch(/^_[A-Za-z]+_\w+_$/);
    expect(first).not.toBe(second);
  });
});

/**
 * Routes that fail while rendering, on purpose: the server answers 500 and
 * error.tsx renders on the client. Both errors are expected behavior.
 * `next dev` shows the real message (`devMessage`); production redacts it.
 */
const RENDER_FAILURES = {
  // Expected with two copies of React: badges.mjs loads its own "react" through
  // Node.js, not the copy that renders the page, so useId() has no active renderer.
  "/stress/native-hooks": {
    title: "Finding S13: a native component that calls a hook",
    devMessage: "Cannot read properties of null (reading 'useId')",
  },
  // Normal @mdx-js/mdx behavior: the MDX uses <PricingTable />, but nothing
  // imports it or provides it in `components`.
  "/stress/errors/missing-component": {
    title: "A missing component with onError (MDX error at render time)",
    devMessage: "Expected component `PricingTable` to be defined",
  },
};

for (const [route, { title, devMessage }] of Object.entries(RENDER_FAILURES)) {
  base(`${title} fails at render time (${route})`, async ({ page }, testInfo) => {
    const response = await page.goto(route, { waitUntil: "load" });
    expect(response?.status()).toBe(500);
    // onError never renders.
    await expect(page.getByTestId("on-error")).toHaveCount(0);
    if (javaScriptEnabled(testInfo)) {
      await expect(page.getByTestId("error-boundary")).toBeVisible();
      // React 19 production redacts the server error (#441); the digest is kept.
      const message = page.getByTestId("error-message");
      await expect(message).toHaveText(/\S/);
      const text = await message.innerText();
      if (!/Minified React error #441|Server Components render/.test(text)) {
        expect(text).toContain(devMessage);
      }
    }
  });
}

test("S9 fixed: invalid root frontmatter with MDXRemote renders onError", async ({ page }) => {
  await visit(page, "/stress/errors/frontmatter");
  await expect(page.getByTestId("error-boundary")).toHaveCount(0);
  await expect(page.getByTestId("on-error")).toContainText(
    "onError: [next-mdx-remote-client] error parsing the frontmatter:",
  );
  await expect(page.getByTestId("on-error")).toContainText("this is line 2 of the file.");
});

// The same MDX as /stress/native-hooks (see RENDER_FAILURES), with recma-mdx-share-react:
// badges.mjs gets the React that renders the page, so useId() works and nothing fails.
test("S13 fix: the same MDX as /stress/native-hooks renders with recma-mdx-share-react", async ({ page }) => {
  await visit(page, "/stress/native-hooks-shared");
  await expect(page.getByTestId("error-boundary")).toHaveCount(0);
  const article = page.getByTestId("stress-native-hooks-shared");
  await expect(article.getByTestId("error")).toHaveCount(0);
  await expect(article).toHaveText("Native with a hook: id badge");
  await expect(article.locator('[data-badge="id"]')).toHaveAttribute("id", /^_[A-Za-z]+_\w+_$/);
});

// The same MDX as /stress/errors/missing-component (see RENDER_FAILURES), with
// recma-mdx-escape-missing-components: <PricingTable /> is still not provided, but
// its default value is `() => null`, so it renders nothing and nothing fails.
test("the same MDX as /stress/errors/missing-component renders with recma-mdx-escape-missing-components", async ({
  page,
}) => {
  await visit(page, "/stress/errors/missing-component-escaped");
  await expect(page.getByTestId("error-boundary")).toHaveCount(0);
  await expect(page.getByTestId("on-error")).toHaveCount(0);
  const article = page.getByTestId("stress-missing-component-escaped");
  await expect(article.getByRole("heading", { name: "Pricing" })).toBeVisible();
  // Only the heading: the missing component leaves no text.
  await expect(article).toHaveText("Pricing");
});

test.describe("/stress/listing", () => {
  test("Finding S11: the Summary heading ID repeats across the two documents", async ({ page }) => {
    await visit(page, "/stress/listing");
    await expect(page.locator('[id="summary-summary"]')).toHaveCount(2);
  });
});

test.describe("/stress/native-hooks-runtime", () => {
  test("S13 fix: both native badges render with a useId() ID", async ({ page }) => {
    await visit(page, "/stress/native-hooks-runtime");
    const badges = page.locator('[data-badge="runtime-id"]');
    await expect(badges).toHaveCount(2);
    // A useId() value, for example "_S_1_" in Server Components.
    for (const id of await ids(badges)) expect(id).toMatch(/^_[A-Za-z]+_\w+_$/);
  });

  test("S13 fix: recma-mdx-share-react badges render with useId() IDs", async ({ page }) => {
    await visit(page, "/stress/native-hooks-runtime");
    const badges = page.locator('[data-badge="id"]');
    // Named, default, SCF and the two SICF instances.
    await expect(badges).toHaveText(["named badge", "default badge", "partial badge", "partial badge", "partial badge"]);
    const values = await ids(badges);
    for (const id of values) expect(id).toMatch(/^_[A-Za-z]+_\w+_$/);
    expect(new Set(values.slice(3)).size, "the SICF instances have their own IDs").toBe(2);
  });
});

base("parallel requests with and without recma-mdx-share-react keep their results", async ({ request }, testInfo) => {
  base.skip(javaScriptEnabled(testInfo), "Server-side only; runs once.");
  const routes = [
    ["/stress/native-hooks-runtime", 200, ">named badge</strong>"],
    ["/stress/native-hooks", 500, null],
    ["/stress/modules", 200, ">native badge</strong>"],
  ];
  const requests = Array.from({ length: 8 }, () => routes).flat();
  const responses = await Promise.all(requests.map(([route]) => request.get(route)));
  for (const [index, response] of responses.entries()) {
    const [route, status, text] = requests[index];
    expect(response.status(), route).toBe(status);
    if (text) expect(await response.text(), route).toContain(text);
  }
});
