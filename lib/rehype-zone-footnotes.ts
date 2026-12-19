import { getZonePrefix } from "./document-prefix";

type Node = {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: Node[];
};

/** Hardcoded by mdast-util-to-hast; `clobberPrefix` does not reach it. */
const LABEL_ID = "footnote-label";

/**
 * Makes GFM footnote IDs and links unique per source occurrence (SICF).
 *
 * Every compiled document names its footnotes on its own, so composed documents
 * repeat `user-content-fn-*`, `user-content-fnref-*` and `footnote-label`. This
 * plugin puts the zone prefix (`note-1-`) in front of them, and in front of the
 * links and `aria-describedby` that point to them. The root document has no
 * zone and keeps its default IDs.
 *
 * Use it as an ordinary rehype plugin, so that it runs once per document, and
 * not inside `operateOnlyInComposedAst`.
 */
export function rehypeZoneFootnotes() {
  return (tree: object, file: object): undefined => {
    const prefix = getZonePrefix(file);
    if (prefix) prefixFootnotes(tree as Node, prefix);
  };
}

function prefixFootnotes(node: Node, prefix: string) {
  const properties = node.properties ?? {};

  if (node.tagName === "a" && "dataFootnoteRef" in properties) {
    prefixId(properties, prefix);
    prefixHref(properties, prefix);
    const describedBy = properties.ariaDescribedBy;
    if (Array.isArray(describedBy)) {
      properties.ariaDescribedBy = describedBy.map((id) =>
        id === LABEL_ID ? prefix + id : id,
      );
    }
  } else if (node.tagName === "a" && "dataFootnoteBackref" in properties) {
    prefixHref(properties, prefix);
  } else if (node.tagName === "section" && "dataFootnotes" in properties) {
    // Only the generated label and list items, not IDs inside the definitions.
    for (const child of node.children ?? []) {
      if (child.properties?.id === LABEL_ID) prefixId(child.properties, prefix);
      if (child.tagName !== "ol") continue;
      for (const item of child.children ?? []) {
        if (item.tagName === "li" && item.properties) prefixId(item.properties, prefix);
      }
    }
  }

  for (const child of node.children ?? []) prefixFootnotes(child, prefix);
}

function prefixId(properties: Record<string, unknown>, prefix: string) {
  if (typeof properties.id === "string") properties.id = prefix + properties.id;
}

function prefixHref(properties: Record<string, unknown>, prefix: string) {
  const { href } = properties;
  if (typeof href === "string" && href.startsWith("#")) {
    properties.href = `#${prefix}${href.slice(1)}`;
  }
}
