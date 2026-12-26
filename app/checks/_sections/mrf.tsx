import { evaluate, MDXRemote } from "next-mdx-remote-client/rsc";
import { format } from "date-fns";
import { components } from "@/components/mdx";
import { Check, CheckGroup, Outcome } from "../_components/check";

const DATE = 'format(new Date(2026, 0, 15), "PPP")';

export async function MrfChecks() {
  const exported = await evaluate({
    source: `export const version = "1.0";
export function calculate(n) { return n * 2; }

<Badge>Evaluated export</Badge>`,
    components,
    options: {
      modules: {},
      mdxOptions: {
        baseUrl: "https://example.com/content/partials/Exports.mdx",
      },
    },
  });
  if (exported.error) throw exported.error;

  const dynamicImport = await evaluate({
    source: `export const dates = await import("date-fns");

Dynamic: {dates.${DATE}}`,
    options: {
      modules: { "date-fns": { format } },
      disableNativeImportFallback: true,
    },
  });

  const missing = await evaluate({
    source: `import { format } from "date-fns";

{${DATE}}`,
    options: {
      modules: {},
      disableNativeImportFallback: true,
    },
  });

  const guard = await evaluate({
    source: "Unreachable",
    options: { disableNativeImportFallback: true },
  });

  return (
    <CheckGroup
      id="mrf"
      title="MRF · Module Resolution Feature"
      description={
        <>
          A <code>modules</code> registry of preloaded namespaces; supplying
          it, even empty, enables MRF.
        </>
      }
    >
      <Check
        id="exports"
        title="Named exports from a registered namespace"
        tests="A default component and named exports of an evaluated namespace are imported by another document (via MDXRemote)."
        setup={<code>{'modules: { ".../Exports.mdx": evaluated.mod }'}</code>}
        expected={["Evaluated export", "Version: 1.0", "Result: 10"]}
      >
        <MDXRemote
          source={`import Exported, { version, calculate } from "../partials/Exports.mdx";

<Exported />

Version: {version}

Result: {calculate(5)}`}
          options={{
            modules: {
              "https://example.com/content/partials/Exports.mdx": exported.mod,
            },
            disableNativeImportFallback: true,
            mdxOptions: {
              baseUrl: "https://example.com/content/articles/exports.mdx",
            },
          }}
        />
      </Check>
      <Check
        id="alias"
        title="Import alias does not collide with scope"
        tests="import { format as formatDate } resolves from the registry while the scope variable format stays untouched."
        setup={<code>{'modules: { "example-format": { format } }, scope: { format }'}</code>}
        expected={["Scope: scope format", "Import: value 42"]}
      >
        <MDXRemote
          source={`import { format as formatDate } from "example-format";

Scope: {format}

Import: {formatDate(42)}`}
          options={{
            modules: {
              "example-format": { format: (n: number) => `value ${n}` },
            },
            disableNativeImportFallback: true,
            scope: { format: "scope format" },
          }}
        />
      </Check>
      <Check
        id="dynamic-mrf"
        title="Dynamic import() reads the registry"
        tests="A top-level await import() is served from the registry in registry-only mode."
        setup={<code>{'export const dates = await import("date-fns") · disableNativeImportFallback: true'}</code>}
        expected={["Dynamic: January 15th, 2026"]}
      >
        <Outcome result={dynamicImport} />
      </Check>
      <Check
        id="missing-registration"
        title="Missing registration fails in registry-only mode"
        tests="With the fallback disabled, an unregistered package import is an error instead of a native import."
        setup={<code>{"modules: {} · disableNativeImportFallback: true"}</code>}
        expected={['[module resolution in mdx] Module "date-fns" is not registered']}
      >
        <Outcome result={missing} />
      </Check>
      <Check
        id="guard-fallback"
        title="Disabling the native fallback needs a registry"
        tests="disableNativeImportFallback without modules or sources is a configuration error: there is nothing to resolve imports from."
        setup={<code>{"{ disableNativeImportFallback: true }"}</code>}
        expected={[
          '[module resolution in mdx] The "disableNativeImportFallback" option requires the "modules" or "sources" option.',
        ]}
      >
        <Outcome result={guard} />
      </Check>
    </CheckGroup>
  );
}
