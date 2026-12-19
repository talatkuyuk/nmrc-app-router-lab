import { Fragment } from "react";
import { jsx, jsxs } from "react/jsx-runtime";
import { toJsxRuntime } from "hast-util-to-jsx-runtime";
import type { MDXComponents } from "mdx/types";
import { getSourceZone } from "next-mdx-remote-client/rsc";
import { getZonePrefix } from "./document-prefix";

type Node = {
  type: string;
  tagName?: string;
  name?: string;
  value?: string;
  identifier?: string;
  label?: string;
  data?: object;
  attributes?: object[];
  properties?: Record<string, unknown>;
  children?: Node[];
  position?: { start: { offset?: number }; end: { offset?: number } };
};

/**
 * The composed tree as operateOnlyInComposedAst sees it. `Node` declares mdast
 * `position` and `data` loosely, which unist's `Node` does not accept.
 */
type Tree = { type: string; children?: Node[] };

const LABEL_ID = "footnote-label";
const PLACEHOLDER = "FootnoteSection";
/** Marks references that only make remark-rehype keep an uncalled definition. */
const KEEP = "dataFootnoteKeep";

const isReference = (node: Node) =>
  node.tagName === "a" && "dataFootnoteRef" in (node.properties ?? {});
const isBackReference = (node: Node) =>
  node.tagName === "a" && "dataFootnoteBackref" in (node.properties ?? {});
const isSection = (node: Node) =>
  node.tagName === "section" && "dataFootnotes" in (node.properties ?? {});
const targetOf = (reference: Node) => String(reference.properties?.href).slice(1);
const isSource = (file: object) =>
  Boolean(getSourceZone(file as Parameters<typeof getSourceZone>[0]));

/**
 * Gathers the GFM footnotes of all composed documents in one "Footnotes"
 * section at the end of the root document, numbered in reading order. Needs
 * SICF + CAST and the unique IDs of `rehypeZoneFootnotes`.
 *
 * A source uses its own definition of `[^name]`. If it has none, it shares the
 * definition of the root document. If the root has none either, `[^name]` stays
 * text, as in GFM.
 *
 * Call it once per `evaluate()`: the result holds the footnotes of one page.
 *
 * - `remarkSharedFootnotes`: ordinary plugin, after `remark-gfm`.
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
  /** Names defined by the root document, which is compiled before its sources. */
  const shared = new Set<string>();
  const definitions = new Map<string, Node>();
  /** Definition ID -> IDs of its references, both in reading order. */
  const references = new Map<string, string[]>();
  /** The first section that remark-rehype generated: the model for the merged one. */
  let model: Node | undefined;

  function remarkSharedFootnotes() {
    return (tree: object, file: object): undefined => {
      const root = tree as Node;
      if (isSource(file)) shareReferences(root, String(file));
      else keepDefinitions(root);
    };
  }

  /** remark-rehype drops definitions without a reference, but a source may need them. */
  function keepDefinitions(root: Node) {
    const called = new Set<string>();
    visit(root, (node) => {
      if (node.type === "footnoteDefinition") shared.add(node.identifier!);
      if (node.type === "footnoteReference") called.add(node.identifier!);
    });
    const children = [...shared]
      .filter((identifier) => !called.has(identifier))
      .map((identifier) => ({ type: "footnoteReference", identifier, label: identifier }));
    if (children.length > 0) {
      root.children?.push({
        type: "paragraph",
        data: { hProperties: { [KEEP]: true } },
        children,
      });
    }
  }

  /** remark-gfm leaves `[^name]` as text when the document does not define it. */
  function shareReferences(parent: Node, source: string) {
    if (!parent.children) return;
    parent.children = parent.children.flatMap((node) => {
      if (node.type !== "text") {
        shareReferences(node, source);
        return [node];
      }
      const value = node.value ?? "";
      const matches = [...value.matchAll(/\[\^([^\]\s]+)\]/g)];
      // The text has lost its escapes: `\[^name]` in the source stays text.
      const raw = source.slice(node.position?.start.offset, node.position?.end.offset);
      const written = [...raw.matchAll(/(\\?)\[(\\?)\^[^\]\s]+?(\\?)\]/g)];
      if (matches.length !== written.length) return [node];

      const nodes: Node[] = [];
      let end = 0;
      for (const [index, match] of matches.entries()) {
        const label = match[1];
        const identifier = label.toLowerCase();
        if (written[index].slice(1).some(Boolean) || !shared.has(identifier)) continue;
        if (match.index > end) nodes.push({ type: "text", value: value.slice(end, match.index) });
        nodes.push({ type: "footnoteReference", identifier, label });
        end = match.index + match[0].length;
      }
      if (end === 0) return [node];
      if (end < value.length) nodes.push({ type: "text", value: value.slice(end) });
      return nodes;
    });
  }

  function rehypeCollectFootnotes() {
    return (tree: object, file: object): undefined => {
      const root = tree as Node;
      const prefix = getZonePrefix(file);
      removeSections(root);
      visit(root, (node) => {
        if (!isReference(node)) return;
        // No definition in this document: a shared one, with the root's ID.
        if (!definitions.has(targetOf(node))) {
          node.properties!.href = `#${targetOf(node).slice(prefix.length)}`;
        }
        node.properties!.ariaDescribedBy = [LABEL_ID];
        node.children = [element("mdxJsxTextElement", "FootnoteNumber", targetOf(node))];
      });
      // The sources are not compiled yet, so the placeholder decides what to render.
      if (!isSource(file)) root.children?.push(element("mdxJsxFlowElement", PLACEHOLDER));
    };
  }

  function removeSections(parent: Node) {
    parent.children = parent.children?.filter((node) => {
      if (node.properties && KEEP in node.properties) return false;
      if (!isSection(node)) {
        if (node.children) removeSections(node);
        return true;
      }
      model ??= node;
      const list = node.children?.find((child) => child.tagName === "ol");
      for (const item of list?.children ?? []) {
        if (item.tagName !== "li") continue;
        const id = String(item.properties?.id);
        assertStatic(item, id);
        definitions.set(id, item);
      }
      return false;
    });
  }

  function rehypeNumberFootnotes() {
    // A structural tree type: operateOnlyInComposedAst needs a node, not `object`.
    return (tree: Tree): undefined => {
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
      // Its ID has a zone prefix if the model is from a source.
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
    remarkSharedFootnotes,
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
