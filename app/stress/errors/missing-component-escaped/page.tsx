import { MDXRemote } from "next-mdx-remote-client/rsc";
import recmaMdxEscapeMissingComponents from "recma-mdx-escape-missing-components";
import { components } from "@/components/mdx";
import { CASES } from "../cases";

export const dynamic = "force-dynamic";

function ErrorPanel({ error }: { error: Error }) {
  return <code data-testid="on-error">onError: {error.message}</code>;
}

/**
 * The same MDX as /stress/errors/missing-component, which fails with
 * "Expected component `PricingTable` to be defined". The only difference is
 * recma-mdx-escape-missing-components: a component that is not provided gets
 * the default value `() => null`, so it renders nothing and the rest of the
 * document renders.
 */
export default function Page() {
  return (
    <>
      <p className="kicker">Stress · missing component · recma-mdx-escape-missing-components</p>
      <section className="panel explain" data-testid="explain">
        The same MDX as <a href="/stress/errors/missing-component">/stress/errors/missing-component</a>, with{" "}
        <code>recmaPlugins: [recmaMdxEscapeMissingComponents]</code>.{" "}
        <code>{"<PricingTable />"}</code> is still not provided; it renders
        nothing instead of failing.
      </section>
      <article data-testid="stress-missing-component-escaped">
        <MDXRemote
          source={CASES.missingComponent.source}
          options={{ mdxOptions: { recmaPlugins: [recmaMdxEscapeMissingComponents] } }}
          components={components}
          onError={ErrorPanel}
        />
      </article>
    </>
  );
}
