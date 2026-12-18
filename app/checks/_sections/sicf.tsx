import { evaluate, getSourceZone } from "next-mdx-remote-client/rsc";
import { Check, CheckGroup, Outcome } from "../_components/check";

const BASE = "https://example.com/content/checks/";
const NOTE = "## Note\n\nNote body.";

type MdastNode = { type: string; value?: string; children?: MdastNode[] };

function textOf(node: MdastNode): string {
  return (node.children ?? []).map((child) => child.value ?? textOf(child)).join("");
}

/**
 * An ordinary remark plugin (no CAST) that records the Composition Zone of
 * every compiled document: `<first heading>: <occurrenceId> (parent: …)`.
 * It also checks that the tree and its VFile report the same zone.
 */
function remarkCollectZones(log: string[]) {
  return (tree: MdastNode & { children: MdastNode[] }, file: object) => {
    const zone = getSourceZone(file as Parameters<typeof getSourceZone>[0]);
    const heading = tree.children.find((node) => node.type === "heading");
    const name = heading ? textOf(heading) : "(no heading)";
    const where = zone
      ? `${zone.occurrenceId} (parent: ${zone.parent?.occurrenceId ?? "root"})`
      : "no zone";
    const agrees = getSourceZone(tree as Parameters<typeof getSourceZone>[0]) === zone;
    log.push(`${name}: ${where}${agrees ? "" : " (node and file disagree)"}`);
  };
}

/** Evaluates with SICF only (no MRF, no CAST) and collects the zones. */
async function evaluateSicf(source: string, sources: Record<string, string>) {
  const zones: string[] = [];
  const result = await evaluate({
    source,
    options: {
      enableSourceInstanceComposition: true,
      sources,
      mdxOptions: {
        baseUrl: `${BASE}root.mdx`,
        remarkPlugins: [[remarkCollectZones, zones]],
      },
    },
  });
  return { result, zones };
}

function Zones({ zones }: { zones: string[] }) {
  return (
    <p className="muted" data-testid="zones">
      Zones: {zones.join(" | ")}
    </p>
  );
}

export async function SicfChecks() {
  const both = await evaluate({
    source: "Unreachable",
    options: { enableSourceComposition: true, enableSourceInstanceComposition: true },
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
          <code>enableSourceInstanceComposition: true</code> with raw{" "}
          <code>sources</code>, without MRF or CAST. Each eligible static
          occurrence is compiled separately and gets a Composition Zone (
          <code>getSourceZone</code>). An ordinary remark plugin lists the zone
          of every compiled document.
        </>
      }
    >
      <Check
        id="sicf-guard-both"
        title="SCF and SICF together are a configuration error"
        tests="The two composition features are mutually exclusive."
        setup={<code>{"{ enableSourceComposition: true, enableSourceInstanceComposition: true }"}</code>}
        expected={[
          '[source instance composition in mdx] "enableSourceComposition" and "enableSourceInstanceComposition" cannot both be enabled.',
        ]}
      >
        <Outcome result={both} />
      </Check>
      <Check
        id="sicf-without-mrf"
        title="SICF composes raw sources without MRF"
        tests="Two static <Note /> uses render from raw sources with no modules registry and no enableModuleResolution; each is its own instance."
        setup={<code>{"{ enableSourceInstanceComposition: true, sources }"}</code>}
        expected={["Note body.", "Note: note (parent: root)", "Note: note-1 (parent: root)"]}
      >
        <Outcome result={withoutMrf.result} />
        <Zones zones={withoutMrf.zones} />
      </Check>
      <Check
        id="sicf-zones-without-cast"
        title="Ordinary plugins read zones without CAST"
        tests="Without enableComposedAst, getSourceZone(file) and getSourceZone(tree) return the same zone in an ordinary remark plugin; the root has none."
        setup={<code>{"remarkPlugins: [[collectZones, log]] (not wrapped)"}</code>}
        expected={[
          "Root: no zone",
          "Note: note (parent: root)",
          "Note: note-1 (parent: root)",
        ]}
      >
        <Zones zones={withoutMrf.zones} />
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
        <Zones zones={privateBinding.zones} />
      </Check>
      <Check
        id="sicf-module-only"
        title="A module-only import gets no zone"
        tests="Importing only a named export compiles Note.mdx once as an ordinary namespace, without a Composition Zone."
        setup={<code>{'import { title } from "./Note.mdx"'}</code>}
        expected={["Exported title: Note title", "Note: no zone"]}
      >
        <Outcome result={moduleOnly.result} />
        <Zones zones={moduleOnly.zones} />
      </Check>
      <Check
        id="sicf-ineligible"
        title="Inline and dynamic JSX get no zone"
        tests="An inline <Note /> and <Note /> inside {[1, 2].map(…)} are not eligible static occurrences: Note.mdx is compiled once, without a zone, and rendered three times."
        setup={<code>{"Inline <Note /> use. · {[1, 2].map((n) => <Note key={n} />)}"}</code>}
        expected={["Inline [note] use.", "Root: no zone | (no heading): no zone"]}
      >
        <Outcome result={ineligible.result} />
        <Zones zones={ineligible.zones} />
      </Check>
      <Check
        id="sicf-nested"
        title="Nested occurrences record their parent zone"
        tests="Root uses <Box /> twice and each Box uses <Note />: every Note's zone.parent is the Box occurrence that contains it."
        setup={<code>{"Root → Box ×2 → Note"}</code>}
        expected={[
          "Box: box (parent: root)",
          "Note: note (parent: box)",
          "Box: box-1 (parent: root)",
          "Note: note-1 (parent: box-1)",
        ]}
      >
        <Outcome result={nested.result} />
        <Zones zones={nested.zones} />
      </Check>
    </CheckGroup>
  );
}
