import { evaluate } from "next-mdx-remote-client/rsc";
import rehypeSlug from "rehype-slug";
import { components } from "@/components/mdx";
import { remarkReadingTime } from "@/lib/remark-reading-time";
import { readStressContent, STRESS_BASE } from "@/lib/stress-content";
import { rehypeRecordHeadings } from "@/lib/stress-plugins";
import { Check, CheckGroup, Outcome } from "../../checks/_components/check";

export const dynamic = "force-dynamic";

function CalloutOverride() {
  return <aside className="callout">This callout comes from the components prop.</aside>;
}

export default async function Page() {
  const post = await readStressContent("blog", "post.mdx");
  const headings: string[] = [];

  const result = await evaluate({
    source: post.source,
    // The page also maps a Callout component; the post imports a Callout partial.
    components: { ...components, Callout: CalloutOverride },
    options: {
      sources: post.sources,
      parseFrontmatter: true,
      vfileDataIntoScope: ["readingTime", "words"],
      mdxOptions: {
        baseUrl: post.baseUrl,
        // 3 words per minute so that the root and the bio differ visibly.
        remarkPlugins: [[remarkReadingTime, { wordsPerMinute: 3 }]],
        rehypePlugins: [rehypeSlug, rehypeRecordHeadings(headings)],
      },
    },
  });
  if (result.error) throw result.error;

  const markdown = await readStressContent("markdown", "article.mdx");
  const withMarkdown = await evaluate({
    source: markdown.source,
    components,
    options: { sources: markdown.sources, mdxOptions: { baseUrl: markdown.baseUrl } },
  });

  // format "mdx" keeps every document MDX, whatever its extension.
  const withMarkdownAsMdx = await evaluate({
    source: markdown.source,
    components,
    options: { sources: markdown.sources, mdxOptions: { baseUrl: markdown.baseUrl, format: "mdx" } },
  });

  // "detect" is the default since beta.27: a .md key of sources is compiled as Markdown.
  const literal = `${STRESS_BASE}markdown/partials/Literal.md`;
  const detected = await evaluate({
    source: `${markdown.source}\nimport Literal from "./partials/Literal.md";\n\n<Literal />\n`,
    components,
    options: {
      sources: {
        ...markdown.sources,
        [literal]: 'import x from "y"\n\nHello {name}, <Badge /> is text here.\n\n<div>Inside a block div.</div>\n\nAfter the block.\n',
      },
      mdxOptions: { baseUrl: markdown.baseUrl, format: "detect" },
    },
  });

  const bio = headings.filter((entry) => entry.endsWith(":about-the-author"));

  return (
    <>
      <p className="kicker">Stress · blog post · SCF (compile once)</p>
      <section className="panel explain" data-testid="explain">
        A blog post (<code>content/stress/blog</code>) with an author bio (own
        frontmatter) at the top and the bottom, related posts from a named
        export, a callout partial whose name is also mapped in{" "}
        <code>components</code>, and a per-document reading-time plugin whose
        value is passed with <code>vfileDataIntoScope</code>. Each partial is
        compiled once.
      </section>
      <article data-testid="stress-blog">{result.content}</article>

      <CheckGroup
        id="stress-blog"
        title="Probes"
        description="Expected values are the observed behavior; a finding ID marks a break, see STRESS-FINDINGS.md."
      >
        <Check
          id="blog-repeated-ids"
          title="Note N2 · A partial used twice repeats its heading ID (SCF)"
          tests="AuthorBio is compiled once and rendered twice, so both headings have the ID about-the-author and an anchor link reaches the first only. Documented for SCF; SICF with an instance prefix avoids it."
          setup={<code>{"<AuthorBio /> … <AuthorBio /> · rehype-slug"}</code>}
          expected={["Heading IDs: AuthorBio.mdx:about-the-author (compiled 1×, rendered 2×)"]}
        >
          <p data-testid="probe">
            Heading IDs: {bio.join(", ")} (compiled {bio.length}×, rendered 2×)
          </p>
        </Check>
        <Check
          id="blog-vfile-data"
          title="S5 (by design, documented) · A partial sees the root's plugin data, not its own"
          tests="remarkReadingTime runs in every document and stores file.data.readingTime. vfileDataIntoScope copies only the root's value into scope, and partials inherit the root scope, so the bio shows the post's reading time instead of its own."
          setup={<code>{'vfileDataIntoScope: ["readingTime", "words"] · {readingTime} in AuthorBio.mdx'}</code>}
          expected={["Post scope: 7 min (19 words)"]}
        >
          <p data-testid="probe">
            Post scope: {String(result.scope.readingTime)} min ({String(result.scope.words)} words)
          </p>
          <p className="muted">The bio in the article above shows the same value.</p>
        </Check>
        <Check
          id="blog-markdown-partial"
          title="S4 fixed (beta.27) · Without format, a .md partial is Markdown"
          tests="Newsletter.md is plain Markdown with an HTML comment. Since beta.27 the extension of a sources key decides the format, as the path of the article does, so the post renders and the comment is dropped (beta.26: compiled as MDX, a syntax error)."
          setup={<code>{'import Newsletter from "./partials/Newsletter.md" · <!-- TODO … -->'}</code>}
          expected={["Newsletter", "Get one email a month."]}
        >
          <Outcome result={withMarkdown} />
        </Check>
        <Check
          id="blog-markdown-as-mdx"
          title="S4 · With format: 'mdx', a .md partial is MDX"
          tests="The same post with mdxOptions.format: 'mdx', the setting for .md files that contain MDX. The HTML comment is then a syntax error and the whole post fails; the message names the file and the line."
          setup={<code>{'mdxOptions: { format: "mdx" } · import Newsletter from "./partials/Newsletter.md" · <!-- TODO … -->'}</code>}
          expected={[
            "[next-mdx-remote-client] error compiling MDX in /stress/markdown/partials/Newsletter.md:",
            "> 3 | <!-- TODO: link the sign-up form -->",
          ]}
        >
          <Outcome result={withMarkdownAsMdx} />
        </Check>
        <Check
          id="blog-markdown-detect"
          title="S4 · With format: 'detect' (the default), a .md partial is Markdown"
          tests="The same post with mdxOptions.format: 'detect'. Newsletter.md compiles and the HTML comment is dropped. In Literal.md, an import line and {name} are plain text; <Badge /> is raw HTML and is dropped like the comment. An HTML block (<div>…</div> on its own lines) is dropped with its text."
          setup={<code>{'mdxOptions: { format: "detect" } · Newsletter.md · Literal.md: import x from "y" · Hello {name}, <Badge /> · <div>Inside a block div.</div>'}</code>}
          expected={["Newsletter", "Get one email a month.", 'import x from "y"', "Hello {name},", "is text here.", "After the block."]}
        >
          <Outcome result={detected} />
        </Check>
      </CheckGroup>
    </>
  );
}
