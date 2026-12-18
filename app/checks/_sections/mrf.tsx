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
      enableModuleResolution: true,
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
      enableModuleResolution: true,
      modules: { "date-fns": { format } },
      nativeModuleImportFallback: false,
    },
  });

  const missing = await evaluate({
    source: `import { format } from "date-fns";

{${DATE}}`,
    options: {
      enableModuleResolution: true,
      modules: {},
      nativeModuleImportFallback: false,
    },
  });

  const guard = await evaluate({
    source: "Unreachable",
    options: { modules: {} },
  });

  return (
    <CheckGroup
      id="mrf"
      title="MRF · Module Resolution Feature"
      description={
        <>
          <code>enableModuleResolution: true</code> with a <code>modules</code>{" "}
          registry of preloaded namespaces.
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
            enableModuleResolution: true,
            modules: {
              "https://example.com/content/partials/Exports.mdx": exported.mod,
            },
            nativeModuleImportFallback: false,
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
            enableModuleResolution: true,
            modules: {
              "example-format": { format: (n: number) => `value ${n}` },
            },
            nativeModuleImportFallback: false,
            scope: { format: "scope format" },
          }}
        />
      </Check>
      <Check
        id="dynamic-mrf"
        title="Dynamic import() reads the registry"
        tests="A top-level await import() is served from the registry in registry-only mode."
        setup={<code>{'export const dates = await import("date-fns") · nativeModuleImportFallback: false'}</code>}
        expected={["Dynamic: January 15th, 2026"]}
      >
        <Outcome result={dynamicImport} />
      </Check>
      <Check
        id="missing-registration"
        title="Missing registration fails in registry-only mode"
        tests="With the fallback disabled, an unregistered package import is an error instead of a native import."
        setup={<code>{"modules: {} · nativeModuleImportFallback: false"}</code>}
        expected={['[module resolution in mdx] Module "date-fns" is not registered']}
      >
        <Outcome result={missing} />
      </Check>
      <Check
        id="guard-modules"
        title="modules without its flag is a configuration error"
        tests="Supplying a registry does not enable MRF, even when it is empty."
        setup={<code>{"{ modules: {} }"}</code>}
        expected={[
          '[module resolution in mdx] The "modules" option requires "enableModuleResolution" to be enabled.',
        ]}
      >
        <Outcome result={guard} />
      </Check>
    </CheckGroup>
  );
}
