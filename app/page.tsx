import Link from "next/link";

export default function Page() {
  return (
    <>
      <p className="kicker">Next.js 16 · App Router · NMRC 3.1.0-beta.4</p>
      <h1>MDX module resolution and import</h1>
      <p>
        Three independent ways to render the tutorial article in one
        application.
      </p>
      <section className="panel">
        <h2>
          <Link href="/precompiled">First way: Precompiled MDX</Link>
        </h2>
        <p>
          The Next.js bundler prepares the partials; scope values travel through
          React props.
        </p>
      </section>
      <section className="panel">
        <h2>
          <Link href="/raw">Second way: Raw MDX</Link>
        </h2>
        <p>
          NMRC prepares reachable dependencies and supplies the inherited scope
          and component mapping.
        </p>
      </section>
      <section className="panel">
        <h2>
          <Link href="/raw-glob">Second way: Automatic raw MDX discovery</Link>
        </h2>
        <p>
          Discover raw MDX partials using the bundler and register their source
          strings automatically.
        </p>
      </section>
      <section className="panel">
        <h2>
          <Link href="/evaluated">Third way: Evaluated MDX</Link>
        </h2>
        <p>
          Explicit dependency-order evaluation and direct registration of
          complete module namespaces.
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
