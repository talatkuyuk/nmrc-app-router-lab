import { evaluate } from "next-mdx-remote-client/rsc";
import recmaMdxShareReact from "recma-mdx-share-react";
import { FaGithub } from "react-icons/fa";
import { Check, CheckGroup, Outcome } from "../../checks/_components/check";

export const dynamic = "force-dynamic";

/**
 * A real component library, react-icons, imported by MDX without a registry.
 * Only this route imports react-icons natively, and only with the plugin:
 * Node.js caches the first load, also a failed one (finding S14).
 */
export default async function Page() {
  const withPlugin = await evaluate({
    source: `import { FaGithub } from "react-icons/fa";\n\nIcon: <FaGithub title="GitHub" />`,
    options: { mdxOptions: { baseUrl: "https://example.com/stress/third-party/article.mdx", recmaPlugins: [recmaMdxShareReact] } },
  });
  const registered = await evaluate({
    source: `import { FaGithub } from "react-icons/fa";\n\nRegistered: <FaGithub title="GitHub" />`,
    options: { modules: { "react-icons/fa": { FaGithub } }, disableNativeImportFallback: true },
  });

  return (
    <>
      <p className="kicker">Stress · third-party component library · react-icons</p>
      <section className="panel explain" data-testid="explain">
        <code>react-icons</code> creates a context when it is loaded, guarded by{" "}
        <code>React.createContext &amp;&amp;</code>. The React of Server Components has
        no <code>createContext</code>, so a bundled copy skips the context and renders.
      </section>

      <CheckGroup
        id="stress-third-party"
        title="Probes"
        description="Expected values are the observed behavior; a finding ID marks a break, see STRESS-FINDINGS.md."
      >
        <Check
          id="third-party-registered"
          title="Control · react-icons through modules"
          tests="The page imports FaGithub, so the bundler compiles react-icons with the React of Server Components, and registers it for MDX."
          setup={<code>{'import { FaGithub } from "react-icons/fa" · modules: { "react-icons/fa": { FaGithub } }'}</code>}
          expected={["Registered: GitHub"]}
        >
          <Outcome result={registered} />
        </Check>
        <Check
          id="third-party-share-react"
          title="S15 fixed · react-icons natively, with recma-mdx-share-react 1.0.1"
          tests="Since 1.0.1 the plugin leaves createContext undefined, as the React of Server Components does, so the feature check React.createContext && … skips the context and the icon renders with the React of the page. In 1.0.0 the plugin replaced it with a function that throws, and evaluate returned that error."
          setup={<code>{"no registry · recmaPlugins: [recmaMdxShareReact]"}</code>}
          expected={["Icon: GitHub"]}
        >
          <Outcome result={withPlugin} />
        </Check>
      </CheckGroup>
    </>
  );
}
