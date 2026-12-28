import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { evaluate } from "next-mdx-remote-client/rsc";
import { Check, CheckGroup, Outcome } from "../../checks/_components/check";

export const dynamic = "force-dynamic";

/** A native module that throws while it loads, with plain evaluate (no plugin). */
export default async function Page() {
  const baseUrl = `${pathToFileURL(join(process.cwd(), "content/stress/native/throws/")).href}article.mdx`;
  const result = await evaluate({
    source: `import value from "./broken.mjs";\n\nValue: {String(value)}`,
    options: { mdxOptions: { baseUrl } },
  });

  return (
    <>
      <p className="kicker">Stress · native module that throws while it loads</p>
      <section className="panel explain" data-testid="explain">
        <strong>Opening this page in <code>next dev</code> stops the development server</strong>{" "}
        (Turbopack and Webpack, finding S16). The production server survives:{" "}
        <code>evaluate</code> returns the error. The cause is a bug of Node.js 22 and
        later: React installs an <code>async_hooks</code> hook in development, and a
        module that throws while it loads makes that hook throw, which ends the process (
        <a href="https://github.com/nodejs/node/issues/67964">nodejs/node#67964</a>).
      </section>

      <CheckGroup
        id="stress-native-throws"
        title="Probes"
        description="Expected values are the observed behavior in production, see STRESS-FINDINGS.md."
      >
        <Check
          id="native-throws-on-load"
          title="Finding S16 · A native module that throws while it loads"
          tests="broken.mjs throws in its top-level code. In production, evaluate returns the error and the page renders. In next dev the same request stops the development server with exit code 1."
          setup={<code>{'import value from "./broken.mjs" · no registry, no plugin'}</code>}
          expected={["broken.mjs failed while loading"]}
        >
          <Outcome result={result} />
        </Check>
      </CheckGroup>
    </>
  );
}
