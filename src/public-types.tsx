import type { MDXComponents, MDXContent, MDXProps, MDXModule, HydrateProps, HydrateResult, MDXClientProps } from "next-mdx-remote-client";
import type { MDXComponents as CSRComponents, SerializeResult } from "next-mdx-remote-client/csr";
import type { SerializeProps, SerializeOptions } from "next-mdx-remote-client/serialize";
import type { MDXComponents as RSCComponents, MDXRemoteProps, EvaluateOptions, EvaluateResult, ModuleNamespace, Modules, Sources, SourcesCompilation, SourceInstance } from "next-mdx-remote-client/rsc";
import { getSourceId, getSourceInstance, getSourceInstanceId, operateInComposedAst, operateOnlyInComposedAst } from "next-mdx-remote-client/rsc";
import { getFrontmatter } from "next-mdx-remote-client/utils";

export const components: MDXComponents = { motion: { p: () => <p>Hello world</p> } };
export const csrComponents: CSRComponents = components;
export const rscComponents: RSCComponents = components;
export const remoteProps: MDXRemoteProps = { source: "<motion.p />", components };
export const serializeOptions: SerializeOptions = { parseFrontmatter: true, enableModuleResolution: true, sourcesCompilation: "compile-once" };
export const serializeProps: SerializeProps = { source: "# Test", options: serializeOptions };
export const hydrateProps: HydrateProps = { compiledSource: "", components };
export const clientProps: MDXClientProps = hydrateProps;
export const title = getFrontmatter<{ title: string }>("---\ntitle: Test\n---\n# Test").frontmatter.title;
export type PublicTypes = [MDXContent, MDXProps, MDXModule, HydrateResult, SerializeResult, EvaluateResult];
export function register(result: EvaluateResult): Modules {
  const modules: Record<string, ModuleNamespace> = {};
  modules["https://example.com/partial.mdx"] = result.mod;
  return modules;
}
export const sources: Sources = { "https://example.com/partial.mdx": "# Partial" };
const noopTransformer = () => (_tree: { type: "root" }) => {};
export const evaluateOptions: EvaluateOptions = {
  modules: {},
  sources,
  mdxOptions: {
    remarkPlugins: [operateInComposedAst(noopTransformer), operateOnlyInComposedAst(noopTransformer)],
  },
};
export const documentId: string | undefined = getSourceId({ type: "root" });
export const compilation: SourcesCompilation = "compile-per-occurrence";
export const instanceOptions: EvaluateOptions = { sources, sourcesCompilation: compilation };
export const instance: SourceInstance | undefined = getSourceInstance({ type: "root" });
export const instanceId: string | undefined = getSourceInstanceId({ type: "root" });
export const parentInstance: string | undefined = instance?.parent?.instanceId;
