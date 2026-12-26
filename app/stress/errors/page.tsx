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

function ErrorPanel({ error }: { error: Error }) {
  return <code data-testid="on-error">onError: {error.message.split("\n")[0]}</code>;
}

export default async function Page() {
  const [syntax, misspelled, exportVsScope, yamlPartial, yamlRoot, missing] = await Promise.all(
    (
      ["syntaxInPartial", "misspelledPartial", "exportVsScopeInPartial", "yamlInPartial", "yamlInRoot", "missingComponent"] as const
    ).map(attempt),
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
        and <a href="/stress/errors/frontmatter">invalid frontmatter with onError</a>.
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
          title="Note N4 · A misspelled partial path ends in a native import"
          tests="The root imports ./partials/Calout.mdx; sources has Callout.mdx. The key is missing, so NMRC tries a native import of the https URL. The message says both, but not which keys exist."
          setup={<code>{'import Callout from "./partials/Calout.mdx" · sources: { …/Callout.mdx }'}</code>}
          expected={[
            'Returned error (Error): [source composition in mdx] Module "https://example.com/stress/errors/partials/Calout.mdx" is not registered in "sources", and its native import failed:',
          ]}
        >
          <pre data-testid="probe">{misspelled}</pre>
        </Check>
        <Check
          id="errors-export-vs-scope"
          title="Finding S8 · A partial's export clashes with a page scope value"
          tests="The page passes scope.title; Note.mdx declares export const title. Partials inherit the root scope, so the partial cannot be constructed. The SyntaxError names neither the document nor the option."
          setup={<code>{'scope: { title } · Note.mdx: export const title = "Note"'}</code>}
          expected={["Returned error (SyntaxError): Identifier 'title' has already been declared"]}
        >
          <pre data-testid="probe">{exportVsScope}</pre>
        </Check>
        <Check
          id="errors-yaml-in-partial"
          title="Finding S9 · Invalid frontmatter in a partial does not name the partial"
          tests="Note.mdx has title: Release: 2.0 (an unquoted colon). evaluate() returns the YAML error, but the message does not say which document."
          setup={<code>{"Note.mdx: ---\\ntitle: Release: 2.0\\n---"}</code>}
          expected={["Returned error (YAMLParseError): Nested mappings are not allowed in compact mappings at line 1, column 8:"]}
        >
          <pre data-testid="probe">{yamlPartial}</pre>
        </Check>
        <Check
          id="errors-yaml-in-root"
          title="Finding S9 · Invalid frontmatter in the root rejects evaluate()"
          tests="The same frontmatter in the root document: evaluate() rejects instead of returning error, so code that checks result.error (and MDXRemote's onError) does not see it."
          setup={<code>{"root: ---\\ntitle: Release: 2.0\\n--- · parseFrontmatter: true"}</code>}
          expected={["Rejected (YAMLParseError): Nested mappings are not allowed in compact mappings at line 1, column 8:"]}
        >
          <pre data-testid="probe">{yamlRoot}</pre>
        </Check>
        <Check
          id="errors-missing-component"
          title="Finding S10 · A missing component is not reported by evaluate()"
          tests="<PricingTable /> is neither imported nor in components. evaluate() succeeds; the error happens when React renders the content, so onError cannot catch it (see /stress/errors/missing-component)."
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
