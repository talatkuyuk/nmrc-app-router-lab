import { MDXRemote } from "next-mdx-remote-client/rsc";
import { components } from "@/components/mdx";
import { CASES } from "../cases";

export const dynamic = "force-dynamic";

function ErrorPanel({ error }: { error: Error }) {
  return <code data-testid="on-error">onError: {error.message}</code>;
}

/** MDXRemote with onError; since beta.19 the invalid root frontmatter reaches onError (beta.18: 500). */
export default function Page() {
  return (
    <>
      <p className="kicker">Stress · invalid root frontmatter with onError</p>
      <article data-testid="stress-frontmatter">
        <MDXRemote {...CASES.yamlInRoot} components={components} onError={ErrorPanel} />
      </article>
    </>
  );
}
