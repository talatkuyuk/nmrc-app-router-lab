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

  // S3 solution: the inline use maps the partial's paragraphs to spans.
  const inlineSource = `import Warning from "./partials/Warning.mdx";\n\nBefore you upgrade, <Warning components={{ p: "span" }} />\n`;
  const [once, perOccurrence] = await Promise.all(
    (["compile-once", "compile-per-occurrence"] as const).map((sourcesCompilation) =>
      evaluate({ source: inlineSource, components, options: { sources, sourcesCompilation, mdxOptions: { baseUrl } } }),
    ),
  );
  for (const fixed of [once, perOccurrence]) if (fixed.error) throw fixed.error;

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
          title="S3 · Without components, a partial used inside a sentence renders a paragraph inside a paragraph"
          tests="The root uses <Warning /> inside a paragraph; Warning.mdx renders a <p> at its top level. The inline use is not an instance (not a flow element) and shares the compilation of the block use."
          setup={<code>{"Before you upgrade, <Warning /> · <Warning />"}</code>}
          expected={["Inline uses: root:Warning", "Top-level elements: root:h2,p,p | warning:p"]}
        >
          <p data-testid="probe">Inline uses: {inline.join(", ")}</p>
          <p>Top-level elements: {topLevel.join(" | ")}</p>
        </Check>
        <Check
          id="inline-span-components"
          title="S3 solved · components={{ p: 'span' }} on the inline use"
          tests="The inline use passes components={{ p: 'span' }}, so Warning.mdx renders its paragraph as a span inside the root paragraph: valid HTML, and Warning.mdx itself does not change. Both values of sourcesCompilation."
          setup={<code>{'Before you upgrade, <Warning components={{ p: "span" }} />'}</code>}
          expected={["compile-once: Before you upgrade, back up your configuration.", "compile-per-occurrence: Before you upgrade, back up your configuration."]}
        >
          <div data-testid="inline-fixed-once">compile-once: {once.content}</div>
          <div data-testid="inline-fixed-per-occurrence">compile-per-occurrence: {perOccurrence.content}</div>
        </Check>
      </CheckGroup>
    </>
  );
}
