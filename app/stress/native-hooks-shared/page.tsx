import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { evaluate } from "next-mdx-remote-client/rsc";
import recmaMdxShareReact from "recma-mdx-share-react";

export const dynamic = "force-dynamic";

/**
 * The same MDX as /stress/native-hooks, which fails with
 * "Cannot read properties of null (reading 'useId')". The only difference is
 * recma-mdx-share-react: the "react" import of badges.mjs resolves to the React
 * that renders the page, so useId() works.
 *
 * share/badges.mjs is a copy of badges.mjs: Node.js loads a module once per
 * process, so a file that is also imported without the plugin could keep the
 * other React (finding S14).
 */
export default async function Page() {
  const baseUrl = `${pathToFileURL(join(process.cwd(), "content/stress/native/share/")).href}article.mdx`;
  const result = await evaluate({
    source: `import { IdBadge } from "./badges.mjs";

Native with a hook: <IdBadge>id badge</IdBadge>`,
    options: { modules: {}, mdxOptions: { baseUrl, recmaPlugins: [recmaMdxShareReact] } },
  });

  return (
    <>
      <p className="kicker">Stress · native component module with a hook · recma-mdx-share-react</p>
      <section className="panel explain" data-testid="explain">
        The same MDX as <a href="/stress/native-hooks">/stress/native-hooks</a>, with{" "}
        <code>recmaPlugins: [recmaMdxShareReact]</code>. <code>IdBadge</code>{" "}
        gets the React of the page, so <code>useId()</code> returns an ID
        instead of failing.
      </section>
      <article data-testid="stress-native-hooks-shared">
        {result.error ? <code data-testid="error">{result.error.message}</code> : result.content}
      </article>
    </>
  );
}
