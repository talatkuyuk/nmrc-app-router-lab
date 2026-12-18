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

const rawDirectory = fileURLToPath(
  new URL("./content/runtime/partials/", import.meta.url),
);

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: root,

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
            include: rawDirectory,
            type: "asset/source",
          });

          config.plugins.push(
            new webpack.NormalModuleReplacementPlugin(
              /[/\\]app[/\\]scf-raw-glob[/\\]partials\.ts$/,
              fileURLToPath(
                new URL("./app/scf-raw-glob/partials.webpack.ts", import.meta.url),
              ),
            ),
          );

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
