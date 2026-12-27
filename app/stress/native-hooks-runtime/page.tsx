import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { evaluate } from "next-mdx-remote-client/rsc";
import recmaMdxImportReact from "recma-mdx-import-react";
import { Check, CheckGroup, Outcome } from "../../checks/_components/check";

export const dynamic = "force-dynamic";

/**
 * The fix for finding S13: recma-mdx-import-react passes the React instance
 * that renders the MDX to default-imported local components as
 * `runtimeProps.React`, and the component calls its hooks on it.
 */
export default async function Page() {
  const baseUrl = `${pathToFileURL(join(process.cwd(), "content/stress/native/")).href}article.mdx`;
  const source = `import RuntimeIdBadge from "./runtime-badge.mjs";

With the plugin: <RuntimeIdBadge>runtime badge</RuntimeIdBadge>`;

  const [plain, withRegistry] = await Promise.all(
    [undefined, {}].map((modules) =>
      evaluate({ source, options: { modules, mdxOptions: { baseUrl, recmaPlugins: [recmaMdxImportReact] } } }),
    ),
  );

  return (
    <>
      <p className="kicker">Stress · native component module with a hook · recma-mdx-import-react</p>
      <section className="panel explain" data-testid="explain">
        The same situation as <a href="/stress/native-hooks">/stress/native-hooks</a>:
        a local module loaded with a native <code>import()</code> calls{" "}
        <code>useId()</code>. Here <code>runtime-badge.mjs</code> is written for{" "}
        <code>recma-mdx-import-react</code>: it takes <code>React</code> from{" "}
        <code>props.runtimeProps</code>, which the plugin adds to every
        default-imported local component (<code>.js</code>, <code>.mjs</code>,{" "}
        <code>.cjs</code>, <code>.jsx</code>).
      </section>

      <CheckGroup
        id="stress-native-hooks-runtime"
        title="Probes"
        description="Expected values are the observed behavior, see STRESS-FINDINGS.md (S13)."
      >
        <Check
          id="native-runtime-react-plain"
          title="S13 fix · The hook runs on the renderer's React (no registry)"
          tests="recmaPlugins: [recmaMdxImportReact]; the component calls runtimeProps.React.useId(). It renders instead of failing with a null dispatcher."
          setup={<code>{'import RuntimeIdBadge from "./runtime-badge.mjs" · recmaPlugins: [recmaMdxImportReact]'}</code>}
          expected={["With the plugin: runtime badge"]}
        >
          <Outcome result={plain} />
        </Check>
        <Check
          id="native-runtime-react-mrf"
          title="S13 fix · The plugin is compatible with MRF"
          tests="The same document with modules: {} (MRF, native fallback): NMRC's compiler checks accept the plugin's changes and the component renders."
          setup={<code>{"modules: {} · recmaPlugins: [recmaMdxImportReact]"}</code>}
          expected={["With the plugin: runtime badge"]}
        >
          <Outcome result={withRegistry} />
        </Check>
      </CheckGroup>
    </>
  );
}
