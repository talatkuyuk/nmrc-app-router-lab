import type { EvaluateOptions } from "next-mdx-remote-client/rsc";

const BASE = "https://example.com/stress/errors/";

/** Realistic mistakes, each as the MDX source and options a site would pass. */
export const CASES = {
  syntaxInPartial: {
    source: `import Callout from "./partials/Callout.mdx";\n\n<Callout />`,
    options: {
      parseFrontmatter: true,
      sources: {
        [`${BASE}partials/Callout.mdx`]: "---\ntitle: Tip\n---\n\n## {frontmatter.title}\n\n<Tip>\nUse the CLI.\n",
      },
      mdxOptions: { baseUrl: `${BASE}article.mdx` },
    },
  },
  misspelledPartial: {
    source: `import Callout from "./partials/Calout.mdx";\n\n<Callout />`,
    options: {
      sources: { [`${BASE}partials/Callout.mdx`]: "Tip." },
      mdxOptions: { baseUrl: `${BASE}article.mdx` },
    },
  },
  exportVsScopeInPartial: {
    source: `import Note from "./partials/Note.mdx";\n\n# Article: {title}\n\n<Note />`,
    options: {
      scope: { title: "Page title" },
      sources: { [`${BASE}partials/Note.mdx`]: 'export const title = "Note";\n\n## Partial: {title}' },
      mdxOptions: { baseUrl: `${BASE}article.mdx` },
    },
  },
  exportVsScopeInRoot: {
    source: 'export const title = "Article";\n\n# {title}',
    options: { scope: { title: "Page title" } },
  },
  yamlInPartial: {
    source: `import Note from "./partials/Note.mdx";\n\n<Note />`,
    options: {
      parseFrontmatter: true,
      sources: { [`${BASE}partials/Note.mdx`]: "---\ntitle: Release: 2.0\n---\n\nNote." },
      mdxOptions: { baseUrl: `${BASE}article.mdx` },
    },
  },
  yamlInRoot: {
    source: "---\ntitle: Release: 2.0\n---\n\nHello.",
    options: { parseFrontmatter: true },
  },
  missingComponent: {
    source: "## Pricing\n\n<PricingTable plan=\"pro\" />",
    options: {},
  },
} satisfies Record<string, { source: string; options: EvaluateOptions }>;
