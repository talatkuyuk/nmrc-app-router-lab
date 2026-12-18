import { getNodeDocumentId, getSourceZone } from "next-mdx-remote-client/rsc";

/**
 * SCF heading ID prefix: the node's source document.
 *
 * With effective CAST, nodes from raw `sources` carry their registry key
 * (for example `.../partials/Note.mdx` -> `note-`). Every occurrence of one
 * source shares it. Root nodes, and every node when SCF/CAST is off, have no
 * document identity and get no prefix.
 */
export function getPrefix(node: object): string {
  const id = getNodeDocumentId(node);
  const name = id
    ?.split("/")
    .pop()
    ?.replace(/\.mdx$/, "");
  return name ? `${name}-` : "";
}

/**
 * SICF heading ID prefix: the node's source occurrence.
 *
 * Each static occurrence of a raw source has its own Composition Zone, so the
 * two `Note.mdx` occurrences get `note-` and `note-1-`. Zones exist in ordinary
 * plugins even without CAST. Root nodes have no zone and get no prefix.
 */
export function getZonePrefix(node: object): string {
  const zone = getSourceZone(node as Parameters<typeof getSourceZone>[0]);
  return zone ? `${zone.occurrenceId}-` : "";
}
