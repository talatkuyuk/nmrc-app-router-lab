import { MDXRemote } from "next-mdx-remote-client/rsc";
import { components } from "@/components/mdx";
import { CASES } from "../cases";

export const dynamic = "force-dynamic";

function ErrorPanel({ error }: { error: Error }) {
  return <code data-testid="on-error">onError: {error.message}</code>;
}

/** MDXRemote with onError; the missing component fails at render time. */
export default function Page() {
  return (
    <>
      <p className="kicker">Stress · missing component · render-time error</p>
      <article data-testid="stress-missing-component">
        <MDXRemote {...CASES.missingComponent} components={components} onError={ErrorPanel} />
      </article>
    </>
  );
}
