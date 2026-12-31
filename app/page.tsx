import Link from "next/link";

export default function Page() {
  return (
    <>
      <p className="kicker">Next.js 16 · App Router · NMRC 3.1.0-beta.25</p>
      <h1>MDX module resolution and import</h1>
      <p>
        Four independent ways to render the tutorial article in one
        application.
      </p>
      <section className="panel">
        <h2>
          <Link href="/mrf-with-loader">First way: Precompiled MDX</Link>
        </h2>
        <p>
          The Next.js bundler prepares the partials; scope values travel through
          React props.
        </p>
      </section>
      <section className="panel">
        <h2>
          <Link href="/mrf-evaluated-module">Second way: Evaluated MDX</Link>
        </h2>
        <p>
          Explicit dependency-order evaluation and direct registration of
          complete module namespaces.
        </p>
      </section>
      <section className="panel">
        <h2>
          <Link href="/scf-raw">Third way: Raw MDX</Link>
        </h2>
        <p>
          NMRC prepares reachable dependencies and supplies the inherited scope
          and component mapping.
        </p>
      </section>
      <section className="panel">
        <h2>
          <Link href="/scf-raw-glob">Third way: Automatic raw MDX discovery</Link>
        </h2>
        <p>
          Discover raw MDX partials using the bundler and register their source
          strings automatically.
        </p>
      </section>
      <section className="panel">
        <h2>
          <Link href="/sicf-raw">Fourth way: Raw MDX source instances</Link>
        </h2>
        <p>
          SICF compiles every static occurrence of a raw partial separately, so
          each one gets its own source instance and heading IDs.
        </p>
      </section>
      <section className="panel">
        <h2>
          <Link href="/sicf-raw-glob">
            Fourth way: Automatic raw MDX discovery with source instances
          </Link>
        </h2>
        <p>
          The bundler-discovered raw partials of the third way, composed by SICF
          instead of SCF.
        </p>
      </section>
      <section className="panel">
        <h2>
          <Link href="/native-fallback">Native module import fallback</Link>
        </h2>
        <p>
          Node.js built-ins, npm packages and local modules loaded with a native
          import() from root and nested MDX, under MRF, SCF and SICF.
        </p>
      </section>
      <section className="panel">
        <h2>
          <Link href="/footnotes-raw-glob">Footnotes</Link>
        </h2>
        <p>
          GFM footnotes of every composed raw MDX document gathered in one
          section and numbered in reading order, under SICF + CAST, with a
          browser report of every footnote link.
        </p>
      </section>
      <section className="panel">
        <h2>
          <Link href="/checks">Additional checks</Link>
        </h2>
        <p>
          Provider binding, named exports, VFile-derived scope, plugin behavior
          and module import semantics.
        </p>
      </section>
    </>
  );
}
