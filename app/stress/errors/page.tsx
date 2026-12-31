import { evaluate, MDXRemote } from "next-mdx-remote-client/rsc";
import { components } from "@/components/mdx";
import { Check, CheckGroup, Outcome } from "../../checks/_components/check";
import { CASES } from "./cases";

export const dynamic = "force-dynamic";

/** Runs evaluate() and reports whether it returned an error or rejected. */
async function attempt(name: keyof typeof CASES) {
  try {
    const result = await evaluate({ ...CASES[name], components });
    return result.error
      ? `Returned error (${result.error.name}): ${result.error.message}`
      : "Returned no error";
  } catch (error) {
    return `Rejected (${(error as Error).name}): ${(error as Error).message}`;
  }
}

/** Renders a case that evaluates without an error. */
async function content(name: keyof typeof CASES) {
  const result = await evaluate({ ...CASES[name], components });
  return result.error ? null : result.content;
}

function ErrorPanel({ error }: { error: Error }) {
  return <code data-testid="on-error">onError: {error.message.split("\n")[0]}</code>;
}

export default async function Page() {
  const [syntax, misspelled, exportVsScope, exportVsScopeRoot, yamlPartial, yamlRoot, missing] = await Promise.all(
    (
      [
        "syntaxInPartial",
        "misspelledPartial",
        "exportVsScopeInPartial",
        "exportVsScopeInRoot",
        "yamlInPartial",
        "yamlInRoot",
        "missingComponent",
      ] as const
    ).map(attempt),
  );
  const exportVsScopeContent = await content("exportVsScopeInPartial");
  // beta.26: the path of the article is in the message; an absolute path is shortened.
  const paths = await Promise.all(
    [
      "data/article.mdx",
      `${process.cwd()}/data/article.mdx`,
      "/srv/private/blog/article.mdx",
    ].map(async (path) => {
      const { error } = await evaluate({ source: { value: "<Tip>\nUse the CLI.\n", path } });
      return error?.message.split("\n")[0] ?? "no error";
    }),
  );
  const { error: yamlWithPath } = await evaluate({
    source: { value: CASES.yamlInRoot.source, path: "data/article.mdx" },
    options: CASES.yamlInRoot.options,
  });
  const markdownPath = await evaluate({ source: { value: "No format: {1 + 1}", path: "data/article.md" } });
  const markdownPathAsMdx = await evaluate({
    source: { value: "Format mdx: {1 + 1}", path: "data/article.md" },
    options: { mdxOptions: { format: "mdx" } },
  });
  const suggestions = await Promise.all(
    [
      ["./partials/callout.mdx"],
      ["./partials/Callout.md"],
      ["./Callout.mdx"],
      ["./partials/Banner.mdx"],
    ].map(async ([path]) => {
      const { error } = await evaluate({
        source: `import Callout from "${path}";\n\n<Callout />`,
        options: CASES.misspelledPartial.options,
      });
      const key = /Did you mean "(.+)"\?/.exec(error?.message ?? "")?.[1];
      return `${path}: ${key ? key.split("/").pop() : "none"}`;
    }),
  );

  return (
    <>
      <p className="kicker">Stress · developer mistakes · error reporting</p>
      <section className="panel explain" data-testid="explain">
        Mistakes that authors and developers make, and what NMRC reports: where
        the error shows up (<code>evaluate().error</code>, a rejection, or
        only at render time) and whether the message names the document and
        the line. The render-time cases have their own routes with an{" "}
        <code>error.tsx</code>: <a href="/stress/errors/missing-component">missing component</a>{" "}
        and <a href="/stress/errors/frontmatter">invalid frontmatter with onError</a>{" "}
        (since beta.19 it renders onError instead of failing).
      </section>

      <CheckGroup
        id="stress-errors"
        title="Probes"
        description="Expected values are the observed behavior; a finding ID marks a break, see STRESS-FINDINGS.md."
      >
        <Check
          id="errors-syntax-in-partial"
          title="A syntax error in a partial names the file and the file line"
          tests="Callout.mdx has frontmatter and an unclosed <Tip>. The message names the partial, shows a code frame and adds the line in the file."
          setup={<code>{"Callout.mdx: ---\\ntitle: Tip\\n--- … <Tip> (unclosed)"}</code>}
          expected={[
            "Returned error (Error): [next-mdx-remote-client] error compiling MDX in /stress/errors/partials/Callout.mdx:",
            "Expected a closing tag for `<Tip>` (4:1-4:6)",
            "this is line 7 of the file.",
          ]}
        >
          <pre data-testid="probe">{syntax}</pre>
        </Check>
        <Check
          id="errors-misspelled-partial"
          title="N4 changed (beta.21) · A misspelled partial path suggests the similar key"
          tests="The root imports ./partials/Calout.mdx; sources has Callout.mdx. The key is missing, so NMRC tries a native import of the https URL; since beta.21 the message ends with the similar key of sources."
          setup={<code>{'import Callout from "./partials/Calout.mdx" · sources: { …/Callout.mdx }'}</code>}
          expected={[
            'Returned error (Error): [source composition in mdx] Module "https://example.com/stress/errors/partials/Calout.mdx" is not registered in "sources", and its native import failed:',
            'Did you mean "https://example.com/stress/errors/partials/Callout.mdx"?',
          ]}
        >
          <pre data-testid="probe">{misspelled}</pre>
        </Check>
        <Check
          id="errors-misspelled-partial-variants"
          title="N4 · Which paths get a suggestion"
          tests="Letter case, another extension and another folder suggest Callout.mdx; an unrelated name does not."
          setup={<code>{"./partials/callout.mdx · ./partials/Callout.md · ./Callout.mdx · ./partials/Banner.mdx"}</code>}
          expected={[
            "./partials/callout.mdx: Callout.mdx",
            "./partials/Callout.md: Callout.mdx",
            "./Callout.mdx: Callout.mdx",
            "./partials/Banner.mdx: none",
          ]}
        >
          <pre data-testid="probe">{suggestions.join("\n")}</pre>
        </Check>
        <Check
          id="errors-export-vs-scope"
          title="S8 fixed (beta.19) · A partial's export shadows a page scope value"
          tests="The page passes scope.title; Note.mdx declares export const title. Since beta.19 the partial uses its own value and the article keeps the one in scope (beta.18: SyntaxError: Identifier 'title' has already been declared)."
          setup={<code>{'scope: { title } · Note.mdx: export const title = "Note"'}</code>}
          expected={["Returned no error", "Article: Page title", "Partial: Note"]}
        >
          <pre data-testid="probe">{exportVsScope}</pre>
          {exportVsScopeContent}
        </Check>
        <Check
          id="errors-export-vs-scope-in-root"
          title="S8 · The article's own export and a scope value clash, with the reason"
          tests="The article itself declares export const title and the page passes scope.title. This stays an error; since beta.19 the message says that the name is also in scope."
          setup={<code>{'scope: { title } · article: export const title = "Article"'}</code>}
          expected={[
            "Returned error (SyntaxError): Identifier 'title' has already been declared",
            '"title" is also in "scope". Rename one of them.',
          ]}
        >
          <pre data-testid="probe">{exportVsScopeRoot}</pre>
        </Check>
        <Check
          id="errors-yaml-in-partial"
          title="S9 fixed (beta.19) · Invalid frontmatter in a partial names the partial"
          tests="Note.mdx has title: Release: 2.0 (an unquoted colon). evaluate() returns the error; since beta.19 the message names the partial and gives the line in the file (beta.18: the bare YAMLParseError)."
          setup={<code>{"Note.mdx: ---\\ntitle: Release: 2.0\\n---"}</code>}
          expected={[
            "Returned error (Error): [next-mdx-remote-client] error parsing the frontmatter in /stress/errors/partials/Note.mdx:",
            "Nested mappings are not allowed in compact mappings at line 1, column 8:",
            "this is line 2 of the file.",
          ]}
        >
          <pre data-testid="probe">{yamlPartial}</pre>
        </Check>
        <Check
          id="errors-yaml-in-root"
          title="S9 fixed (beta.19) · Invalid frontmatter in the root is returned as error"
          tests="The same frontmatter in the root document. Since beta.19 evaluate() returns it as error, so code that checks result.error and MDXRemote's onError see it (beta.18: evaluate() rejected)."
          setup={<code>{"root: ---\\ntitle: Release: 2.0\\n--- · parseFrontmatter: true"}</code>}
          expected={[
            "Returned error (Error): [next-mdx-remote-client] error parsing the frontmatter:",
            "this is line 2 of the file.",
          ]}
        >
          <pre data-testid="probe">{yamlRoot}</pre>
        </Check>
        <Check
          id="errors-article-path"
          title="New in beta.26 · The path of the article is in the message"
          tests="source is { value, path }. A relative path is shown as it is; an absolute path is shortened: relative to the project folder, or the last folder and the file outside it, because the browser can receive the message. A frontmatter error names the file too."
          setup={<code>{'source: { value, path: "data/article.mdx" } · path: process.cwd() + "/data/article.mdx" · path: "/srv/private/blog/article.mdx"'}</code>}
          expected={[
            "Relative: [next-mdx-remote-client] error compiling MDX in data/article.mdx:",
            "In the project: [next-mdx-remote-client] error compiling MDX in data/article.mdx:",
            "Outside: [next-mdx-remote-client] error compiling MDX in .../blog/article.mdx:",
            "Frontmatter: [next-mdx-remote-client] error parsing the frontmatter in data/article.mdx:",
          ]}
        >
          <pre data-testid="probe">
            {[
              `Relative: ${paths[0]}`,
              `In the project: ${paths[1]}`,
              `Outside: ${paths[2]}`,
              `Frontmatter: ${yamlWithPath?.message.split("\n")[0]}`,
            ].join("\n")}
          </pre>
        </Check>
        <Check
          id="errors-article-path-markdown"
          title="N7 (documented) · A path that ends in .md makes the article Markdown"
          tests="Without mdxOptions.format, the extension of the path decides the format: the expression in a .md article stays literal, without an error. format: 'mdx' keeps it MDX. Since beta.27 a .md partial in sources follows the same rule (S4)."
          setup={<code>{'source: { value, path: "data/article.md" } · with and without mdxOptions.format: "mdx"'}</code>}
          expected={["No format: {1 + 1}", "Format mdx: 2"]}
        >
          <Outcome result={markdownPath} />
          <Outcome result={markdownPathAsMdx} />
        </Check>
        <Check
          id="errors-missing-component"
          title="A missing component is reported by MDX at render time"
          tests="<PricingTable /> is neither imported nor in components. evaluate() succeeds; the error happens when React renders the content, as @mdx-js/mdx does by design, so onError does not see it (see /stress/errors/missing-component)."
          setup={<code>{'<PricingTable plan="pro" /> · components without PricingTable'}</code>}
          expected={["Returned no error"]}
        >
          <pre data-testid="probe">{missing}</pre>
        </Check>
        <Check
          id="errors-on-error-control"
          title="MDXRemote onError receives a compile error"
          tests="Control: the syntax error in the partial, rendered with MDXRemote and onError, shows the error component instead of throwing."
          setup={<code>{"<MDXRemote … onError={ErrorPanel} />"}</code>}
          expected={["onError: [next-mdx-remote-client] error compiling MDX in /stress/errors/partials/Callout.mdx:"]}
        >
          <MDXRemote {...CASES.syntaxInPartial} components={components} onError={ErrorPanel} />
        </Check>
      </CheckGroup>
    </>
  );
}
