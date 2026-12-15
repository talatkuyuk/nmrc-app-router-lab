# Next.js 16 App Router — Module Resolution and Import

Independent integration consumer for `next-mdx-remote-client@3.1.0-beta.4`, intended to be placed alongside the existing consumers in [next-mdx-remote-client-consumers](https://github.com/talatkuyuk/next-mdx-remote-client-consumers).

Uses Next.js and `@next/mdx` 16.5.1, React 19.3.1 and TypeScript 6.0.3. All direct dependencies are exact versions. No NMRC source checkout, links or overrides are required. Trusted local MDX only; Node.js runtime, localhost.

## Run after beta.4 is published

Use Node 24 LTS (or the existing consumer matrix's supported Node versions).

```sh
npm install
npm run browser:install
npm run validate
```

The initial install creates `package-lock.json`; commit it with the app after successful validation. Subsequent installs should use `npm ci`. No lockfile is provided because beta.4 was not yet published at creation time. Do not replace the exact beta version with `latest` or use force/legacy peer dependency installation.

Development: `npm run dev`, visit `http://127.0.0.1:3000`.

Production Turbopack: `npm run build && npm start`.

Webpack (macOS/Linux): `npm run validate:webpack` or `npm run dev:webpack`. The Webpack scripts select the separate loader configuration using `NMRC_BUNDLER=webpack`. The scoped `react-server` resolver rule for precompiled RSC MDX follows the existing NMRC Webpack tutorial; raw files are read from disk, so no raw loader rule is needed here.

Playwright runs against a production build, with and without JavaScript, on port 3216 (override via `NMRC_TEST_PORT`). It does not suppress console/page errors. Each bundler run has eight browser tests (four routes x two browser modes). `npm run test:built` tests the current production build without rebuilding. `npm run validate` runs strict package and app typechecks, build, then browser tests. The app contains no client-side feature requiring interactivity; the enabled-JS project checks the same rendered result and browser errors, not a separate hydration-state contract.

## Routes

| Route          | Registry values                        | Preparation                                                                 |
| -------------- | -------------------------------------- | --------------------------------------------------------------------------- |
| `/precompiled` | Two imported MDX namespaces            | `@next/mdx` compiles the partials; its bundler resolves `Note.mdx`.         |
| `/raw`         | Three raw MDX strings                  | NMRC prepares the reachable dependency graph and inherits scope/components. |
| `/evaluated`   | Three complete `result.mod` namespaces | Explicit evaluation in dependency order, `Note.mdx` first.                  |
| `/checks`      | Mixed values and standalone evaluation | Additional assertions described below.                                      |

The first method uses `content/precompiled/`, the other two use `content/runtime/`. The latter share byte-identical source files. All methods use the tutorial's same logical URL keys, independent of filesystem paths. Options are inline at each call site. There is no component wrapper, prop forwarding in the raw/evaluated approaches, or registry reconstruction of an evaluated namespace.

The first way deliberately uses `**Please note:** {props.text}` in `Note.mdx`: its callers pass `text` as a prop. The current tutorial copy uses `{notice}` in this precompiled file, which has no runtime scope injection and would be an unbound identifier. Correct the tutorial's first-way Note to match this fixture. Raw and evaluated Note retain `**Please note:** {notice}`. The first introduction intentionally uses its local `note` declaration, so the expected note texts differ between the first and other methods.

The additional `/checks` route verifies standard RSC provider binding (MRF OFF), explicit partial component overrides, named exports from direct namespace registration, root AST-derived metadata inherited by nested raw modules via `vfileDataIntoScope`, child frontmatter, unselected VFile data isolation, standard import aliasing, and a mixed precompiled/raw/evaluated registry with GFM tables and heading IDs. Duplicate `plugin-probe` IDs are intentional in this diagnostic route: plugins operate on separate document ASTs, not a merged document AST. The alias case uses a local registered namespace rather than an external package. The three main tutorial routes are kept independent of these additional checks.

## Add to the existing consumer repository

Extract this folder into the repository root. It is independently runnable without any root changes. Run the commands above inside the new folder.

The existing root `scripts/browser.mjs` and `scripts/sync-fixtures.mjs` assume the original generic consumer fixture suite. Do not register this app as a normal `kind: "app"` project without adapting those dispatch paths. For optional integration with the root `setup`, `versions`, `update-nmrc`, `typecheck:all`, `build:all`, `test:all` and `validate` commands, see `MATRIX-INTEGRATION.md`. No existing root files are included or overwritten by this ZIP.

## Verification status

Source/fixture and manifest checks were performed when generating this archive. Dependency installation, strict typechecking, Next production builds and Playwright runs still need to be performed against the published beta.4 package. The archive is not a claim that those integrations have already passed. Record Turbopack and Webpack results separately. Do not suppress errors or change dependency pins to obtain a green result.
