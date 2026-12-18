import {
  evaluate,
  getNodeDocumentId,
  operateInComposedAst,
  operateOnlyInComposedAst,
} from "next-mdx-remote-client/rsc";
import rehypeFlexibleSlug from "rehype-flexible-slug";
import { components } from "@/components/mdx";
import { getPrefix } from "@/lib/document-prefix";
import { Check, CheckGroup, Outcome } from "../_components/check";

const BASE = "https://example.com/content/cast/";

type MdastNode = { type: string; value?: string; children?: MdastNode[] };
type HastNode = {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};
type File = { data: Record<string, unknown> };

function walk<T extends { children?: T[] }>(node: T, visit: (node: T) => void) {
  visit(node);
  node.children?.forEach((child) => walk(child, visit));
}

function textOf(node: MdastNode): string {
  return node.value ?? (node.children ?? []).map(textOf).join("");
}

// Lists every heading of the composed mdast with its source document.
function remarkCollectComposedHeadings() {
  return (tree: MdastNode, file: File) => {
    const headings: string[] = [];
    walk(tree, (node) => {
      if (node.type !== "heading") return;
      const id = getNodeDocumentId(node);
      headings.push(`${id ? id.split("/").pop() : "root"}:${textOf(node)}`);
    });
    file.data.composedHeadings = headings;
  };
}

// Marks headings with ✔ and counts them. The mark is visible only when the
// plugin also runs on the ordinary (rendered) document ASTs.
function remarkMarkHeadings() {
  return (tree: MdastNode, file: File) => {
    let total = 0;
    walk(tree, (node) => {
      if (node.type !== "heading") return;
      total += 1;
      node.children?.push({ type: "text", value: " ✔" });
    });
    file.data.headingTotal = total;
  };
}

// Reads the heading IDs that ordinary rehype plugins assigned, from the composed HAST.
function rehypeCollectHeadingIds() {
  return (tree: HastNode, file: File) => {
    const ids: string[] = [];
    walk(tree, (node) => {
      if (node.type === "element" && /^h[1-6]$/.test(node.tagName ?? "")) {
        ids.push(String(node.properties?.id));
      }
    });
    file.data.headingIds = ids;
  };
}

const markedSources = { [`${BASE}Child.mdx`]: "## Child" };
const markedSource = `import Child from "./Child.mdx";

# Root

<Child />

Composed heading total: {headingTotal}`;

export async function CastChecks() {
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
        [`${BASE}Child.mdx`]: `import Leaf from "./Leaf.mdx";

## Child heading

<Leaf />`,
        [`${BASE}Leaf.mdx`]: "### Leaf heading",
      },
      vfileDataIntoScope: "composedHeadings",
      mdxOptions: {
        baseUrl: `${BASE}root.mdx`,
        remarkPlugins: [operateOnlyInComposedAst(remarkCollectComposedHeadings)],
      },
    },
  });

  const both = await evaluate({
    source: markedSource,
    options: {
      enableSourceComposition: true,
      enableComposedAst: true,
      sources: markedSources,
      vfileDataIntoScope: "headingTotal",
      mdxOptions: {
        baseUrl: `${BASE}root.mdx`,
        remarkPlugins: [operateInComposedAst(remarkMarkHeadings)],
      },
    },
  });

  const only = await evaluate({
    source: markedSource,
    options: {
      enableSourceComposition: true,
      enableComposedAst: true,
      sources: markedSources,
      vfileDataIntoScope: "headingTotal",
      mdxOptions: {
        baseUrl: `${BASE}root.mdx`,
        remarkPlugins: [operateOnlyInComposedAst(remarkMarkHeadings)],
      },
    },
  });

  const hast = await evaluate({
    source: `import Child from "./Child.mdx";

## Root

<Child />

Composed HAST ids: {headingIds.join(", ")}`,
    options: {
      enableSourceComposition: true,
      enableComposedAst: true,
      sources: markedSources,
      vfileDataIntoScope: "headingIds",
      mdxOptions: {
        baseUrl: `${BASE}root.mdx`,
        rehypePlugins: [
          [rehypeFlexibleSlug, { prefix: getPrefix }],
          operateOnlyInComposedAst(rehypeCollectHeadingIds),
        ],
      },
    },
  });

  const guard = await evaluate({
    source: "Unreachable",
    options: { enableComposedAst: true },
  });

  return (
    <CheckGroup
      id="cast"
      title="CAST · Composed AST"
      description={
        <>
          <code>enableComposedAst: true</code> (requires SCF or SICF). Wrapped plugins
          run on a static tree where raw sources are expanded in place.
        </>
      }
    >
      <Check
        id="composed"
        title="operateOnlyInComposedAst sees every document"
        tests="A remark plugin on the composed mdast lists headings from root, Child.mdx and nested Leaf.mdx with their document IDs (getNodeDocumentId); the result reaches root scope."
        setup={<code>{'operateOnlyInComposedAst(collect) · vfileDataIntoScope: "composedHeadings"'}</code>}
        expected={[
          "Leaf heading",
          "Composed headings: root:Root heading | Child.mdx:Child heading | Leaf.mdx:Leaf heading",
        ]}
      >
        <Outcome result={composed} />
      </Check>
      <Check
        id="cast-both"
        title="operateInComposedAst runs in both phases"
        tests="The ordinary phase marks the rendered headings with ✔; the composed phase counts 2 headings across documents (the root alone has 1)."
        setup={<code>{"operateInComposedAst(markHeadings)"}</code>}
        expected={["Root ✔", "Child ✔", "Composed heading total: 2"]}
      >
        <Outcome result={both} />
      </Check>
      <Check
        id="cast-only"
        title="operateOnlyInComposedAst does not touch the rendered output"
        tests="The same plugin wrapped with operateOnlyInComposedAst still counts 2, but no rendered heading gets ✔ (composed mutations are not projected)."
        setup={<code>{"operateOnlyInComposedAst(markHeadings)"}</code>}
        expected={["Root", "Child", "Composed heading total: 2"]}
      >
        <Outcome result={only} />
      </Check>
      <Check
        id="composed-hast"
        title="Composed HAST keeps ordinary rehype IDs"
        tests="A rehype plugin on the composed HAST reads the IDs that rehype-flexible-slug assigned per document (Child.mdx → child- prefix)."
        setup={<code>{"[rehypeFlexibleSlug, { prefix }], operateOnlyInComposedAst(collectIds)"}</code>}
        expected={["Composed HAST ids: root, child-child"]}
      >
        <Outcome result={hast} />
      </Check>
      <Check
        id="guard-cast"
        title="enableComposedAst without SCF or SICF is a configuration error"
        tests="CAST needs raw sources to compose, so it cannot be enabled on its own."
        setup={<code>{"{ enableComposedAst: true }"}</code>}
        expected={[
          '[composed ast in mdx] The "enableComposedAst" option requires "enableSourceComposition" to be enabled or "enableSourceInstanceComposition" to be enabled.',
        ]}
      >
        <Outcome result={guard} />
      </Check>
    </CheckGroup>
  );
}
