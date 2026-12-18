import { evaluate, type EvaluateOptions, type Modules } from "next-mdx-remote-client/rsc";

/**
 * One probe = one `evaluate()` call that imports exactly one module, so a
 * failing import cannot hide the outcome of another probe.
 */

export type TargetId = "builtin" | "npm" | "local" | "registry" | "localDependency";
export type Kind = "static" | "dynamic";
export type Location = "root" | "nested";

type Target = {
  label: string;
  specifier: string;
  binding: string;
  expression: string;
};

export const TARGETS: Record<TargetId, Target> = {
  builtin: {
    label: "Node.js built-in",
    specifier: "node:path",
    binding: "{ posix }",
    expression: 'posix.join("nmrc", "native")',
  },
  npm: {
    label: "npm package",
    specifier: "date-fns",
    binding: "{ format }",
    expression: 'format(new Date(2026, 0, 15), "yyyy-MM-dd")',
  },
  local: {
    label: "Local module",
    specifier: "./greeting.mjs",
    binding: "{ greet }",
    expression: 'greet("NMRC")',
  },
  registry: {
    label: "Preloaded registry",
    specifier: "@registry/greeting",
    binding: "{ greet }",
    expression: 'greet("NMRC")',
  },
  localDependency: {
    label: "Local module importing an npm package",
    specifier: "./published.mjs",
    binding: "{ published }",
    expression: "published(2026, 0, 15)",
  },
};

/** Targets of the per-mode matrix; `localDependency` has its own section. */
const MATRIX_TARGETS: TargetId[] = ["builtin", "npm", "local", "registry"];

/** Preloaded namespace for the `registry` target; bundled with the page. */
export const registry: Modules = {
  "@registry/greeting": {
    greet: (name: string) => `Hello, ${name} (registry)`,
  },
};

type Mode = {
  title: string;
  description: string;
  options: EvaluateOptions;
};

export const MODES = {
  mrf: {
    title: "MRF, native fallback enabled (default)",
    description:
      "enableModuleResolution + modules; unregistered specifiers fall back to a native import().",
    options: { enableModuleResolution: true, modules: registry },
  },
  "mrf-off": {
    title: "MRF, native fallback disabled",
    description:
      "nativeModuleImportFallback: false; only registered specifiers resolve.",
    options: {
      enableModuleResolution: true,
      modules: registry,
      nativeModuleImportFallback: false,
    },
  },
  scf: {
    title: "SCF without MRF",
    description:
      "enableSourceComposition only; every non-raw import is a native import().",
    options: { enableSourceComposition: true },
  },
  "scf-mrf": {
    title: "SCF with MRF, native fallback enabled",
    description: "Raw sources plus the preloaded registry; others fall back natively.",
    options: {
      enableSourceComposition: true,
      enableModuleResolution: true,
      modules: registry,
    },
  },
  "scf-mrf-off": {
    title: "SCF with MRF, native fallback disabled",
    description: "Nested raw sources may import only registered specifiers.",
    options: {
      enableSourceComposition: true,
      enableModuleResolution: true,
      modules: registry,
      nativeModuleImportFallback: false,
    },
  },
  sicf: {
    title: "SICF without MRF",
    description:
      "enableSourceInstanceComposition only; every non-raw import is a native import().",
    options: { enableSourceInstanceComposition: true },
  },
  "sicf-mrf": {
    title: "SICF with MRF, native fallback enabled",
    description: "Raw source instances plus the preloaded registry; others fall back natively.",
    options: {
      enableSourceInstanceComposition: true,
      enableModuleResolution: true,
      modules: registry,
    },
  },
  "sicf-mrf-off": {
    title: "SICF with MRF, native fallback disabled",
    description: "Nested raw source instances may import only registered specifiers.",
    options: {
      enableSourceInstanceComposition: true,
      enableModuleResolution: true,
      modules: registry,
      nativeModuleImportFallback: false,
    },
  },
} satisfies Record<string, Mode>;

export type ModeId = keyof typeof MODES;

export type Probe = {
  id: string;
  mode: ModeId;
  target: TargetId;
  kind: Kind;
  location: Location;
};

export type Outcome =
  | { ok: true; content: React.JSX.Element }
  | { ok: false; error: string };

/** Every meaningful combination for a mode, in a stable order. */
export function probesFor(mode: ModeId): Probe[] {
  const options: EvaluateOptions = MODES[mode].options;
  const hasRegistry = options.enableModuleResolution === true;
  const composes =
    options.enableSourceComposition === true ||
    options.enableSourceInstanceComposition === true;
  const probes: Probe[] = [];
  for (const target of MATRIX_TARGETS) {
    if (target === "registry" && !hasRegistry) continue;
    for (const kind of ["static", "dynamic"] as const) {
      for (const location of composes ? (["root", "nested"] as const) : (["root"] as const)) {
        probes.push({ id: `${mode}/${target}/${kind}/${location}`, mode, target, kind, location });
      }
    }
  }
  return probes;
}

/** MDX that imports the target and renders one expression. */
export function probeSource(target: TargetId, kind: Kind): string {
  const { specifier, binding, expression } = TARGETS[target];
  return kind === "static"
    ? `import ${binding} from "${specifier}";\n\n{${expression}}`
    : `export const loaded = await import("${specifier}");\n\n{loaded.${expression}}`;
}

/**
 * Runs a probe. `directory` is the file URL directory used as the base for
 * the root document and the nested raw source key, so `./greeting.mjs`
 * resolves to `<directory>greeting.mjs` in both.
 */
export async function runProbe(probe: Probe, directory: string): Promise<Outcome> {
  const body = probeSource(probe.target, probe.kind);
  const nested = probe.location === "nested";
  const result = await evaluate({
    source: nested ? 'import Child from "./Child.mdx";\n\n<Child />' : body,
    options: {
      ...MODES[probe.mode].options,
      ...(nested && { sources: { [`${directory}Child.mdx`]: body } }),
      mdxOptions: { baseUrl: `${directory}article.mdx` },
    },
  });
  return outcomeOf(result);
}

export function outcomeOf(result: { content: React.JSX.Element; error?: Error }): Outcome {
  return result.error
    ? { ok: false, error: result.error.message }
    : { ok: true, content: result.content };
}
