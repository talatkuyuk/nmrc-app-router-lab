import { evaluate, getSourceInstance } from "next-mdx-remote-client/rsc";
import { Check, CheckGroup, Outcome } from "../_components/check";

const BASE = "https://example.com/content/checks/";
const NOTE = "## Note\n\nNote body.";

type MdastNode = { type: string; value?: string; children?: MdastNode[] };

function textOf(node: MdastNode): string {
  return (node.children ?? []).map((child) => child.value ?? textOf(child)).join("");
}

/**
 * An ordinary remark plugin (no CAST) that records the source instance of
 * every compiled document: `<first heading>: <instanceId> (parent: …)`.
 * It also checks that the tree and its VFile report the same instance.
 */
function remarkCollectInstances(log: string[]) {
  return (tree: MdastNode & { children: MdastNode[] }, file: object) => {
    const instance = getSourceInstance(file as Parameters<typeof getSourceInstance>[0]);
    const heading = tree.children.find((node) => node.type === "heading");
    const name = heading ? textOf(heading) : "(no heading)";
    const where = instance
      ? `${instance.instanceId} (parent: ${instance.parent?.instanceId ?? "root"})`
      : "no instance";
    const agrees =
      getSourceInstance(tree as Parameters<typeof getSourceInstance>[0]) === instance;
    log.push(`${name}: ${where}${agrees ? "" : " (node and file disagree)"}`);
  };
}

/** Evaluates with SICF only (no MRF, no CAST) and collects the instances. */
async function evaluateSicf(source: string, sources: Record<string, string>) {
  const instances: string[] = [];
  const result = await evaluate({
    source,
    options: {
      sources,
      sourcesCompilation: "compile-per-occurrence",
      mdxOptions: {
        baseUrl: `${BASE}root.mdx`,
        remarkPlugins: [[remarkCollectInstances, instances]],
      },
    },
  });
  return { result, instances };
}

function Instances({ instances }: { instances: string[] }) {
  return (
    <p className="muted" data-testid="instances">
      Instances: {instances.join(" | ")}
    </p>
  );
}

export async function SicfChecks() {
  const invalid = await evaluate({
    source: "Unreachable",
    // An untyped value, as from a configuration file.
    options: { sources: {}, sourcesCompilation: "per-occurrence" as "compile-once" },
  });

  const withoutMrf = await evaluateSicf(
    `# Root

import Note from "./Note.mdx";

<Note />

<Note />`,
    { [`${BASE}Note.mdx`]: NOTE },
  );

  const dynamicOnly = await evaluateSicf(
    `# Root

export const later = await import("./Later.mdx").then(
  () => "loaded",
  (error) => error.message,
);

Dynamic only: {later}`,
    { [`${BASE}Later.mdx`]: NOTE },
  );

  // The key is built at runtime: SICF skips generated keys that appear as
  // string literals in the document, so a literal could never hit one.
  const privateBinding = await evaluateSicf(
    `# Root

import Note from "./Note.mdx";

export const key = ["nmrc-instance", "1"].join(":");
export const result = await import(key).then(
  () => "loaded",
  (error) => error.message,
);

<Note />

<Note />

Private key: {result}`,
    { [`${BASE}Note.mdx`]: NOTE },
  );

  const moduleOnly = await evaluateSicf(
    `# Root

import { title } from "./Note.mdx";

Exported title: {title}`,
    { [`${BASE}Note.mdx`]: `export const title = "Note title";\n\n${NOTE}` },
  );

  // Note renders an expression only, so an inline use stays valid HTML.
  const ineligible = await evaluateSicf(
    `# Root

import Note from "./Note.mdx";

Inline <Note /> use.

{[1, 2].map((n) => <Note key={n} />)}`,
    { [`${BASE}Note.mdx`]: '{"[note]"}' },
  );

  const nested = await evaluateSicf(
    `# Root

import Box from "./Box.mdx";

<Box />

<Box />`,
    {
      [`${BASE}Box.mdx`]: `## Box\n\nimport Note from "./Note.mdx";\n\n<Note />`,
      [`${BASE}Note.mdx`]: NOTE,
    },
  );

  return (
    <CheckGroup
      id="sicf"
      title="SICF · Source Instance Composition Feature"
      description={
        <>
          Raw <code>sources</code> with{" "}
          <code>sourcesCompilation: &quot;compile-per-occurrence&quot;</code>,
          without MRF or CAST. Each eligible static occurrence is compiled
          separately and gets a source instance (<code>getSourceInstance</code>).
          An ordinary remark plugin lists the instance of every compiled
          document.
        </>
      }
    >
      <Check
        id="sicf-guard-compilation"
        title="An unknown sourcesCompilation is a configuration error"
        tests="sourcesCompilation selects SCF or SICF; any other value is rejected instead of falling back to one of them."
        setup={<code>{'{ sources: {}, sourcesCompilation: "per-occurrence" }'}</code>}
        expected={[
          '[source composition in mdx] The "sourcesCompilation" option must be "compile-once" or "compile-per-occurrence".',
        ]}
      >
        <Outcome result={invalid} />
      </Check>
      <Check
        id="sicf-without-mrf"
        title="SICF composes raw sources without MRF"
        tests="Two static <Note /> uses render from raw sources with no modules registry; each is its own instance."
        setup={<code>{'{ sources, sourcesCompilation: "compile-per-occurrence" }'}</code>}
        expected={["Note body.", "Note: note (parent: root)", "Note: note-1 (parent: root)"]}
      >
        <Outcome result={withoutMrf.result} />
        <Instances instances={withoutMrf.instances} />
      </Check>
      <Check
        id="sicf-instances-without-cast"
        title="Ordinary plugins read instances without CAST"
        tests="Without a CAST wrapper, getSourceInstance(file) and getSourceInstance(tree) return the same instance in an ordinary remark plugin; the root has none."
        setup={<code>{"remarkPlugins: [[collectInstances, log]] (not wrapped)"}</code>}
        expected={[
          "Root: no instance",
          "Note: note (parent: root)",
          "Note: note-1 (parent: root)",
        ]}
      >
        <Instances instances={withoutMrf.instances} />
      </Check>
      <Check
        id="sicf-dynamic-only"
        title="A raw source reached only by import() is an error"
        tests="SICF prepares only static occurrences; import() of a raw source that this document never imports statically rejects."
        setup={<code>{'await import("./Later.mdx")'}</code>}
        expected={[
          `Dynamic only: [source instance composition in mdx] Module "${BASE}Later.mdx" is not registered in this document instance.`,
        ]}
      >
        <Outcome result={dynamicOnly.result} />
      </Check>
      <Check
        id="sicf-private-binding"
        title="A generated private instance key is not importable"
        tests='The second <Note /> uses the private key "nmrc-instance:1"; import() of that key from the same document rejects.'
        setup={<code>{'await import(["nmrc-instance", "1"].join(":"))'}</code>}
        expected={[
          'Private key: [source instance composition in mdx] Internal instance key "nmrc-instance:1" is not importable.',
          "Note: note-1 (parent: root)",
        ]}
      >
        <Outcome result={privateBinding.result} />
        <Instances instances={privateBinding.instances} />
      </Check>
      <Check
        id="sicf-module-only"
        title="A module-only import gets no instance"
        tests="Importing only a named export compiles Note.mdx once as an ordinary namespace, without a source instance."
        setup={<code>{'import { title } from "./Note.mdx"'}</code>}
        expected={["Exported title: Note title", "Note: no instance"]}
      >
        <Outcome result={moduleOnly.result} />
        <Instances instances={moduleOnly.instances} />
      </Check>
      <Check
        id="sicf-ineligible"
        title="Inline and dynamic JSX get no instance"
        tests="An inline <Note /> and <Note /> inside {[1, 2].map(…)} are not eligible static occurrences: Note.mdx is compiled once, without an instance, and rendered three times."
        setup={<code>{"Inline <Note /> use. · {[1, 2].map((n) => <Note key={n} />)}"}</code>}
        expected={["Inline [note] use.", "Root: no instance | (no heading): no instance"]}
      >
        <Outcome result={ineligible.result} />
        <Instances instances={ineligible.instances} />
      </Check>
      <Check
        id="sicf-nested"
        title="Nested occurrences record their parent instance"
        tests="Root uses <Box /> twice and each Box uses <Note />: every Note's instance.parent is the Box occurrence that contains it."
        setup={<code>{"Root → Box ×2 → Note"}</code>}
        expected={[
          "Box: box (parent: root)",
          "Note: note (parent: box)",
          "Box: box-1 (parent: root)",
          "Note: note-1 (parent: box-1)",
        ]}
      >
        <Outcome result={nested.result} />
        <Instances instances={nested.instances} />
      </Check>
    </CheckGroup>
  );
}
