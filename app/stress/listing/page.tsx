import { evaluate, operateOnlyInComposedAst, type EvaluateOptions } from "next-mdx-remote-client/rsc";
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
// every call. The spread copies the options object, not its `scope`.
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
          title="Finding S11 · Two documents on one page repeat instance IDs"
          tests="Instance names restart in every evaluate(), so the Summary of both posts is the instance summary, and the prefixed heading IDs repeat on the page."
          setup={<code>{"evaluate(first) · evaluate(second) · prefix: getSourceInstanceId"}</code>}
          expected={["First: summary:summary-summary", "Second: summary:summary-summary"]}
        >
          <p data-testid="probe">First: {summaryIds[0]}</p>
          <p>Second: {summaryIds[1]}</p>
        </Check>
        <Check
          id="listing-shared-scope"
          title="Finding S12 · A shared scope object gives both results the last TOC"
          tests="vfileDataIntoScope writes into the caller's scope object, and result.scope is that object. With module-level options, both results share one scope: the first post shows the TOC of the second, and the module keeps the last TOC between requests."
          setup={<code>{'const sharedOptions = { scope: { site }, vfileDataIntoScope: "toc" } · { ...sharedOptions }'}</code>}
          expected={[
            "Both results report the same TOC: yes",
            "Same scope object: yes",
            "Module-level scope keys: site, toc",
          ]}
        >
          <p data-testid="probe">First TOC: {hrefs(first.scope)}</p>
          <p>Second TOC: {hrefs(second.scope)}</p>
          <p>Both results report the same TOC: {hrefs(first.scope) === hrefs(second.scope) ? "yes" : "no"}</p>
          <p>Same scope object: {first.scope === second.scope ? "yes" : "no"}</p>
          <p>Module-level scope keys: {Object.keys(sharedOptions.scope).join(", ")}</p>
        </Check>
      </CheckGroup>
    </>
  );
}
