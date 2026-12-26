type Node = { type: string; value?: string; children?: Node[] };

/**
 * A typical per-document remark plugin: counts the words of the document and
 * stores `file.data.readingTime` (minutes, at least 1).
 */
export function remarkReadingTime({ wordsPerMinute = 200 }: { wordsPerMinute?: number } = {}) {
  return (tree: object, file: { data: Record<string, unknown> }) => {
    let words = 0;
    const walk = (node: Node) => {
      if (node.type === "text") words += (node.value ?? "").split(/\s+/).filter(Boolean).length;
      node.children?.forEach(walk);
    };
    walk(tree as Node);
    file.data.words = words;
    file.data.readingTime = Math.max(1, Math.ceil(words / wordsPerMinute));
  };
}
