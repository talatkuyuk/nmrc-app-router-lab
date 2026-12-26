import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { evaluate, MDXRemote } from "next-mdx-remote-client/rsc";
import remarkGfm from "remark-gfm";
import rehypeSlug from "rehype-slug";
import * as PluginProbe from "@/content/precompiled/partials/PluginProbe.mdx";
import { components } from "@/components/mdx";
import { Check, CheckGroup, Outcome } from "../_components/check";

const BASE = "https://example.com/content/checks/";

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

export async function ScfChecks() {
  const metadata = await evaluate({
    source: `import Child from "../partials/Metadata.mdx";

# Root metadata

## Second heading

<Child />`,
    components,
    options: {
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

  const bareKey = await evaluate({
    source: `import Shared from "shared-note";

<Shared />`,
    options: {
      sources: {
        "shared-note": `import Leaf from "./Leaf.mdx";

Shared note.

<Leaf />`,
        [`${BASE}Leaf.mdx`]: "Leaf resolved from root base.",
      },
      mdxOptions: { baseUrl: `${BASE}root.mdx` },
    },
  });

  const nativeFallback = await evaluate({
    source: `import { format } from "date-fns";

Native: {format(new Date(2026, 0, 15), "PPP")}`,
    options: { sources: {} },
  });

  const dynamicReuse = await evaluate({
    source: `import Shared from "./Shared.mdx";
export const again = await import("./Shared.mdx");

Same namespace: {String(again.default === Shared)}`,
    options: {
      sources: { [`${BASE}Shared.mdx`]: "Shared." },
      mdxOptions: { baseUrl: `${BASE}root.mdx` },
    },
  });

  const dynamicOnly = await evaluate({
    source: `export const later = await import("./Later.mdx").then(
  () => "loaded",
  (error) => error.message,
);

Dynamic only: {later}`,
    options: {
      sources: { [`${BASE}Later.mdx`]: "Later." },
      mdxOptions: { baseUrl: `${BASE}root.mdx` },
    },
  });

  const cycle = await evaluate({
    source: `import A from "./A.mdx";

<A />`,
    options: {
      sources: {
        [`${BASE}A.mdx`]: `import B from "./B.mdx";\n\n<B />`,
        [`${BASE}B.mdx`]: `import A from "./A.mdx";\n\n<A />`,
      },
      mdxOptions: { baseUrl: `${BASE}root.mdx` },
    },
  });

  const duplicate = await evaluate({
    source: `import Same from "./Same.mdx";

<Same />`,
    options: {
      modules: { [`${BASE}Same.mdx`]: { default: () => "namespace" } },
      sources: { [`${BASE}Same.mdx`]: "raw" },
      mdxOptions: { baseUrl: `${BASE}root.mdx` },
    },
  });

  const guard = await evaluate({
    source: "Unreachable",
    options: { sourcesCompilation: "compile-once" },
  });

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
    <CheckGroup
      id="scf"
      title="SCF · Source Composition Feature"
      description={
        <>
          A <code>sources</code> registry of raw MDX strings that NMRC compiles
          itself; supplying it, even empty, enables SCF.
        </>
      }
    >
      <Check
        id="metadata"
        title="Scope, frontmatter and VFile metadata"
        tests="Nested raw children inherit the root's selected VFile value; each child keeps its own frontmatter; unselected VFile data stays out of scope."
        setup={<code>{'vfileDataIntoScope: "headingCount" · Metadata.mdx → Leaf.mdx'}</code>}
        expected={[
          "Inherited heading count: 2",
          "Nested heading count: 2",
          "Child title: Child frontmatter",
          "Unselected metadata: undefined",
        ]}
      >
        <Outcome result={metadata} />
      </Check>
      <Check
        id="bare-key"
        title="Bare registry key"
        tests='A raw source registered under a bare key ("shared-note") is importable; its own relative imports resolve against the root baseUrl.'
        setup={<code>{'sources: { "shared-note": …, ".../checks/Leaf.mdx": … }'}</code>}
        expected={["Shared note.", "Leaf resolved from root base."]}
      >
        <Outcome result={bareKey} />
      </Check>
      <Check
        id="native-fallback"
        title="SCF alone falls back to native imports"
        tests="SCF does not enable MRF, so an unregistered package import is loaded by Node's native import()."
        setup={<code>{"sources: {} · no modules"}</code>}
        expected={["Native: January 15th, 2026"]}
      >
        <Outcome result={nativeFallback} />
      </Check>
      <Check
        id="dynamic-reuse"
        title="Dynamic import() reuses a statically prepared source"
        tests="import() of a raw source that is also imported statically returns the same prepared namespace."
        setup={<code>{'import Shared from "./Shared.mdx" + await import("./Shared.mdx")'}</code>}
        expected={["Same namespace: true"]}
      >
        <Outcome result={dynamicReuse} />
      </Check>
      <Check
        id="dynamic-only"
        title="A dynamically-only reached source is not prepared"
        tests="A raw source reached only through import() is not compiled, so the promise rejects."
        setup={<code>{'await import("./Later.mdx") · no static import'}</code>}
        expected={[
          `Dynamic only: [source composition in mdx] Module "${BASE}Later.mdx" is not registered`,
        ]}
      >
        <Outcome result={dynamicOnly} />
      </Check>
      <Check
        id="cycle"
        title="Circular dependency is reported"
        tests="A.mdx imports B.mdx, which imports A.mdx; the error names the chain."
        setup={<code>{"sources: { A.mdx → B.mdx → A.mdx }"}</code>}
        expected={[
          `[source composition in mdx] Circular MDX dependency: ${BASE}A.mdx -> ${BASE}B.mdx -> ${BASE}A.mdx`,
        ]}
      >
        <Outcome result={cycle} />
      </Check>
      <Check
        id="duplicate"
        title="One specifier cannot be in both registries"
        tests="The same key in modules and sources is rejected instead of silently picking one."
        setup={<code>{"modules[Same.mdx] + sources[Same.mdx]"}</code>}
        expected={[
          `[source composition in mdx] The specifier "${BASE}Same.mdx" cannot be defined in both "modules" and "sources".`,
        ]}
      >
        <Outcome result={duplicate} />
      </Check>
      <Check
        id="guard-compilation"
        title="sourcesCompilation without sources is a configuration error"
        tests="sourcesCompilation chooses how sources are compiled, so it needs sources, even an empty object."
        setup={<code>{'{ sourcesCompilation: "compile-once" }'}</code>}
        expected={[
          '[source composition in mdx] The "sourcesCompilation" option requires the "sources" option.',
        ]}
      >
        <Outcome result={guard} />
      </Check>
      <Check
        id="mixed"
        title="SCF + MRF: precompiled, raw and evaluated together"
        tests="One document imports a precompiled and an evaluated namespace (modules) and a raw source (sources); GFM and heading IDs work in each (via MDXRemote)."
        setup={<code>{"modules: { Precompiled, Evaluated } · sources: { Raw }"}</code>}
        expected={["Plugin probe", "MDX", "42", "Old value"]}
      >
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
              "https://example.com/content/Evaluated.mdx": probe.mod,
            },
            sources: {
              "https://example.com/content/Raw.mdx": probeSource,
            },
            disableNativeImportFallback: true,
            mdxOptions: {
              baseUrl: "https://example.com/content/mixed.mdx",
              remarkPlugins: [remarkGfm],
              rehypePlugins: [rehypeSlug],
            },
          }}
        />
      </Check>
    </CheckGroup>
  );
}
