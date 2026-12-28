import { evaluate, getSourceContext, operateOnlyInComposedAst } from "next-mdx-remote-client/rsc";
import { remarkMdxResolveExpressions } from "unified-mdx-expression-values";
import remarkGfm from "remark-gfm";
import rehypeFlexibleSlug from "rehype-flexible-slug";
import rehypeFlexibleToc from "rehype-flexible-toc";
import { components } from "@/components/mdx";
import { readToc, Toc } from "@/components/toc";
import { getZonePrefix } from "@/lib/document-prefix";
import { readStressContent } from "@/lib/stress-content";
import { documentOf, rehypeRecordHeadings } from "@/lib/stress-plugins";
import { Check, CheckGroup } from "../../checks/_components/check";

export const dynamic = "force-dynamic";

export default async function Page() {
  const { source, sources, baseUrl } = await readStressContent("guide", "article.mdx");
  const headings: string[] = [];

  const result = await evaluate({
    source,
    components,
    options: {
      sources,
      sourcesCompilation: "compile-per-occurrence",
      parseFrontmatter: true,
      scope: { showFaq: true, site: "docs" },
      vfileDataIntoScope: "toc",
      mdxOptions: {
        baseUrl,
        remarkPlugins: [remarkGfm],
        rehypePlugins: [
          [rehypeFlexibleSlug, { prefix: getZonePrefix }],
          rehypeRecordHeadings(headings),
          operateOnlyInComposedAst(rehypeFlexibleToc),
        ],
      },
    },
  });
  if (result.error) throw result.error;

  // S2 (unified-mdx-expression-values 1.3.0): resolve {showFaq && <Faq />} at compile time.
  async function resolved(showFaq: boolean) {
    const log: string[] = [];
    const rootUses: string[] = [];
    // Records the JSX elements and expressions at the top level of the root document.
    const recordRootUses = () => (tree: { children?: { type: string; name?: string }[] }) => {
      if (documentOf(tree) !== "root") return;
      for (const node of tree.children ?? []) {
        if (node.type === "mdxJsxFlowElement") rootUses.push(node.name ?? "");
        if (node.type === "mdxFlowExpression") rootUses.push("{…}");
      }
    };
    const evaluated = await evaluate({
      source,
      components,
      options: {
        sources,
        sourcesCompilation: "compile-per-occurrence",
        parseFrontmatter: true,
        scope: { showFaq, site: "docs" },
        vfileDataIntoScope: "toc",
        mdxOptions: {
          baseUrl,
          remarkPlugins: [[remarkMdxResolveExpressions, { getContext: getSourceContext }], remarkGfm],
          rehypePlugins: [
            [rehypeFlexibleSlug, { prefix: getZonePrefix }],
            rehypeRecordHeadings(log),
            recordRootUses,
            operateOnlyInComposedAst(rehypeFlexibleToc),
          ],
        },
      },
    });
    if (evaluated.error) throw evaluated.error;
    const hrefs = readToc(evaluated.scope).map((item) => item.href);
    const faqHeadings = log.filter((entry) => entry.includes("questions") || entry.includes("windows"));
    return {
      rendered: faqHeadings.join(", ") || "none",
      uses: rootUses.join(", "),
      toc: hrefs.filter((href) => href.includes("questions") || href.includes("windows")).join(", ") || "none",
    };
  }
  const [faqShown, faqHidden] = await Promise.all([resolved(true), resolved(false)]);

  const toc = readToc(result.scope);
  const inToc = (id: string) => toc.some((item) => item.href === `#${id}`);
  const idsOf = (document: string) =>
    headings.filter((entry) => entry.startsWith(`${document}:`)).map((entry) => entry.slice(document.length + 1));
  const faq = headings.filter((entry) => entry.includes("questions") || entry.includes("windows"));

  return (
    <>
      <p className="kicker">Stress · documentation article · SICF + CAST</p>
      <section className="panel explain" data-testid="explain">
        A realistic guide (<code>content/stress/guide</code>): a prop-driven
        partial used twice, a wrapper partial with children, a conditional
        partial, a named export in a heading. Headings get{" "}
        <code>rehype-flexible-slug</code> IDs with the instance prefix, and{" "}
        <code>rehype-flexible-toc</code> builds the TOC in the composed HAST.
        The probes below show what an author would notice.
      </section>
      <div className="layout">
        <article data-testid="stress-guide">{result.content}</article>
        <aside>
          <Toc items={toc} />
        </aside>
      </div>

      <CheckGroup
        id="stress-guide"
        title="Probes"
        description="Expected values are the observed behavior; a finding ID marks a break, see STRESS-FINDINGS.md."
      >
        <Check
          id="guide-props-twice"
          title="A prop-driven partial used twice gets two instances"
          tests="<Install pkg=… /> twice: SICF compiles Install.mdx per use, so the two headings get the instance prefixes install- and install-1-."
          setup={<code>{'<Install pkg="@acme/cli" /> · <Install pkg="@acme/next-plugin" />'}</code>}
          expected={["IDs: install-install- | install-1-install-"]}
        >
          <p data-testid="probe">IDs: {[...idsOf("install"), ...idsOf("install-1")].join(" | ")}</p>
        </Check>
        <Check
          id="guide-expression-headings"
          title="S1 (documented) · Headings with an expression lose it in the ID and the TOC"
          tests="### Install {props.pkg}, ## What's new in {latest} and # {frontmatter.title} render the value, but the slug and the TOC text are built from the static text only: IDs end with '-', the h1 has an empty ID and the Changelog heading has no TOC text."
          setup={<code>{"### Install {props.pkg} · ## What's new in {latest} · # {frontmatter.title}"}</code>}
          expected={[
            "Root IDs: | requirements | installation | configuration | configuration-file | whats-new-in-",
            'TOC text: "Install " | "Install " | "What\'s new in " | ""',
          ]}
        >
          <p data-testid="probe">Root IDs: {idsOf("root").join(" | ")}</p>
          <p data-testid="probe-toc">
            TOC text:{" "}
            {toc
              .filter((item) => item.href.endsWith("-"))
              .map((item) => `"${item.value}"`)
              .join(" | ")}
          </p>
        </Check>
        <Check
          id="guide-conditional"
          title="S2 · Without the plugin, a conditional partial is rendered but missing from the TOC"
          tests="{showFaq && <Faq />} renders the FAQ, but the use is inside an expression: it is not an instance (no prefix) and it is not composed, so its headings are not in the TOC. Nothing warns. Since beta.18, getSourceId names Faq.mdx for its headings (beta.17: root)."
          setup={<code>{"{showFaq && <Faq />} · scope: { showFaq: true }"}</code>}
          expected={[
            "Rendered: frequently-asked-questions, does-acme-cli-support-windows",
            "Document: Faq.mdx",
            "In TOC: no",
          ]}
        >
          <p data-testid="probe">
            Rendered: {faq.map((entry) => entry.split(":")[1]).join(", ")}
          </p>
          <p>Document: {[...new Set(faq.map((entry) => entry.split(":")[0]))].join(", ")}</p>
          <p>In TOC: {inToc("frequently-asked-questions") ? "yes" : "no"}</p>
        </Check>
        <Check
          id="guide-conditional-resolved"
          title="S2 solved · remarkMdxResolveExpressions resolves the condition at compile time"
          tests="The same article with remarkMdxResolveExpressions first in remarkPlugins and getContext: getSourceContext (unified-mdx-expression-values 1.3.0). showFaq comes from scope: true puts <Faq /> in the place of the condition, so it is an instance and its headings are in the TOC; false removes it from the root. The import stays, so Faq.mdx is still compiled (its headings reach ordinary plugins) but not rendered."
          setup={<code>{"remarkPlugins: [[remarkMdxResolveExpressions, { getContext: getSourceContext }], …] · scope: { showFaq }"}</code>}
          expected={[
            "showFaq true, root uses: Install, Install, Callout, Changelog, Faq",
            "showFaq true, headings: faq:faq-frequently-asked-questions, faq:faq-does-acme-cli-support-windows",
            "showFaq true, TOC: #faq-frequently-asked-questions, #faq-does-acme-cli-support-windows",
            "showFaq false, root uses: Install, Install, Callout, Changelog",
            "showFaq false, TOC: none",
          ]}
        >
          <p data-testid="probe">showFaq true, root uses: {faqShown.uses}</p>
          <p>showFaq true, headings: {faqShown.rendered}</p>
          <p>showFaq true, TOC: {faqShown.toc}</p>
          <p>showFaq false, root uses: {faqHidden.uses}</p>
          <p>showFaq false, compiled headings: {faqHidden.rendered}</p>
          <p>showFaq false, TOC: {faqHidden.toc}</p>
        </Check>
        <Check
          id="guide-wrapper"
          title="A wrapper partial with children keeps the children in the root"
          tests="<Callout>…</Callout> is not an instance (it has children), but the children are root content, so their heading is slugged and listed in the TOC as a root heading."
          setup={<code>{"<Callout>### Configuration file …</Callout>"}</code>}
          expected={["Heading: root:configuration-file", "In TOC: yes"]}
        >
          <p data-testid="probe">
            Heading: {headings.find((entry) => entry.endsWith(":configuration-file"))}
          </p>
          <p>In TOC: {inToc("configuration-file") ? "yes" : "no"}</p>
        </Check>
      </CheckGroup>
    </>
  );
}
