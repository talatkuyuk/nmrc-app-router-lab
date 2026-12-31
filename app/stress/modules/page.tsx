import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { evaluate } from "next-mdx-remote-client/rsc";
import { format } from "date-fns";
import { components } from "@/components/mdx";
import * as counter from "@/components/stress/counter";
import * as stats from "@/components/stress/stats";
import * as badge from "@/components/stress/badge";
import { Check, CheckGroup, Outcome } from "../../checks/_components/check";

export const dynamic = "force-dynamic";

const DATE = 'format(new Date(2026, 0, 15), "PPP")';

export default async function Page() {
  // A real file URL, so relative imports can load local files natively.
  const baseUrl = `${pathToFileURL(join(process.cwd(), "content/stress/native/")).href}article.mdx`;

  const clientComponent = await evaluate({
    source: `import { Counter } from "@/components/counter";

<Counter start={2} />`,
    components,
    options: { modules: { "@/components/counter": counter }, disableNativeImports: true },
  });

  const serverComponent = await evaluate({
    source: `import { Stats } from "@/components/stats";

Repository: <Stats repo="acme/cli" />`,
    components,
    options: { modules: { "@/components/stats": stats }, disableNativeImports: true },
  });

  const hookComponent = await evaluate({
    source: `import Badge, { Pill } from "@/components/badge";

Default: <Badge>default badge</Badge> · named: <Pill>named pill</Pill>`,
    options: { modules: { "@/components/badge": badge }, disableNativeImports: true },
  });

  const notANamespace = await evaluate({
    source: `import { Plain } from "@/components/plain";

<Plain />`,
    options: { modules: { "@/components/plain": stats.Plain }, disableNativeImports: true },
  });

  const missingDefaultRegistry = await evaluate({
    source: `import Plain from "@/components/plain";

<Plain />`,
    options: { modules: { "@/components/plain": { Plain: stats.Plain } }, disableNativeImports: true },
  });

  const subpathRegistryOnly = await evaluate({
    source: `import { format } from "date-fns";
import { de } from "date-fns/locale";

{format(new Date(2026, 0, 15), "PPP", { locale: de })}`,
    options: { modules: { "date-fns": { format } }, disableNativeImports: true },
  });

  const subpathWithFallback = await evaluate({
    source: `import { format } from "date-fns";
import { de } from "date-fns/locale";

German: {format(new Date(2026, 0, 15), "PPP", { locale: de })}`,
    options: { modules: { "date-fns": { format } } },
  });

  const missingBinding = await evaluate({
    source: `import { format, formatDistance } from "date-fns";

{${DATE}}`,
    options: { modules: { "date-fns": { format } }, disableNativeImports: true },
  });

  const misspelledNative = await evaluate({
    source: `import { greet, gret } from "./badges.mjs";

Correct: {greet("Ada")} · misspelled: {typeof gret}`,
    options: { modules: {}, mdxOptions: { baseUrl } },
  });

  const missingDefault = await evaluate({
    source: `import Badges from "./badges.mjs";

No default export, and the name is not used.`,
    options: { modules: {}, mdxOptions: { baseUrl } },
  });

  const namespaceNative = await evaluate({
    source: `import * as badges from "./badges.mjs";

Namespace: {badges.greet("Ada")} · misspelled: {typeof badges.gret}`,
    options: { modules: {}, mdxOptions: { baseUrl } },
  });

  const nativeElements = await evaluate({
    source: `import { StaticBadge } from "./badges.mjs";

Native: <StaticBadge>native badge</StaticBadge>`,
    options: { modules: {}, mdxOptions: { baseUrl } },
  });

  return (
    <>
      <p className="kicker">Stress · module resolution · MRF</p>
      <section className="panel explain" data-testid="explain">
        Components and packages that a site passes to MDX through{" "}
        <code>modules</code>, and the mistakes a developer makes with them: a
        Client Component, an async Server Component, a component registered
        without its namespace, a package subpath, a missing binding, and local
        modules loaded with a native <code>import()</code>.
      </section>

      <CheckGroup
        id="stress-modules"
        title="Probes"
        description="Expected values are the observed behavior; a finding ID marks a break, see STRESS-FINDINGS.md."
      >
        <Check
          id="modules-client-component"
          title="A Client Component through modules"
          tests="The page registers the namespace of a 'use client' module. MDX renders the Client Component on the server and it hydrates: with JavaScript, a click increments the counter."
          setup={<code>{'import * as counter from "@/components/stress/counter" · modules: { "@/components/counter": counter }'}</code>}
          expected={["Clicked 2 times"]}
        >
          <Outcome result={clientComponent} />
        </Check>
        <Check
          id="modules-server-component"
          title="An async Server Component through modules"
          tests="An async component that awaits data renders inside MDX like in any Server Component tree."
          setup={<code>{'modules: { "@/components/stats": stats } · <Stats repo="acme/cli" />'}</code>}
          expected={["Repository: acme/cli: 1234 stars"]}
        >
          <Outcome result={serverComponent} />
        </Check>
        <Check
          id="modules-hook-component"
          title="A component that imports react and calls useId(), default and named"
          tests="badge.tsx is a normal TSX module: it imports useId from react. Registered as a namespace, it is bundled with the app, so the hook runs on the renderer's React copy. Both the default and the named import resolve from the namespace. Compare /stress/native-hooks (Finding S13), where the same hook in a natively imported module fails."
          setup={<code>{'import * as badge from "@/components/stress/badge" · modules: { "@/components/badge": badge } · import Badge, { Pill }'}</code>}
          expected={["Default: default badge · named: named pill"]}
        >
          <Outcome result={hookComponent} />
        </Check>
        <Check
          id="modules-not-a-namespace"
          title="A component registered without its namespace"
          tests="A common mistake: modules maps the specifier to the component function instead of { Plain }. The error names the specifier and says how to register the module (beta.26), for a default and for a named import (beta.27)."
          setup={<code>{'modules: { "@/components/plain": Plain }'}</code>}
          expected={['[module resolution in mdx] Expected a preloaded namespace for "@/components/plain". Import it with "import * as X", or register { default: X } for a default import, { X } for a named import.']}
        >
          <Outcome result={notANamespace} />
        </Check>
        <Check
          id="modules-missing-default-registry"
          title="A missing default export in the registry"
          tests="The registry has the named export only; the document uses a default import. Since beta.26 the error says how to register a default export."
          setup={<code>{'modules: { "@/components/plain": { Plain } } · import Plain from "@/components/plain"'}</code>}
          expected={['[module resolution in mdx] "default" is not registered for module "@/components/plain". If you imported it with "import X", use "import * as X", or register { default: X }.']}
        >
          <Outcome result={missingDefaultRegistry} />
        </Check>
        <Check
          id="modules-subpath-registry-only"
          title="A package subpath is a separate key"
          tests="Only date-fns is registered. date-fns/locale is another specifier, so with the fallback disabled it is an error."
          setup={<code>{'modules: { "date-fns": { format } } · import { de } from "date-fns/locale" · disableNativeImports: true'}</code>}
          expected={['[module resolution in mdx] Module "date-fns/locale" is not registered']}
        >
          <Outcome result={subpathRegistryOnly} />
        </Check>
        <Check
          id="modules-subpath-fallback"
          title="S6 (documented) · With the default fallback the subpath loads natively, silently"
          tests="The same document with the default fallback: date-fns/locale is loaded with a native import() from node_modules. It works here, but nothing tells the developer that the import bypassed the registry; in standalone output an untraced package is missing at run time."
          setup={<code>{'modules: { "date-fns": { format } } · fallback enabled (default)'}</code>}
          expected={["German: 15. Januar 2026"]}
        >
          <Outcome result={subpathWithFallback} />
        </Check>
        <Check
          id="modules-missing-binding"
          title="A missing named binding in the registry"
          tests="The registry provides format only; the document also imports formatDistance, without using it."
          setup={<code>{'modules: { "date-fns": { format } } · import { format, formatDistance }'}</code>}
          expected={['[module resolution in mdx] "formatDistance" is not registered for module "date-fns"']}
        >
          <Outcome result={missingBinding} />
        </Check>
        <Check
          id="modules-misspelled-native"
          title="S7 fixed (beta.21) · A misspelled binding from a native module is an error"
          tests="With modules or sources, NMRC checks the names imported from a native module, as JavaScript does: import { gret } is an error (beta.19: gret was undefined)."
          setup={<code>{'import { greet, gret } from "./badges.mjs" · modules: {} · file: baseUrl'}</code>}
          expected={['[module resolution in mdx] Module "file:///', '/content/stress/native/badges.mjs" has no export named "gret"']}
        >
          <Outcome result={misspelledNative} />
        </Check>
        <Check
          id="modules-missing-default-native"
          title="S7 · A missing default export of a native module is an error, even if unused"
          tests="badges.mjs has only named exports. The default import is an error although the document never uses the name."
          setup={<code>{'import Badges from "./badges.mjs" · modules: {} · Badges not used'}</code>}
          expected={['/content/stress/native/badges.mjs" has no default export']}
        >
          <Outcome result={missingDefault} />
        </Check>
        <Check
          id="modules-namespace-native"
          title="S7 · A namespace import of a native module is not checked"
          tests="import * as badges is not checked (as documented): a misspelled member is undefined, as in JavaScript."
          setup={<code>{'import * as badges from "./badges.mjs" · {typeof badges.gret}'}</code>}
          expected={["Namespace: Hello, Ada · misspelled: undefined"]}
        >
          <Outcome result={namespaceNative} />
        </Check>
        <Check
          id="modules-native-elements"
          title="A native component module that imports react"
          tests="badges.mjs imports react itself, which Node.js resolves outside the bundle. A component without hooks renders: elements are plain objects with a shared symbol."
          setup={<code>{'import { StaticBadge } from "./badges.mjs"'}</code>}
          expected={["Native: native badge"]}
        >
          <Outcome result={nativeElements} />
        </Check>
      </CheckGroup>
    </>
  );
}
