import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { evaluate } from "next-mdx-remote-client/rsc";
import recmaMdxImportReact from "recma-mdx-import-react";
import recmaMdxShareReact from "recma-mdx-share-react";
import { Check, CheckGroup, Outcome } from "../../checks/_components/check";

export const dynamic = "force-dynamic";

/**
 * Two fixes for finding S13. recma-mdx-import-react passes the React instance
 * that renders the MDX to default-imported local components as
 * `runtimeProps.React`. recma-mdx-share-react makes the ordinary
 * `import "react"` of natively imported modules resolve to that instance.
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

  // recma-mdx-share-react: share/badges.mjs is a copy of badges.mjs with a default export.
  // Node.js loads a module once per process, so it must not be imported without the plugin.
  const shareDirectory = join(process.cwd(), "content/stress/native/share/");
  const shareBase = `${pathToFileURL(shareDirectory).href}article.mdx`;
  const shareOptions = { baseUrl: shareBase, recmaPlugins: [recmaMdxShareReact] };
  const partialSources = {
    [new URL("./Partial.mdx", shareBase).href]: await readFile(join(shareDirectory, "Partial.mdx"), "utf8"),
  };
  const [shareNamed, shareDefault, shareScf, shareSicf] = await Promise.all([
    evaluate({
      source: `import { IdBadge } from "./badges.mjs";\n\nNamed import: <IdBadge>named badge</IdBadge>`,
      options: { mdxOptions: shareOptions },
    }),
    evaluate({
      source: `import IdBadge from "./badges.mjs";\n\nDefault import: <IdBadge>default badge</IdBadge>`,
      options: { modules: {}, mdxOptions: shareOptions },
    }),
    evaluate({
      source: `import Partial from "./Partial.mdx";\n\n<Partial />`,
      options: { sources: partialSources, mdxOptions: shareOptions },
    }),
    evaluate({
      source: `import Partial from "./Partial.mdx";\n\n<Partial />\n\n<Partial />`,
      options: { sources: partialSources, sourcesCompilation: "compile-per-occurrence", mdxOptions: shareOptions },
    }),
  ]);

  return (
    <>
      <p className="kicker">Stress · native component module with a hook · recma-mdx-import-react and recma-mdx-share-react</p>
      <section className="panel explain" data-testid="explain">
        The same situation as <a href="/stress/native-hooks">/stress/native-hooks</a>:
        a local module loaded with a native <code>import()</code> calls{" "}
        <code>useId()</code>. Here <code>runtime-badge.mjs</code> is written for{" "}
        <code>recma-mdx-import-react</code>: it takes <code>React</code> from{" "}
        <code>props.runtimeProps</code>, which the plugin adds to every
        default-imported local component (<code>.js</code>, <code>.mjs</code>,{" "}
        <code>.cjs</code>, <code>.jsx</code>). With{" "}
        <code>recma-mdx-share-react</code>, the unchanged <code>IdBadge</code>{" "}
        (<code>import {"{ useId }"} from &quot;react&quot;</code>) gets the React of the page.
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
        <Check
          id="native-share-react-named"
          title="S13 fix · recma-mdx-share-react, named import, no registry"
          tests="share/badges.mjs imports useId from react, unchanged from badges.mjs. The plugin's module hook answers its react import with the React of the page."
          setup={<code>{'import { IdBadge } from "./badges.mjs" · recmaPlugins: [recmaMdxShareReact]'}</code>}
          expected={["Named import: named badge"]}
        >
          <Outcome result={shareNamed} />
        </Check>
        <Check
          id="native-share-react-default"
          title="S13 fix · recma-mdx-share-react, default import, MRF"
          tests="The same component as a default import, with modules: {} (MRF, native fallback)."
          setup={<code>{'import IdBadge from "./badges.mjs" · modules: {} · recmaPlugins: [recmaMdxShareReact]'}</code>}
          expected={["Default import: default badge"]}
        >
          <Outcome result={shareDefault} />
        </Check>
        <Check
          id="native-share-react-scf"
          title="S13 fix · recma-mdx-share-react, native import in a partial (SCF)"
          tests="The partial Partial.mdx imports the component; NMRC compiles the partial with the same recmaPlugins."
          setup={<code>{'sources: { …/share/Partial.mdx } · Partial imports { IdBadge } from "./badges.mjs"'}</code>}
          expected={["From the partial: partial badge"]}
        >
          <Outcome result={shareScf} />
        </Check>
        <Check
          id="native-share-react-sicf"
          title="S13 fix · recma-mdx-share-react, two instances of the partial (SICF)"
          tests="compile-per-occurrence: each use of the partial is compiled separately; both badges render with their own useId() value."
          setup={<code>{'sourcesCompilation: "compile-per-occurrence" · <Partial /> twice'}</code>}
          expected={["From the partial: partial badge"]}
        >
          <Outcome result={shareSicf} />
        </Check>
      </CheckGroup>
    </>
  );
}
