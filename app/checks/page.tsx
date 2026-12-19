import { BaselineChecks } from "./_sections/baseline";
import { CastChecks } from "./_sections/cast";
import { CsrChecks } from "./_sections/csr";
import { FootnotesChecks } from "./_sections/footnotes";
import { MrfChecks } from "./_sections/mrf";
import { ScfChecks } from "./_sections/scf";
import { SicfChecks } from "./_sections/sicf";

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <>
      <h1>Additional integration checks</h1>
      <section className="panel explain">
        Each card states <strong>what</strong> it tests, the{" "}
        <strong>setup</strong>, the <strong>expected</strong> text and the{" "}
        <strong>actual</strong> rendered outcome. With JavaScript enabled, the
        badge compares the actual text with the expected strings in your
        browser. The same expectations are asserted by Playwright with and
        without JavaScript (<code>tests/checks.spec.mjs</code>).
      </section>
      <BaselineChecks />
      <MrfChecks />
      <ScfChecks />
      <SicfChecks />
      <CastChecks />
      <FootnotesChecks />
      <CsrChecks />
    </>
  );
}
