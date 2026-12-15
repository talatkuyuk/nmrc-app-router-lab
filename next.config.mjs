import { fileURLToPath } from "node:url";
import createMDX from "@next/mdx";
import remarkGfm from "remark-gfm";
import rehypeSlug from "rehype-slug";

const root = fileURLToPath(new URL(".", import.meta.url));

// Turbopack requires serializable plugin names; Webpack uses plugin functions.
const webpackMode = process.env.NMRC_BUNDLER === "webpack";
const rscDirectory = fileURLToPath(
  new URL("./content/precompiled/partials/", import.meta.url),
);

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: root,
  turbopack: { root },

  ...(webpackMode
    ? {
        webpack(config, { isServer }) {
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

// Only the first method imports MDX through the bundler. The others use readFile.
export default createMDX({
  options: {
    remarkPlugins: webpackMode ? [remarkGfm] : ["remark-gfm"],
    rehypePlugins: webpackMode ? [rehypeSlug] : ["rehype-slug"],
  },
})(nextConfig);
