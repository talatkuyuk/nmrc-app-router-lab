import { evaluate, operateOnlyInComposedAst } from "next-mdx-remote-client/rsc";
import remarkGfm from "remark-gfm";
import rehypeFlexibleSlug from "rehype-flexible-slug";
import rehypeFlexibleToc from "rehype-flexible-toc";
import { components } from "@/components/mdx";
import { readToc } from "@/components/toc";
import { getZonePrefix } from "@/lib/document-prefix";
import { createMergedFootnotes } from "@/lib/rehype-merged-footnotes";
import { rehypeZoneFootnotes } from "@/lib/rehype-zone-footnotes";
import { Check, CheckGroup, Outcome } from "../_components/check";

const BASE = "https://example.com/content/footnotes/";

/** SICF + CAST with merged footnotes; one createMergedFootnotes() per evaluate. */
async function evaluateMerged(source: string, sources: Record<string, string>) {
  const footnotes = createMergedFootnotes();
  return evaluate({
    source,
    components: footnotes.withFootnotes(components),
    options: {
      enableSourceInstanceComposition: true,
      enableComposedAst: true,
      sources,
      vfileDataIntoScope: "toc",
      mdxOptions: {
        baseUrl: `${BASE}root.mdx`,
        remarkPlugins: [remarkGfm],
        rehypePlugins: [
          [rehypeFlexibleSlug, { prefix: getZonePrefix }],
          rehypeZoneFootnotes,
          footnotes.rehypeCollectFootnotes,
          operateOnlyInComposedAst(footnotes.rehypeNumberFootnotes),
          operateOnlyInComposedAst(rehypeFlexibleToc),
        ],
      },
    },
  });
}

function TocLine({ scope }: { scope: Record<string, unknown> }) {
  const items = readToc(scope);
  return (
    <p className="muted" data-testid="toc-line">
      TOC: {items.length ? items.map((item) => item.href).join(" | ") : "(empty)"}
    </p>
  );
}

/** A source with a static footnote definition that fails the static check. */
function invalidSource(definition: string) {
  return {
    source: `# Invalid root

import Bad from "./Bad.mdx";

<Bad />`,
    sources: { [`${BASE}Bad.mdx`]: `Bad text.[^bad]\n\n[^bad]: ${definition}` },
  };
}

export async function FootnotesChecks() {
  // The root has no footnote. Note occurs twice. Aside and Box define the same
  // text under different names, text that differs only in case, and the same
  // emphasis written as *x* and _x_ with a line break in one of them.
  const merged = await evaluateMerged(
    `# Merged root

import Note from "./Note.mdx";
import Aside from "./Aside.mdx";
import Box from "./Box.mdx";

Root text without footnotes.

<Note />

<Aside />

<Note />

<Box />`,
    {
      [`${BASE}Note.mdx`]: "## Note\n\nNote text.[^n]\n\n[^n]: Note definition.",
      [`${BASE}Aside.mdx`]: [
        "## Aside",
        "Aside text.[^a] Case.[^lower] Style.[^star]",
        "[^a]: Same text in two sources.",
        "[^lower]: case matters.",
        "[^star]: An *emphasized*\nword.",
      ].join("\n\n"),
      // No heading, so the composed TOC lists Note, Aside and Note only.
      [`${BASE}Box.mdx`]: [
        "Box text.[^b] Case.[^upper] Style.[^under]",
        "[^b]: Same text in two sources.",
        "[^upper]: Case matters.",
        "[^under]: An _emphasized_ word.",
      ].join("\n\n"),
    },
  );

  // The root defines `shared` without referencing it; Loose defines nothing.
  const loose = await evaluateMerged(
    `# Loose root

import Loose from "./Loose.mdx";

<Loose />

[^shared]: Unused root definition.`,
    { [`${BASE}Loose.mdx`]: "Loose [^nobody], [^shared] and \\[^shared] stay text." },
  );

  const none = await evaluateMerged(
    `# Plain root

import Plain from "./Plain.mdx";

<Plain />`,
    { [`${BASE}Plain.mdx`]: "## Plain\n\nPlain text." },
  );

  const expression = invalidSource("Value {1 + 1}.");
  const jsx = invalidSource("Value <Badge>badge</Badge>.");
  const nested = invalidSource("See [^other].\n\n[^other]: Other.");
  const [withExpression, withJsx, withReference] = await Promise.all(
    [expression, jsx, nested].map(({ source, sources }) => evaluateMerged(source, sources)),
  );

  const error = (kind: string) =>
    `[rehype-merged-footnotes] Footnote "bad-user-content-fn-bad" contains ${kind}. Merged footnotes must be static Markdown.`;

  return (
    <CheckGroup
      id="footnotes"
      title="Merged footnotes · lib/rehype-merged-footnotes.ts"
      description={
        <>
          SICF + CAST with <code>rehypeZoneFootnotes</code> and{" "}
          <code>createMergedFootnotes()</code> (one instance per{" "}
          <code>evaluate()</code>): the footnotes of every composed document are
          gathered in one &quot;Footnotes&quot; section of the root document.
          Every document uses its own definitions; identical ones are one
          entry. Only the first card renders footnotes, so their IDs (and the single{" "}
          <code>footnote-label</code>) stay unique on this page.
        </>
      }
    >
      <Check
        id="footnotes-generated-section"
        title="Identical definitions are one entry in the generated section"
        tests="The root has no footnote. The two Note occurrences, and Aside and Box with the same text under different names, give one entry each; *x* and _x_ with a line break in one also give one entry; definitions that differ only in case give two. One section is generated at the end, numbered in reading order, and the composed TOC ends with it."
        setup={<code>{"Root → Note, Aside, Note, Box · no [^…] in the root"}</code>}
        expected={[
          "Note definition.",
          "Same text in two sources.",
          "case matters.",
          "Case matters.",
          "An emphasized word.",
          "TOC: #note-note | #aside-aside | #note-1-note | #footnote-label",
        ]}
      >
        <Outcome result={merged} />
        <TocLine scope={merged.scope} />
      </Check>
      <Check
        id="footnotes-none"
        title="No footnotes anywhere: no section"
        tests="Neither the root nor its source has a footnote: the placeholder renders nothing and the TOC has no Footnotes entry."
        setup={<code>{"Root → Plain · no [^…] anywhere"}</code>}
        expected={["Plain text.", "TOC: #plain-plain"]}
      >
        <Outcome result={none} />
        <TocLine scope={none.scope} />
      </Check>
      <Check
        id="footnotes-unbound"
        title="References without a definition in their own file stay text"
        tests="Loose defines nothing: [^nobody] and [^shared] stay text as in GFM, although the root defines shared, and so does the escaped \[^shared]. The root's definition has no reference of its own, so there is no section."
        setup={<code>{"Loose [^nobody], [^shared] and \\[^shared] · root defines [^shared]"}</code>}
        expected={["Loose [^nobody], [^shared] and [^shared] stay text.", "TOC: (empty)"]}
      >
        <Outcome result={loose} />
        <TocLine scope={loose.scope} />
      </Check>
      <Check
        id="footnotes-expression"
        title="An MDX expression in a source footnote is an error"
        tests="Definitions are rendered outside their document, so an expression in one cannot be evaluated there."
        setup={<code>{"[^bad]: Value {1 + 1}."}</code>}
        expected={[error("an MDX expression or JSX")]}
      >
        <Outcome result={withExpression} />
      </Check>
      <Check
        id="footnotes-jsx"
        title="JSX in a source footnote is an error"
        tests="JSX in a definition is rejected the same way as an expression."
        setup={<code>{"[^bad]: Value <Badge>badge</Badge>."}</code>}
        expected={[error("an MDX expression or JSX")]}
      >
        <Outcome result={withJsx} />
      </Check>
      <Check
        id="footnotes-nested-reference"
        title="A footnote reference inside a definition is an error"
        tests="A reference in a definition would need a number from outside the merged list."
        setup={<code>{"[^bad]: See [^other]."}</code>}
        expected={[error("a footnote reference")]}
      >
        <Outcome result={withReference} />
      </Check>
    </CheckGroup>
  );
}
