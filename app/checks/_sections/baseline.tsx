import type { ReactNode } from "react";
import { evaluate } from "next-mdx-remote-client/rsc";
import rehypeSlug from "rehype-slug";
import { components } from "@/components/mdx";
import { Check, CheckGroup } from "../_components/check";

function OverrideBadge({ children }: { children: ReactNode }) {
  return <span data-testid="override-badge">{children}</span>;
}

export async function BaselineChecks() {
  const standard = await evaluate({
    source: "<Badge>Standard RSC</Badge>\n\n## Bound heading",
    components,
    options: { mdxOptions: { rehypePlugins: [rehypeSlug] } },
  });
  if (standard.error) throw standard.error;
  const Content = standard.mod.default!;

  return (
    <CheckGroup
      id="baseline"
      title="Baseline · no modules or sources"
      description="Standard RSC evaluation, without MRF, SCF or CAST."
    >
      <Check
        id="standard"
        title="Provider components are bound"
        tests="The component mapping passed to evaluate() styles Badge (purple) and h2 (dark green)."
        setup={<code>evaluate({"{ components }"}) · no registries</code>}
        expected={["Standard RSC", "Bound heading"]}
      >
        <Content />
      </Check>
      <Check
        id="override"
        title="Explicit component override"
        tests="Passing components to the compiled default export replaces Badge only; h2 keeps the provider style."
        setup={<code>{"<Content components={{ Badge: OverrideBadge }} />"}</code>}
        expected={["Standard RSC", "Bound heading"]}
      >
        <Content components={{ Badge: OverrideBadge }} />
      </Check>
    </CheckGroup>
  );
}
