import { pathToFileURL } from "node:url";
import { test, expect, visit } from "./fixtures.mjs";

/**
 * Native module import fallback in production. The expectations depend on the
 * deployment and on how the build was made, which the page reports:
 *
 * - standard:   `next start` in the project. Every unregistered import resolves.
 * - standalone: an isolated copy of `.next/standalone`, started by
 *   scripts/standalone-server.mjs under the Node.js permission model.
 *   - npm packages that MDX imports only natively are not in the output file
 *     trace, so they are missing unless `outputFileTracingIncludes` adds them
 *     (`NMRC_TRACE_NATIVE=1`). The same applies to the npm dependencies of a
 *     native local module.
 *   - Local modules under `join(process.cwd(), "native-modules/")` are traced
 *     by both bundlers and are present.
 *   - Webpack bakes the build-time path into `import.meta.url`, so a baseUrl
 *     derived from it points into the original source tree.
 */

const deployment = process.env.NMRC_DEPLOYMENT === "standalone" ? "standalone" : "standard";

const TARGETS = {
  builtin: { specifier: "node:path", value: "nmrc/native" },
  npm: { specifier: "date-fns", value: "2026-01-15" },
  local: { specifier: "./greeting.mjs", value: "Hello, NMRC (local module)" },
  registry: { specifier: "@registry/greeting", value: "Hello, NMRC (registry)" },
  localDependency: {
    specifier: "./published.mjs",
    value: "Published 2026-01-15 (local module + date-fns)",
  },
};

// [mode, MRF registry, root and nested raw sources, native fallback enabled]
const MODES = [
  ["mrf", true, false, true],
  ["mrf-off", true, false, false],
  ["scf", false, true, true],
  ["scf-mrf", true, true, true],
  ["scf-mrf-off", true, true, false],
  ["sicf", false, true, true],
  ["sicf-mrf", true, true, true],
  ["sicf-mrf-off", true, true, false],
];

const notRegistered = (target) =>
  new RegExp(
    `\\[module resolution in mdx\\] Module "${
      target === "local" ? "file:///.+/native-modules/greeting\\.mjs" : TARGETS[target].specifier
    }" is not registered`,
  );
const missingDateFns = /Cannot find package 'date-fns' imported from /;
const accessDenied = /Access to this API has been restricted/;

/** `{ value }` for a successful import, `{ error }` for an expected failure. */
function expectation(target, fallback, build) {
  if (target === "registry") return { value: TARGETS.registry.value };
  if (!fallback) return { error: notRegistered(target) };
  const needsDateFns = target === "npm" || target === "localDependency";
  if (needsDateFns && deployment === "standalone" && build.traceNative === "off") {
    return { error: missingDateFns };
  }
  return { value: TARGETS[target].value };
}

function matrix(mode, registry, composes) {
  const probes = [];
  for (const target of ["builtin", "npm", "local", "registry"]) {
    if (target === "registry" && !registry) continue;
    for (const kind of ["static", "dynamic"]) {
      for (const location of composes ? ["root", "nested"] : ["root"]) {
        probes.push({ id: `${mode}/${target}/${kind}/${location}`, target });
      }
    }
  }
  return probes;
}

async function readBuild(page) {
  const text = (id) => page.getByTestId(id).textContent();
  return {
    bundler: await text("bundler"),
    output: await text("output"),
    traceNative: await text("trace-native"),
    deployment: await text("deployment"),
    cwd: await text("cwd"),
    moduleUrl: await text("module-url"),
  };
}

async function expectRows(rows, probes, build) {
  await expect(rows).toHaveCount(probes.length);
  for (const [index, probe] of probes.entries()) {
    const row = rows.nth(index);
    const expected = probe.expected ?? expectation(probe.target, probe.fallback, build);
    await expect(row, probe.id).toHaveAttribute("data-probe", probe.id);
    await expect(row, probe.id).toHaveAttribute("data-outcome", expected.value ? "ok" : "error");
    const actual = row.locator("td[data-actual]");
    if (expected.value) await expect(actual, probe.id).toHaveText(expected.value);
    else await expect(actual, probe.id).toHaveText(expected.error);
  }
}

test.describe("native fallback", () => {
  test("the page was built and served as this test run expects", async ({ page }) => {
    await visit(page, "/native-fallback");
    const build = await readBuild(page);

    expect(build.deployment).toBe(deployment);
    expect(build.output).toBe(deployment === "standalone" ? "standalone" : "default");
    expect(["turbopack", "webpack"]).toContain(build.bundler);
    expect(["on", "off"]).toContain(build.traceNative);
  });

  test("import.meta.url: Turbopack relocates it, Webpack keeps the build path", async ({
    page,
  }) => {
    await visit(page, "/native-fallback");
    const build = await readBuild(page);
    const deployed = `${pathToFileURL(build.cwd).href}/app/native-fallback/page.tsx`;

    if (deployment === "standalone" && build.bundler === "webpack") {
      expect(build.moduleUrl).not.toBe(deployed);
      expect(build.moduleUrl).toMatch(/^file:\/\/\/.+\/app\/native-fallback\/page\.tsx$/);
    } else {
      expect(build.moduleUrl).toBe(deployed);
    }
  });

  for (const [mode, registry, composes, fallback] of MODES) {
    test(`${mode}: every probe imports or fails as expected`, async ({ page }) => {
      await visit(page, "/native-fallback");
      const build = await readBuild(page);
      const probes = matrix(mode, registry, composes).map((probe) => ({ ...probe, fallback }));
      await expectRows(page.getByTestId(`mode-${mode}`).locator("tbody tr"), probes, build);
    });
  }

  test("a native local module resolves its own npm dependency at request time", async ({
    page,
  }) => {
    await visit(page, "/native-fallback");
    const build = await readBuild(page);
    const probes = ["static", "dynamic"].map((kind) => ({
      id: `dependency/${kind}`,
      target: "localDependency",
      fallback: true,
    }));
    await expectRows(page.getByTestId("dependency").locator("tbody tr"), probes, build);
  });

  test("baseUrl from process.cwd() is portable; from import.meta.url it depends on the bundler", async ({
    page,
  }) => {
    await visit(page, "/native-fallback");
    const build = await readBuild(page);
    const local = { value: TARGETS.local.value };
    const probes = [
      { id: "baseurl/cwd", expected: local },
      {
        id: "baseurl/import-meta-url",
        expected:
          deployment === "standalone" && build.bundler === "webpack"
            ? { error: accessDenied }
            : local,
      },
    ];
    await expectRows(page.getByTestId("baseurl").locator("tbody tr"), probes, build);
  });
});
