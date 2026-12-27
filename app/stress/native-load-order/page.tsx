import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { evaluate } from "next-mdx-remote-client/rsc";
import recmaMdxShareReact from "recma-mdx-share-react";
import { Check, CheckGroup, Outcome } from "../../checks/_components/check";

export const dynamic = "force-dynamic";

/**
 * Node.js loads a module once per process, and recma-mdx-share-react decides
 * its React when it is loaded. a.mjs and b.mjs are imported only here, in a
 * fixed order, so the first request decides the result for the process.
 */
export default async function Page() {
  const baseUrl = `${pathToFileURL(join(process.cwd(), "content/stress/native/order/")).href}article.mdx`;
  const source = (name: string, label: string) =>
    `import { whichReact } from "./${name}.mjs";\n\n${label}: {whichReact()}`;
  const plain = { mdxOptions: { baseUrl } };
  const shared = { mdxOptions: { baseUrl, recmaPlugins: [recmaMdxShareReact] } };

  // Sequential on purpose: the first import of each module decides its React.
  const aPlain = await evaluate({ source: source("a", "a.mjs without the plugin"), options: plain });
  const aShared = await evaluate({ source: source("a", "a.mjs with the plugin"), options: shared });
  const bShared = await evaluate({ source: source("b", "b.mjs with the plugin"), options: shared });
  const bPlain = await evaluate({ source: source("b", "b.mjs without the plugin"), options: plain });

  return (
    <>
      <p className="kicker">Stress · recma-mdx-share-react · load order of native modules</p>
      <section className="panel explain" data-testid="explain">
        Two documents import the same local module, one with{" "}
        <code>recma-mdx-share-react</code> and one without. The module reports
        which React copy it got. Node.js keeps the module of the first import,
        so the second document gets the React that the first one decided.
      </section>

      <CheckGroup
        id="stress-native-load-order"
        title="Probes"
        description="Expected values are the observed behavior; a finding ID marks a break, see STRESS-FINDINGS.md."
      >
        <Check
          id="load-order-plain-first"
          title="Control · a.mjs, first import without the plugin"
          tests="Without the plugin, Node.js resolves react from node_modules."
          setup={<code>{'import { whichReact } from "./a.mjs" · no recmaPlugins'}</code>}
          expected={["a.mjs without the plugin: node_modules React"]}
        >
          <Outcome result={aPlain} />
        </Check>
        <Check
          id="load-order-plugin-second"
          title="Finding S14 · a.mjs, later import with the plugin keeps node_modules React"
          tests="The plugin cannot change a module that is already loaded: a component in a.mjs would still fail with a null dispatcher."
          setup={<code>{"recmaPlugins: [recmaMdxShareReact] · after the import without the plugin"}</code>}
          expected={["a.mjs with the plugin: node_modules React"]}
        >
          <Outcome result={aShared} />
        </Check>
        <Check
          id="load-order-plugin-first"
          title="Control · b.mjs, first import with the plugin"
          tests="With the plugin, the react import of b.mjs resolves to the React of the page."
          setup={<code>{'import { whichReact } from "./b.mjs" · recmaPlugins: [recmaMdxShareReact]'}</code>}
          expected={["b.mjs with the plugin: page React"]}
        >
          <Outcome result={bShared} />
        </Check>
        <Check
          id="load-order-plain-second"
          title="Finding S14 · b.mjs, later import without the plugin gets the page React too"
          tests="A document without the plugin gets the module that the plugin loaded: its behavior depends on which document was rendered first in the process."
          setup={<code>{"no recmaPlugins · after the import with the plugin"}</code>}
          expected={["b.mjs without the plugin: page React"]}
        >
          <Outcome result={bPlain} />
        </Check>
      </CheckGroup>
    </>
  );
}
