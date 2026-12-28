import { fileURLToPath } from "node:url";
import createMDX from "@next/mdx";
import remarkGfm from "remark-gfm";
import rehypeFlexibleSlug from "rehype-flexible-slug";

const root = fileURLToPath(new URL(".", import.meta.url));

// Turbopack requires serializable plugin names; Webpack uses plugin functions.
const webpackMode = process.env.NMRC_BUNDLER === "webpack";
const rscDirectory = fileURLToPath(
  new URL("./content/precompiled/partials/", import.meta.url),
);

// Raw partials that lib/*-partials.ts discover and register as `sources`.
const rawDirectories = ["./content/runtime/partials/", "./content/runtime/footnotes/partials/"].map(
  (directory) => fileURLToPath(new URL(directory, import.meta.url)),
);

// Standalone output is opt-in so `next start` keeps working for the main suites.
const standalone = process.env.NMRC_OUTPUT === "standalone";

// Separately tested deployment configuration, off by default: files that the
// /native-fallback route loads only through a native import() at request
// time. File tracing cannot see such imports, so standalone output omits them.
const traceNativeImports = process.env.NMRC_TRACE_NATIVE === "1";

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: root,
  ...(standalone && { output: "standalone" }),

  // Inlined at build time so /native-fallback reports how it was built.
  env: {
    NMRC_BUILD_BUNDLER: webpackMode ? "webpack" : "turbopack",
    NMRC_BUILD_OUTPUT: standalone ? "standalone" : "default",
    NMRC_BUILD_TRACE_NATIVE: traceNativeImports ? "on" : "off",
  },
  ...(traceNativeImports && {
    outputFileTracingIncludes: {
      "/native-fallback": [
        "./native-modules/**/*",
        "./node_modules/date-fns/**/*",
      ],
      // Only MDX imports react-icons natively; the page's bundled import does not trace it.
      "/stress/third-party": ["./node_modules/react-icons/**/*"],
    },
  }),

  turbopack: {
    root,
    rules: {
      "*.mdx": {
        condition: { query: "?raw" },
        type: "text",
      },
    },
  },

  ...(webpackMode
    ? {
        webpack(config, { isServer, webpack }) {
          config.module.rules.push({
            test: /\.mdx$/,
            include: rawDirectories,
            type: "asset/source",
          });

          for (const name of ["raw-partials", "footnote-partials"]) {
            config.plugins.push(
              new webpack.NormalModuleReplacementPlugin(
                new RegExp(`[/\\\\]lib[/\\\\]${name}\\.ts$`),
                fileURLToPath(new URL(`./lib/${name}.webpack.ts`, import.meta.url)),
              ),
            );
          }

          if (isServer) {
            config.module.rules.push({
              test: /\.mdx$/,
              include: rscDirectory,
              resolve: { conditionNames: ["react-server", "..."] },
            });
          }

          return config;
        },
      }
    : {}),
};

export default createMDX({
  extension: /content[/\\]precompiled[/\\].*\.mdx$/,
  options: {
    remarkPlugins: webpackMode ? [remarkGfm] : ["remark-gfm"],
    rehypePlugins: webpackMode ? [rehypeFlexibleSlug] : ["rehype-flexible-slug"],
  },
})(nextConfig);
