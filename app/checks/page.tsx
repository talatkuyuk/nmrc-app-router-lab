import type { ReactNode } from "react";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  evaluate,
  getNodeDocumentId,
  MDXRemote,
  operateOnlyInComposedAst,
} from "next-mdx-remote-client/rsc";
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

type MdastNode = { type: string; value?: string; children?: MdastNode[] };

function textOf(node: MdastNode): string {
  return node.value ?? (node.children ?? []).map(textOf).join("");
}

// Runs only on the composed mdast: lists every heading with its source document.
function remarkCollectComposedHeadings() {
  return (tree: MdastNode, file: { data: Record<string, unknown> }) => {
    const headings: string[] = [];
    const walk = (node: MdastNode) => {
      if (node.type === "heading") {
        const id = getNodeDocumentId(node);
        headings.push(`${id ? id.split("/").pop() : "root"}:${textOf(node)}`);
      }
      node.children?.forEach(walk);
    };
    walk(tree);
    file.data.composedHeadings = headings;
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
      enableModuleResolution: true,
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
      enableSourceComposition: true,
      sources: {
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

  // Feature flags are opt-in: a registry without its flag is a configuration error.
  const guard = await evaluate({
    source: "Unreachable",
    options: { modules: {} },
  });

  const composed = await evaluate({
    source: `import Child from "./Child.mdx";

# Root heading

<Child />

Composed headings: {composedHeadings.join(" | ")}`,
    components,
    options: {
      enableSourceComposition: true,
      enableComposedAst: true,
      sources: {
        "https://example.com/content/cast/Child.mdx": `import Leaf from "./Leaf.mdx";

## Child heading

<Leaf />`,
        "https://example.com/content/cast/Leaf.mdx": "### Leaf heading",
      },
      vfileDataIntoScope: "composedHeadings",
      mdxOptions: {
        baseUrl: "https://example.com/content/cast/root.mdx",
        remarkPlugins: [operateOnlyInComposedAst(remarkCollectComposedHeadings)],
      },
    },
  });
  if (composed.error) throw composed.error;

  const probeSource = await readFile(
    join(process.cwd(), "content/precompiled/partials/PluginProbe.mdx"),
    "utf8",
  );
  const probe = await evaluate({
    source: probeSource,
    components,
    options: {
      enableModuleResolution: true,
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
            enableModuleResolution: true,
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
            enableModuleResolution: true,
            modules: {
              "example-format": { format: (n: number) => `value ${n}` },
            },
            nativeModuleImportFallback: false,
            scope: { format: "scope format" },
          }}
        />
      </section>
      <section className="panel" data-testid="guard">
        <p>Guard: {guard.error?.message ?? "no error"}</p>
      </section>
      <section className="panel" data-testid="composed">
        {composed.content}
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
            enableModuleResolution: true,
            enableSourceComposition: true,
            modules: {
              "https://example.com/content/Precompiled.mdx": PluginProbe,
              "https://example.com/content/Evaluated.mdx": probe.mod,
            },
            sources: {
              "https://example.com/content/Raw.mdx": probeSource,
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
