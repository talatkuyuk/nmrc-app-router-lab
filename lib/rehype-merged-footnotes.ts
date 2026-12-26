import { Fragment } from "react";
import { jsx, jsxs } from "react/jsx-runtime";
import { toJsxRuntime } from "hast-util-to-jsx-runtime";
import type { MDXComponents } from "mdx/types";
import { getSourceInstance } from "next-mdx-remote-client/rsc";

type Node = {
  type: string;
  tagName?: string;
  name?: string;
  value?: string;
  attributes?: object[];
  properties?: Record<string, unknown>;
  children?: Node[];
};

const LABEL_ID = "footnote-label";
const PLACEHOLDER = "FootnoteSection";

const isReference = (node: Node) =>
  node.tagName === "a" && "dataFootnoteRef" in (node.properties ?? {});
const isBackReference = (node: Node) =>
  node.tagName === "a" && "dataFootnoteBackref" in (node.properties ?? {});
const isSection = (node: Node) =>
  node.tagName === "section" && "dataFootnotes" in (node.properties ?? {});
const targetOf = (reference: Node) => String(reference.properties?.href).slice(1);
const isSource = (file: object) =>
  Boolean(getSourceInstance(file as Parameters<typeof getSourceInstance>[0]));

/**
 * Gathers the GFM footnotes of all composed documents in one "Footnotes"
 * section at the end of the root document, numbered in reading order. Needs
 * SICF (`sourcesCompilation: "compile-per-occurrence"`) and the unique IDs of
 * `rehypeZoneFootnotes`.
 *
 * Every document is plain GFM with its own definitions. Definitions that look
 * the same to the reader are one footnote, whatever their names and documents:
 * see `contentOf`. The entry keeps the ID of the first one compiled, which is
 * the root's if it has one.
 *
 * Call it once per `evaluate()`: the result holds the footnotes of one page.
 *
 * - `rehypeCollectFootnotes`: ordinary plugin, after `rehypeZoneFootnotes`.
 *   Removes the sections of the documents and keeps their definitions.
 * - `rehypeNumberFootnotes`: inside `operateOnlyInComposedAst`. Only the
 *   composed tree has the reading order across documents. Put it before the
 *   TOC plugin, which then also sees the merged section.
 * - `withFootnotes(components)`: adds the components that render the numbers
 *   and the section. They render after the plugins have run.
 *
 * Definitions are rendered outside their own document, so they must be static:
 * MDX expressions, JSX and footnote references in them are errors.
 */
export function createMergedFootnotes() {
  const definitions = new Map<string, Node>();
  /** Content of a definition -> ID of the entry that represents it. */
  const entries = new Map<string, string>();
  /** Definition ID -> IDs of its references, both in reading order. */
  const references = new Map<string, string[]>();
  /** The first section that remark-rehype generated: the model for the merged one. */
  let model: Node | undefined;

  function rehypeCollectFootnotes() {
    return (tree: object, file: object): undefined => {
      const root = tree as Node;
      /** Definition ID in this document -> ID of its entry. */
      const entryOf = new Map<string, string>();
      removeSections(root, entryOf);
      visit(root, (node) => {
        if (!isReference(node)) return;
        const id = entryOf.get(targetOf(node))!;
        node.properties!.href = `#${id}`;
        node.properties!.ariaDescribedBy = [LABEL_ID];
        node.children = [element("mdxJsxTextElement", "FootnoteNumber", id)];
      });
      // The sources are not compiled yet, so the placeholder decides what to render.
      if (!isSource(file)) root.children?.push(element("mdxJsxFlowElement", PLACEHOLDER));
    };
  }

  function removeSections(parent: Node, entryOf: Map<string, string>) {
    parent.children = parent.children?.filter((node) => {
      if (!isSection(node)) {
        if (node.children) removeSections(node, entryOf);
        return true;
      }
      model ??= node;
      const list = node.children?.find((child) => child.tagName === "ol");
      for (const item of list?.children ?? []) {
        if (item.tagName !== "li") continue;
        const id = String(item.properties?.id);
        assertStatic(item, id);
        const content = contentOf(item);
        if (!entries.has(content)) {
          entries.set(content, id);
          definitions.set(id, item);
        }
        entryOf.set(id, entries.get(content)!);
      }
      return false;
    });
  }

  function rehypeNumberFootnotes() {
    // A structural tree type: operateOnlyInComposedAst needs a node, not `object`.
    return (tree: Node): undefined => {
      visit(tree, (node) => {
        if (!isReference(node)) return;
        const id = targetOf(node);
        references.set(id, [...(references.get(id) ?? []), String(node.properties!.id)]);
      });
      // The composed tree is only analysed: show plugins what the placeholder renders.
      tree.children = tree.children?.flatMap((node) =>
        node.name === PLACEHOLDER ? (createSection() ?? []) : [node],
      );
    };
  }

  /** The merged section, or nothing when no document has a footnote. */
  function createSection(): Node | undefined {
    if (!model || references.size === 0) return undefined;
    const section = structuredClone(model);
    for (const child of section.children ?? []) {
      if (child.tagName === "ol") child.children = [...references].map(createItem);
      // Its ID has an instance prefix if the model is from a source.
      else if (child.properties?.id) child.properties.id = LABEL_ID;
    }
    return section;
  }

  /** A definition with one backlink per reference, from any document. */
  function createItem([id, from]: [string, string[]], index: number): Node {
    const item = structuredClone(definitions.get(id)!);
    visit(item, (parent) => {
      const first = parent.children?.findIndex(isBackReference) ?? -1;
      if (first === -1) return;
      const [template] = parent.children!.splice(first);
      // The same markup as the defaults of mdast-util-to-hast.
      from.forEach((reference, count) => {
        const link = structuredClone(template);
        const suffix = count > 0 ? `-${count + 1}` : "";
        link.properties!.href = `#${reference}`;
        link.properties!.ariaLabel = String(link.properties!.ariaLabel).replace(
          /\d+/,
          `${index + 1}${suffix}`,
        );
        if (count > 0) {
          parent.children!.push({ type: "text", value: " " });
          link.children!.push({
            type: "element",
            tagName: "sup",
            properties: {},
            children: [{ type: "text", value: String(count + 1) }],
          });
        }
        parent.children!.push(link);
      });
    });
    return item;
  }

  function withFootnotes(components: MDXComponents): MDXComponents {
    return {
      ...components,
      FootnoteNumber: ({ id }: { id: string }) => [...references.keys()].indexOf(id) + 1,
      [PLACEHOLDER]: () => {
        const section = createSection();
        return section
          ? toJsxRuntime(section as Parameters<typeof toJsxRuntime>[0], {
              Fragment,
              jsx,
              jsxs,
              components: components as object,
            })
          : null;
      },
    };
  }

  return {
    rehypeCollectFootnotes,
    rehypeNumberFootnotes,
    withFootnotes,
  };
}

function element(type: string, name: string, id?: string): Node {
  return {
    type,
    name,
    attributes: id ? [{ type: "mdxJsxAttribute", name: "id", value: id }] : [],
    children: [],
  };
}

function visit(node: Node, visitor: (node: Node) => void) {
  visitor(node);
  for (const child of node.children ?? []) visit(child, visitor);
}

/**
 * What the reader sees of a definition, as a comparable string. Case, quotes,
 * dashes, markup and link targets count. IDs, backlinks, the Markdown notation
 * (`*a*` or `_a_`), line breaks and the Unicode form of a letter do not.
 */
function contentOf(item: Node): string {
  return (
    serialize(item, false)
      .normalize("NFC")
      // Backlinks are separated from the text by a space.
      .replace(/[\t\n\r ]+(?=(?:<\/[^>]+>[\t\n\r ]*)*$)/g, "")
  );
}

function serialize(node: Node, preformatted: boolean): string {
  if (node.type === "text") {
    const value = preformatted
      ? (node.value ?? "")
      : (node.value ?? "").replace(/[\t\n\r ]+/g, " ");
    return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
  }
  if (isBackReference(node)) return "";
  const properties = Object.entries(node.properties ?? {})
    .filter(([name]) => name !== "id")
    .sort(([a], [b]) => (a < b ? -1 : 1));
  const children = (node.children ?? [])
    .map((child) => serialize(child, preformatted || node.tagName === "pre"))
    .join("");
  return `<${node.tagName} ${JSON.stringify(properties)}>${children}</${node.tagName}>`;
}

function assertStatic(item: Node, id: string) {
  visit(item, (node) => {
    if (node.type.startsWith("mdx") || isReference(node)) {
      throw new Error(
        `[rehype-merged-footnotes] Footnote "${id}" contains ${
          isReference(node) ? "a footnote reference" : "an MDX expression or JSX"
        }. Merged footnotes must be static Markdown.`,
      );
    }
  });
}
