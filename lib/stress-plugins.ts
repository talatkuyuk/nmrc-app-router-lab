import { getSourceId, getSourceInstanceId } from "next-mdx-remote-client/rsc";

type Node = {
  type: string;
  tagName?: string;
  name?: string;
  properties?: Record<string, unknown>;
  children?: Node[];
};

function visit(node: Node, visitor: (node: Node, parent?: Node) => void, parent?: Node) {
  visitor(node, parent);
  for (const child of node.children ?? []) visit(child, visitor, node);
}

/** The document a node belongs to: its instance (SICF), its source file (SCF) or "root". */
export function documentOf(node: object): string {
  const instance = getSourceInstanceId(node as Parameters<typeof getSourceInstanceId>[0]);
  if (instance) return instance;
  const id = getSourceId(node as Parameters<typeof getSourceId>[0]);
  return id ? (id.split("/").pop() ?? id) : "root";
}

/**
 * Ordinary rehype plugin (once per compiled document) that records the final
 * heading IDs as `<document>:<id>`, after the slug plugin.
 */
export function rehypeRecordHeadings(log: string[]) {
  return () => (tree: object) => {
    visit(tree as Node, (node) => {
      if (node.type === "element" && /^h[1-6]$/.test(node.tagName ?? "")) {
        log.push(`${documentOf(node)}:${String(node.properties?.id ?? "")}`);
      }
    });
  };
}

/**
 * Ordinary rehype plugin that records JSX elements used inside a paragraph,
 * as `<document>:<Name>`: such a use renders the partial inside a `<p>`.
 */
export function rehypeRecordInlineJsx(log: string[]) {
  return () => (tree: object) => {
    visit(tree as Node, (node, parent) => {
      if (node.type === "mdxJsxTextElement" && parent?.tagName === "p" && node.name) {
        log.push(`${documentOf(node)}:${node.name}`);
      }
    });
  };
}

/** Ordinary rehype plugin that records the top-level element names of each document. */
export function rehypeRecordTopLevel(log: string[]) {
  return () => (tree: object) => {
    const root = tree as Node;
    const names = (root.children ?? [])
      .filter((node) => node.type === "element")
      .map((node) => node.tagName);
    log.push(`${documentOf(root)}:${names.join(",")}`);
  };
}
