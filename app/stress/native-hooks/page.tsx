import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { evaluate } from "next-mdx-remote-client/rsc";

export const dynamic = "force-dynamic";

/**
 * A native component module that calls a React hook. Its "react" import is
 * resolved by Node.js, outside the copy that renders the page. If it breaks,
 * the error reaches ./error.tsx at render time.
 */
export default async function Page() {
  const baseUrl = `${pathToFileURL(join(process.cwd(), "content/stress/native/")).href}article.mdx`;
  const result = await evaluate({
    source: `import { IdBadge } from "./badges.mjs";

Native with a hook: <IdBadge>id badge</IdBadge>`,
    options: { modules: {}, mdxOptions: { baseUrl } },
  });

  return (
    <>
      <p className="kicker">Stress · native component module with a hook · MRF</p>
      <section className="panel explain" data-testid="explain">
        <code>badges.mjs</code> is loaded with a native <code>import()</code>{" "}
        and its <code>IdBadge</code> calls <code>useId()</code> from the{" "}
        <code>react</code> package that Node.js resolves.
      </section>
      <article data-testid="stress-native-hooks">
        {result.error ? <code data-testid="error">{result.error.message}</code> : result.content}
      </article>
    </>
  );
}
