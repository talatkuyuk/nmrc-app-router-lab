# Optional root matrix registration

The app can be validated independently without modifying the original 12 consumers. If you also want it to participate in the root commands, apply these small changes manually after the standalone validation. These instructions correspond to the public repository's current `projects.json`, `scripts/manage.mjs`, and `scripts/sync-fixtures.mjs`. Recheck your local copies first.

1. Append an entry to the `projects.json` array:

```json
{
  "name": "next16-app-router-module-resolution-and-import",
  "kind": "app",
  "react": 19,
  "next": 16,
  "routes": ["/mrf-with-loader", "/mrf-evaluated-module", "/scf-raw", "/scf-raw-glob", "/sicf-raw", "/sicf-raw-glob", "/native-fallback", "/footnotes-raw-glob", "/checks"],
  "reactVersion": "19.3.1",
  "suite": "module-resolution"
}
```

2. In `scripts/sync-fixtures.mjs`, at the start of `for (const p of projects)`, add:

```js
if (p.suite === "module-resolution") continue;
```

This consumer deliberately uses independent tutorial fixtures and its own strict public declaration probe.

3. In `scripts/manage.mjs`, in the `test` stage dispatch, preserve the existing Node and browser cases and insert the dedicated case:

```js
if (p.kind === "node") run(cwd, "test");
else if (p.suite === "module-resolution") run(cwd, "run", "test:built");
else { const { browserTest } = await import("./browser.mjs"); await browserTest(p, cwd, reportDir); }
```

The new app will use its own Playwright configuration and report directory. The root manager still records pass/fail in its summary; the existing browser harness is unchanged. Webpack remains a separate explicit `npm run validate:webpack` inside the new app. No root dependency change is needed.

4. Update the root README's matrix and test counts, explaining that this dedicated suite has a different fixture and Playwright path. The other consumers keep their existing exact NMRC versions unless deliberately updated. This app declares caret ranges (`^`); `scripts/manage.mjs` accepts an exact pin or a caret range in `assertInstalled`, and `update-nmrc` keeps the caret for a consumer that already declares NMRC with one.

5. From the repository root:

```sh
npm run setup -- next16-app-router-module-resolution-and-import
npm run fixtures:check
npm run versions -- next16-app-router-module-resolution-and-import
npm run validate -- next16-app-router-module-resolution-and-import
```

Install Chromium inside the app first (`cd next16-app-router-module-resolution-and-import && npm run browser:install`) if it has not already been installed. Commit its generated lockfile after verification. Do not add the new project to older-version all-consumer comparisons unless those versions support its feature contract.
