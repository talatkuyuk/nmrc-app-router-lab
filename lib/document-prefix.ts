import { getNodeDocumentId } from "next-mdx-remote-client/rsc";

/**
 * Heading ID prefix derived from the node's source document.
 *
 * With effective CAST, nodes from raw `sources` carry their registry key
 * (for example `.../partials/Note.mdx` -> `Note-`). Root nodes, and every
 * node when SCF/CAST is off, have no document identity and get no prefix.
 */
export function getPrefix(node: object): string {
  const id = getNodeDocumentId(node);
  const name = id
    ?.split("/")
    .pop()
    ?.replace(/\.mdx$/, "");
  return name ? `${name}-` : "";
}
