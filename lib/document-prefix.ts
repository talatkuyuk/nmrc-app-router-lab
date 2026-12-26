import { getSourceId, getSourceInstanceId } from "next-mdx-remote-client/rsc";

/**
 * SCF heading ID prefix: the node's source document.
 *
 * With `sources`, nodes from raw sources carry their registry key (for
 * example `.../partials/Note.mdx` -> `note-`). Every use of one source shares
 * it. Root nodes, and every node without `sources`, have no source ID and get
 * no prefix.
 */
export function getPrefix(node: object): string {
  const id = getSourceId(node as Parameters<typeof getSourceId>[0]);
  const name = id
    ?.split("/")
    .pop()
    ?.replace(/\.mdx$/, "");
  return name ? `${name}-` : "";
}

/**
 * SICF heading ID prefix: the node's source instance.
 *
 * With `sourcesCompilation: "compile-per-occurrence"`, each static use of a
 * raw source has its own instance, so the two `Note.mdx` uses get `note-` and
 * `note-1-`. Instances exist in ordinary plugins as well as in the composed
 * AST. Root nodes have no instance and get no prefix.
 */
export function getZonePrefix(node: object): string {
  const instanceId = getSourceInstanceId(node as Parameters<typeof getSourceInstanceId>[0]);
  return instanceId ? `${instanceId}-` : "";
}
