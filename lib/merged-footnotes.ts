import { createElement, Fragment } from "react";
import { jsx, jsxs } from "react/jsx-runtime";
import { toJsxRuntime } from "hast-util-to-jsx-runtime";
import type { MDXComponents } from "mdx/types";
import { getSourceZone } from "next-mdx-remote-client/rsc";

type Node = {
  type: string;
  tagName?: string;
  name?: string;
  attributes?: object[];
  properties?: Record<string, unknown>;
  children?: Node[];
};

const LABEL_ID = "footnote-label";

const isReference = (node: Node) =>
  node.tagName === "a" && "dataFootnoteRef" in (node.properties ?? {});
const isBackReference = (node: Node) =>
  node.tagName === "a" && "dataFootnoteBackref" in (node.properties ?? {});
const isSection = (node: Node) =>
  node.tagName === "section" && "dataFootnotes" in (node.properties ?? {});
const targetOf = (reference: Node) => String(reference.properties?.href).slice(1);

/**
 * Gathers the GFM footnotes of all composed documents in the root document's
 * own "Footnotes" section, numbered in reading order. Needs SICF + CAST and
 * the unique IDs of `rehypeZoneFootnotes`.
 *
 * Call it once per `evaluate()`: the result holds the footnotes of one page.
 *
 * - `rehypeCollectFootnotes`: ordinary plugin, after `rehypeZoneFootnotes`.
 *   Removes the sections of the sources and keeps their definitions.
 * - `rehypeNumberFootnotes`: inside `operateOnlyInComposedAst`. Only the
 *   composed tree has the reading order across documents.
 * - `withFootnotes(components)`: adds the components that render the numbers
 *   and the list. They render after both plugins have run.
 *
 * Definitions are rendered outside their own document, so they must be static:
 * MDX expressions, JSX and footnote references in them are errors.
 */
export function createMergedFootnotes() {
  const definitions = new Map<string, Node>();
  const numbers = new Map<string, number>();
  let rootHasSection = false;

  function rehypeCollectFootnotes() {
    return (tree: object, file: object): undefined => {
      const isSource = Boolean(getSourceZone(file as Parameters<typeof getSourceZone>[0]));
      collect(tree as Node, isSource);
    };
  }

  function collect(parent: Node, isSource: boolean) {
    if (!parent.children) return;
    parent.children = parent.children.filter((node) => {
      if (!isSection(node)) {
        if (isReference(node)) {
          node.properties!.ariaDescribedBy = [LABEL_ID];
          node.children = [
            element("mdxJsxTextElement", "FootnoteNumber", targetOf(node)),
          ];
        } else {
          collect(node, isSource);
        }
        return true;
      }

      const list = node.children?.find((child) => child.tagName === "ol");
      for (const item of list?.children ?? []) {
        if (item.tagName !== "li") continue;
        const id = String(item.properties?.id);
        assertStatic(item, id);
        definitions.set(id, item);
      }
      if (isSource) return false;
      rootHasSection = true;
      if (list) list.children = [element("mdxJsxFlowElement", "FootnoteItems")];
      return true;
    });
  }

  function rehypeNumberFootnotes() {
    // A structural tree type: operateOnlyInComposedAst needs a node, not `object`.
    return (tree: Node): undefined => {
      visit(tree, (node) => {
        if (!isReference(node)) return;
        const id = targetOf(node);
        if (!numbers.has(id)) numbers.set(id, numbers.size + 1);
      });
      if (numbers.size > 0 && !rootHasSection) {
        throw new Error(
          "[merged-footnotes] The sources have footnotes, but the root document has none, so there is no section to gather them in.",
        );
      }
    };
  }

  function withFootnotes(components: MDXComponents): MDXComponents {
    return {
      ...components,
      FootnoteNumber: ({ id }: { id: string }) => numbers.get(id),
      FootnoteItems: () =>
        [...numbers].map(([id, number]) => {
          const item = structuredClone(definitions.get(id)!);
          visit(item, (node) => {
            if (!isBackReference(node)) return;
            node.properties!.ariaLabel = String(node.properties!.ariaLabel).replace(
              /\d+/,
              String(number),
            );
          });
          return createElement(
            Fragment,
            { key: id },
            toJsxRuntime(item as Parameters<typeof toJsxRuntime>[0], {
              Fragment,
              jsx,
              jsxs,
              components: components as object,
            }),
          );
        }),
    };
  }

  return { rehypeCollectFootnotes, rehypeNumberFootnotes, withFootnotes };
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

function assertStatic(item: Node, id: string) {
  visit(item, (node) => {
    if (node.type.startsWith("mdx") || isReference(node)) {
      throw new Error(
        `[merged-footnotes] Footnote "${id}" contains ${
          isReference(node) ? "a footnote reference" : "an MDX expression or JSX"
        }. Merged footnotes must be static Markdown.`,
      );
    }
  });
}
