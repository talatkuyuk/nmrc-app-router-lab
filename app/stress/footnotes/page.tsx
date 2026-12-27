import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ReactNode } from "react";
import { evaluate } from "next-mdx-remote-client/rsc";
import remarkGfm from "remark-gfm";
import { Check, CheckGroup, Outcome } from "../../checks/_components/check";

export const dynamic = "force-dynamic";

function Badge({ color, children }: { color?: string; children: ReactNode }) {
  return (
    <span data-badge={color} style={{ color }}>
      [{children}]
    </span>
  );
}

/** Footnote definitions that contain a component, a scope value, exports and a function call. */
export default async function Page() {
  const source = await readFile(join(process.cwd(), "content/stress/footnotes/article.mdx"), "utf8");
  const result = await evaluate({
    source,
    components: { Badge },
    options: { scope: { owner: "Talat" }, mdxOptions: { remarkPlugins: [remarkGfm] } },
  });
  const now = new Date();

  return (
    <>
      <p className="kicker">Stress · footnotes with JSX and expressions · one document, no sources</p>
      <section className="panel explain" data-testid="explain">
        Footnote definitions written with <code>remark-gfm</code> that contain a{" "}
        <code>&lt;Badge&gt;</code>, a <code>scope</code> value, exported constants and a
        call of an exported function. The last two values are computed at request time.
      </section>

      <CheckGroup
        id="stress-footnotes"
        title="Probes"
        description="Expected values are the observed behavior, see STRESS-FINDINGS.md."
      >
        <Check
          id="footnotes-jsx-expressions"
          title="JSX and expressions inside footnote definitions"
          tests="Each definition renders in the Footnotes section with its component, scope value, exported constant or function result, and a back reference."
          setup={<code>{'scope: { owner: "Talat" } · components: { Badge } · remarkPlugins: [remarkGfm]'}</code>}
          expected={[
            "Bkz. [kurulum rehberi]. ↩",
            "Hazırlayan: Talat. ↩",
            "Ekip: [Docs]. ↩",
            `Son güncelleme: ${now.getFullYear()}. ↩`,
            `Damga: ${now.toISOString().slice(0, 10)}. ↩`,
          ]}
        >
          <Outcome result={result} />
        </Check>
      </CheckGroup>
    </>
  );
}
