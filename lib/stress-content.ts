import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

/** Logical URL of the stress content; raw sources are keyed below it. */
export const STRESS_BASE = "https://example.com/stress/";

/**
 * Reads `content/stress/<area>/<root>` and every file in its `partials/`
 * folder at request time. The partials become `sources`, keyed by the URL
 * that a relative import in the root resolves to.
 */
export async function readStressContent(area: string, root: string) {
  const [result] = await readStressDocuments(area, [root]);
  return result;
}

/** Like readStressContent, for several roots that share the partials of one area. */
export async function readStressDocuments(area: string, roots: string[]) {
  const directory = join(process.cwd(), "content/stress", area);
  const names = (await readdir(join(directory, "partials"))).sort();
  const sources: Record<string, string> = {};
  for (const name of names) {
    sources[`${STRESS_BASE}${area}/partials/${name}`] = await readFile(
      join(directory, "partials", name),
      "utf8",
    );
  }
  return Promise.all(
    roots.map(async (root) => ({
      source: await readFile(join(directory, root), "utf8"),
      sources,
      baseUrl: `${STRESS_BASE}${area}/${root}`,
    })),
  );
}
