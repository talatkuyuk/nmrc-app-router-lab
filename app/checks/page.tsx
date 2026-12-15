import type { ReactNode } from "react";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { evaluate, MDXRemote } from "next-mdx-remote-client/rsc";
import remarkGfm from "remark-gfm";
import rehypeSlug from "rehype-slug";
import * as PluginProbe from "@/content/precompiled/partials/PluginProbe.mdx";
import { components } from "@/components/mdx";

export const dynamic = "force-dynamic";

function OverrideBadge({ children }: { children: ReactNode }) {
  return <span data-testid="override-badge">{children}</span>;
}

// Intentionally derive different metadata from each document's own AST.
function remarkDocumentMetadata() {
  return (tree: { children: { type: string }[] }, file: { data: object }) => {
    Object.assign(file.data, {
      headingCount: tree.children.filter((node) => node.type === "heading")
        .length,
      notSelected: "must not enter scope",
    });
  };
}

export default async function Page() {
  const standard = await evaluate({
    source: "<Badge>Standard RSC</Badge>\n\n## Bound heading",
    components,
    options: { mdxOptions: { rehypePlugins: [rehypeSlug] } },
  });
  if (standard.error) throw standard.error;
  const Content = standard.mod.default!;

  const evaluated = await evaluate({
    source: `export const version = "1.0";
export function calculate(n) { return n * 2; }

<Badge>Evaluated export</Badge>`,
    components,
    options: {
      modules: {},
      mdxOptions: {
        baseUrl: "https://example.com/content/partials/Exports.mdx",
      },
    },
  });
  if (evaluated.error) throw evaluated.error;

  const metadata = await evaluate({
    source: `import Child from "../partials/Metadata.mdx";

# Root metadata

## Second heading

<Child />`,
    components,
    options: {
      modules: {
        "https://example.com/content/partials/Metadata.mdx": `---
title: Child frontmatter
---

import Leaf from "./Leaf.mdx";

## Child metadata

Inherited heading count: {headingCount}

Child title: {frontmatter.title}

<Leaf />`,
        "https://example.com/content/partials/Leaf.mdx": `Nested heading count: {headingCount}

Unselected metadata: {typeof notSelected}`,
      },
      parseFrontmatter: true,
      vfileDataIntoScope: "headingCount",
      mdxOptions: {
        baseUrl: "https://example.com/content/articles/metadata.mdx",
        remarkPlugins: [remarkDocumentMetadata],
        rehypePlugins: [rehypeSlug],
      },
    },
  });
  if (metadata.error) throw metadata.error;

  const probeSource = await readFile(
    join(process.cwd(), "content/precompiled/partials/PluginProbe.mdx"),
    "utf8",
  );
  const probe = await evaluate({
    source: probeSource,
    components,
    options: {
      modules: {},
      mdxOptions: { remarkPlugins: [remarkGfm], rehypePlugins: [rehypeSlug] },
    },
  });
  if (probe.error) throw probe.error;

  return (
    <>
      <h1>Additional integration checks</h1>
      <section className="panel" data-testid="standard">
        <Content />
      </section>
      <section className="panel" data-testid="override">
        <Content components={{ Badge: OverrideBadge }} />
      </section>
      <section className="panel" data-testid="exports">
        <MDXRemote
          source={`import Exported, { version, calculate } from "../partials/Exports.mdx";

<Exported />

Version: {version}

Result: {calculate(5)}`}
          options={{
            modules: {
              "https://example.com/content/partials/Exports.mdx": evaluated.mod,
            },
            nativeModuleImportFallback: false,
            mdxOptions: {
              baseUrl: "https://example.com/content/articles/exports.mdx",
            },
          }}
        />
      </section>
      <section className="panel" data-testid="metadata">
        {metadata.content}
      </section>
      <section className="panel" data-testid="alias">
        <MDXRemote
          source={`import { format as formatDate } from "example-format";

Scope: {format}

Import: {formatDate(42)}`}
          options={{
            modules: {
              "example-format": { format: (n: number) => `value ${n}` },
            },
            nativeModuleImportFallback: false,
            scope: { format: "scope format" },
          }}
        />
      </section>
      <section className="panel" data-testid="mixed">
        <MDXRemote
          source={`import Precompiled from "./Precompiled.mdx";
import Raw from "./Raw.mdx";
import Evaluated from "./Evaluated.mdx";

<Precompiled />

<Raw />

<Evaluated />`}
          components={components}
          options={{
            modules: {
              "https://example.com/content/Precompiled.mdx": PluginProbe,
              "https://example.com/content/Raw.mdx": probeSource,
              "https://example.com/content/Evaluated.mdx": probe.mod,
            },
            nativeModuleImportFallback: false,
            mdxOptions: {
              baseUrl: "https://example.com/content/mixed.mdx",
              remarkPlugins: [remarkGfm],
              rehypePlugins: [rehypeSlug],
            },
          }}
        />
      </section>
    </>
  );
}
