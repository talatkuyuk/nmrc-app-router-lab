import { evaluate } from "next-mdx-remote-client/rsc";
import { components } from "@/components/mdx";
import { readStressContent } from "@/lib/stress-content";
import { rehypeRecordInlineJsx, rehypeRecordTopLevel } from "@/lib/stress-plugins";
import { Check, CheckGroup } from "../../checks/_components/check";

export const dynamic = "force-dynamic";

export default async function Page() {
  const { source, sources, baseUrl } = await readStressContent("inline", "article.mdx");
  const inline: string[] = [];
  const topLevel: string[] = [];

  const result = await evaluate({
    source,
    components,
    options: {
      sources,
      sourcesCompilation: "compile-per-occurrence",
      mdxOptions: {
        baseUrl,
        rehypePlugins: [rehypeRecordInlineJsx(inline), rehypeRecordTopLevel(topLevel)],
      },
    },
  });
  if (result.error) throw result.error;

  return (
    <>
      <p className="kicker">Stress · a partial used inside a sentence · SICF</p>
      <section className="panel explain" data-testid="explain">
        <code>Warning.mdx</code> is one bold sentence. An author writes{" "}
        <code>Before you upgrade, &lt;Warning /&gt;</code> and expects one
        paragraph. Every MDX document wraps its text in a paragraph, so the
        page contains <code>&lt;p&gt;</code> inside <code>&lt;p&gt;</code>:
        the browser splits it, and React reports a hydration error.
      </section>
      <article data-testid="stress-inline">{result.content}</article>

      <CheckGroup
        id="stress-inline-partial"
        title="Probes"
        description="Expected values are the observed behavior; a finding ID marks a break, see STRESS-FINDINGS.md."
      >
        <Check
          id="inline-nesting"
          title="Finding S3 · A partial used inside a sentence renders a paragraph inside a paragraph"
          tests="The root uses <Warning /> inside a paragraph; Warning.mdx renders a <p> at its top level. The inline use is not an instance (not a flow element) and shares the compilation of the block use."
          setup={<code>{"Before you upgrade, <Warning /> · <Warning />"}</code>}
          expected={["Inline uses: root:Warning", "Top-level elements: root:h2,p,p | warning:p"]}
        >
          <p data-testid="probe">Inline uses: {inline.join(", ")}</p>
          <p>Top-level elements: {topLevel.join(" | ")}</p>
        </Check>
      </CheckGroup>
    </>
  );
}
