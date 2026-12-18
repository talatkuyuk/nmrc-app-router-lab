import { serialize } from "next-mdx-remote-client/serialize";
import { Check, CheckGroup } from "../_components/check";
import { CsrArticle } from "./csr-client";

export async function CsrChecks() {
  const result = await serialize({
    source: `import { format } from "date-fns";
import { Shout } from "@/shout";

CSR: <Shout>{format(new Date(2026, 0, 15), "PPP")}</Shout>`,
    options: {
      enableModuleResolution: true,
      mdxOptions: { baseUrl: "https://example.com/content/checks/csr.mdx" },
    },
  });
  if ("error" in result) throw new Error(result.error.message);

  const { compiledSource, frontmatter, scope } = result;

  return (
    <CheckGroup
      id="csr"
      title="CSR · serialize + MDXClient"
      description={
        <>
          MRF is enabled at <code>serialize</code> time; the{" "}
          <code>modules</code> registry is supplied to <code>MDXClient</code> in
          a Client Component when the compiled MDX runs.
        </>
      }
    >
      <Check
        id="csr-mrf"
        title="Client-side module resolution"
        tests="Serialized MDX imports a package and a bare alias; MDXClient resolves both from the client registry, on the server render and after hydration."
        setup={
          <code>
            {'serialize({ enableModuleResolution: true }) → <MDXClient modules={{ "date-fns", "@/shout" }} />'}
          </code>
        }
        expected={["CSR: January 15th, 2026!"]}
      >
        <CsrArticle
          compiledSource={compiledSource}
          frontmatter={frontmatter}
          scope={scope}
        />
      </Check>
    </CheckGroup>
  );
}
