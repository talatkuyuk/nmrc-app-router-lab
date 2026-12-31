import Link from "next/link";

const ROUTES = [
  ["/stress/guide", "Documentation article", "SICF + CAST: props, wrapper with children, conditional partial, expression headings"],
  ["/stress/inline-partial", "Partial inside a sentence", "SICF: <p> inside <p> and the hydration error"],
  ["/stress/blog", "Blog post", "SCF: repeated bio, child frontmatter, named export, components shadowing, plugin data, .md partial"],
  ["/stress/modules", "Module resolution", "MRF: Client and async Server Components, registry mistakes, native modules"],
  ["/stress/native-hooks", "Native module with a hook", "MRF: a natively imported component that calls useId()"],
  ["/stress/native-hooks-shared", "The same module with recma-mdx-share-react", "The same MDX as /stress/native-hooks renders: useId() runs on the React of the page"],
  ["/stress/native-hooks-runtime", "Native module with a hook, fixed", "recma-mdx-import-react and recma-mdx-share-react: the component calls useId() on the React of the page"],
  ["/stress/native-load-order", "Load order of native modules", "recma-mdx-share-react: the first import of a module decides its React"],
  ["/stress/third-party", "Third-party component library", "react-icons imported natively with recma-mdx-share-react, and through modules"],
  ["/stress/native-throws", "Native module that throws while loading", "evaluate returns the error in production; stops next dev (S16)"],
  ["/stress/errors", "Developer mistakes", "Where errors surface and what the messages say"],
  ["/stress/errors/missing-component", "Missing component", "Render-time error with MDXRemote and onError"],
  ["/stress/errors/missing-component-escaped", "Missing component, escaped", "The same MDX with recma-mdx-escape-missing-components: the component renders nothing"],
  ["/stress/errors/frontmatter", "Invalid root frontmatter", "MDXRemote with onError and invalid YAML (onError renders since beta.19)"],
  ["/stress/footnotes", "Footnotes with JSX and expressions", "remark-gfm: a component, a scope value, exports and a function call in footnote definitions"],
  ["/stress/listing", "Two documents on one page", "SICF: repeated instance IDs, shared module-level options"],
] as const;

export default function Page() {
  return (
    <>
      <p className="kicker">Stress test · NMRC 3.1.0-beta.26 · App Router</p>
      <h1>Stress routes</h1>
      <section className="panel explain">
        Realistic content and common mistakes, to find where NMRC breaks or
        surprises. Each route shows probe cards; findings and proposals are in{" "}
        <code>STRESS-FINDINGS.md</code>, the plan in{" "}
        <code>STRESS-TEST-PLAN.md</code>.
      </section>
      <ul data-testid="stress-routes">
        {ROUTES.map(([href, title, description]) => (
          <li key={href}>
            <Link href={href}>{title}</Link> — {description}
          </li>
        ))}
      </ul>
    </>
  );
}
