import { evaluate, getSourceInstanceId, operateOnlyInComposedAst, type EvaluateOptions } from "next-mdx-remote-client/rsc";
import rehypeFlexibleSlug from "rehype-flexible-slug";
import rehypeFlexibleToc from "rehype-flexible-toc";
import { components } from "@/components/mdx";
import { readToc, Toc } from "@/components/toc";
import { getZonePrefix } from "@/lib/document-prefix";
import { readStressDocuments } from "@/lib/stress-content";
import { rehypeRecordHeadings } from "@/lib/stress-plugins";
import { Check, CheckGroup } from "../../checks/_components/check";

export const dynamic = "force-dynamic";

// A common pattern: options defined once at module level and spread into
// every call. The spread copies the options object, not its `scope`; since
// beta.19 NMRC copies the scope itself (S12).
const sharedOptions = {
  scope: { site: "Acme" },
  vfileDataIntoScope: "toc",
  sourcesCompilation: "compile-per-occurrence",
} satisfies EvaluateOptions;

export default async function Page() {
  const documents = await readStressDocuments("listing", ["first.mdx", "second.mdx"]);
  const headings = documents.map(() => [] as string[]);

  const results = await Promise.all(
    documents.map(({ source, sources, baseUrl }, index) =>
      evaluate({
        source,
        components,
        options: {
          ...sharedOptions,
          sources,
          mdxOptions: {
            baseUrl,
            rehypePlugins: [
              [rehypeFlexibleSlug, { prefix: getZonePrefix }],
              rehypeRecordHeadings(headings[index]),
              operateOnlyInComposedAst(rehypeFlexibleToc),
            ],
          },
        },
      }),
    ),
  );
  for (const result of results) if (result.error) throw result.error;

  // S11 solution (documented): put the name of the article in the prefix.
  const prefixed = documents.map(() => [] as string[]);
  const prefixedResults = await Promise.all(
    documents.map(({ source, sources, baseUrl }, index) => {
      const slug = baseUrl.split("/").pop()!.replace(/\.mdx$/, "");
      return evaluate({
        source,
        components,
        options: {
          ...sharedOptions,
          sources,
          mdxOptions: {
            baseUrl,
            rehypePlugins: [
              [
                rehypeFlexibleSlug,
                {
                  prefix(node: object) {
                    const name = getSourceInstanceId(node as Parameters<typeof getSourceInstanceId>[0]);
                    return name ? `${slug}-${name}-` : `${slug}-`;
                  },
                },
              ],
              rehypeRecordHeadings(prefixed[index]),
              operateOnlyInComposedAst(rehypeFlexibleToc),
            ],
          },
        },
      });
    }),
  );
  for (const result of prefixedResults) if (result.error) throw result.error;
  const prefixedIds = prefixed.map((log) => log.map((entry) => entry.split(":")[1]).join(" | "));

  const [first, second] = results;
  const hrefs = (scope: Record<string, unknown>) => readToc(scope).map((item) => item.href).join(" | ");
  const summaryIds = headings.map((log) => log.filter((entry) => entry.includes("summary")).join(""));

  return (
    <>
      <p className="kicker">Stress · two documents on one page · SICF + CAST</p>
      <section className="panel explain" data-testid="explain">
        A listing page renders two posts with <code>Promise.all</code>. Both
        use the same <code>Summary.mdx</code> partial and the same
        module-level options, and each shows the TOC from its own{" "}
        <code>result.scope</code>.
      </section>
      {results.map((result, index) => (
        <div className="layout" key={documents[index].baseUrl}>
          <article data-testid={`stress-listing-${index + 1}`}>{result.content}</article>
          <aside>
            <Toc items={readToc(result.scope)} testId={`toc-${index + 1}`} />
          </aside>
        </div>
      ))}

      <CheckGroup
        id="stress-listing"
        title="Probes"
        description="Expected values are the observed behavior; a finding ID marks a break, see STRESS-FINDINGS.md."
      >
        <Check
          id="listing-duplicate-ids"
          title="S11 · Without an article prefix, two documents on one page repeat instance IDs"
          tests="Instance names restart in every evaluate(), so the Summary of both posts is the instance summary, and the prefixed heading IDs repeat on the page."
          setup={<code>{"evaluate(first) · evaluate(second) · prefix: getSourceInstanceId"}</code>}
          expected={["First: summary:summary-summary", "Second: summary:summary-summary"]}
        >
          <p data-testid="probe">First: {summaryIds[0]}</p>
          <p>Second: {summaryIds[1]}</p>
        </Check>
        <Check
          id="listing-shared-scope"
          title="S12 fixed (beta.19) · A shared scope object is not changed"
          tests="Module-level options with one scope object for both posts. Since beta.19 evaluate() copies the scope before vfileDataIntoScope writes into it: each result has its own scope and TOC, and the module-level object keeps only its own keys (beta.18: both results were the same object with the last TOC)."
          setup={<code>{'const sharedOptions = { scope: { site }, vfileDataIntoScope: "toc" } · { ...sharedOptions }'}</code>}
          expected={[
            "First TOC: #shipping-a-static-site | #summary-summary",
            "Second TOC: #caching-for-static-sites | #summary-summary",
            "Both results report the same TOC: no",
            "Same scope object: no",
            "Module-level scope keys: site",
          ]}
        >
          <p data-testid="probe">First TOC: {hrefs(first.scope)}</p>
          <p>Second TOC: {hrefs(second.scope)}</p>
          <p>Both results report the same TOC: {hrefs(first.scope) === hrefs(second.scope) ? "yes" : "no"}</p>
          <p>Same scope object: {first.scope === second.scope ? "yes" : "no"}</p>
          <p>Module-level scope keys: {Object.keys(sharedOptions.scope).join(", ")}</p>
        </Check>
        <Check
          id="listing-article-prefix"
          title="S11 solved · The article's name in the heading ID prefix"
          tests="The documented solution: the prefix function adds the article's slug before the instance name. The Summary IDs and the root headings are unique across the two articles."
          setup={<code>{"prefix: (node) => name ? `${slug}-${name}-` : `${slug}-` · name = getSourceInstanceId(node)"}</code>}
          expected={[
            "First: first-shipping-a-static-site | first-summary-summary",
            "Second: second-caching-for-static-sites | second-summary-summary",
            "Unique: yes",
          ]}
        >
          <p data-testid="probe">First: {prefixedIds[0]}</p>
          <p>Second: {prefixedIds[1]}</p>
          <p>Unique: {new Set([...prefixed[0], ...prefixed[1]].map((entry) => entry.split(":")[1])).size === prefixed[0].length + prefixed[1].length ? "yes" : "no"}</p>
        </Check>
      </CheckGroup>
    </>
  );
}
