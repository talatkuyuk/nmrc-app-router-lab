import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  MODES,
  TARGETS,
  probesFor,
  runProbe,
  type ModeId,
  type Outcome,
  type Probe,
} from "./probes";

export const dynamic = "force-dynamic";

// The raw value each bundler leaves in place for this module. The relative
// path below is built at runtime because both bundlers otherwise treat
// `new URL("…", import.meta.url)` as an asset reference and rewrite it.
const moduleUrl = import.meta.url;
const fromPageToModules = ["..", "..", "native-modules", ""].join("/");

function OutcomeCell({ outcome }: { outcome: Outcome }) {
  return (
    <td data-actual>{outcome.ok ? outcome.content : <code>{outcome.error}</code>}</td>
  );
}

function ProbeRow({ probe, outcome }: { probe: Probe; outcome: Outcome }) {
  const { label, specifier } = TARGETS[probe.target];
  return (
    <tr data-probe={probe.id} data-outcome={outcome.ok ? "ok" : "error"}>
      <td>
        {label} <code>{specifier}</code>
      </td>
      <td>{probe.kind}</td>
      <td>{probe.location}</td>
      <td>{outcome.ok ? "✅ imported" : "❌ error"}</td>
      <OutcomeCell outcome={outcome} />
    </tr>
  );
}

async function ModeSection({ mode, directory }: { mode: ModeId; directory: string }) {
  const probes = probesFor(mode);
  const outcomes = await Promise.all(probes.map((probe) => runProbe(probe, directory)));
  const { title, description } = MODES[mode];
  return (
    <section className="panel" data-testid={`mode-${mode}`}>
      <h2>{title}</h2>
      <p className="muted">{description}</p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Target</th>
              <th>Import</th>
              <th>From</th>
              <th>Result</th>
              <th>Actual</th>
            </tr>
          </thead>
          <tbody>
            {probes.map((probe, index) => (
              <ProbeRow key={probe.id} probe={probe} outcome={outcomes[index]} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

async function BaseUrlSection({ cwdDirectory }: { cwdDirectory: string }) {
  const strategies = [
    {
      id: "cwd",
      title: "process.cwd()",
      directory: cwdDirectory,
    },
    {
      id: "import-meta-url",
      title: "import.meta.url of the page module",
      directory: new URL(fromPageToModules, moduleUrl).href,
    },
  ];
  const outcomes = await Promise.all(
    strategies.map(({ id, directory }) =>
      runProbe(
        { id: `baseurl/${id}`, mode: "mrf", target: "local", kind: "static", location: "root" },
        directory,
      ),
    ),
  );
  return (
    <section className="panel" data-testid="baseurl">
      <h2>baseUrl strategies for local modules</h2>
      <p className="muted">
        The same static <code>./greeting.mjs</code> import (MRF, native fallback
        enabled) with <code>mdxOptions.baseUrl</code> derived two ways.
      </p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>baseUrl from</th>
              <th>Directory</th>
              <th>Result</th>
              <th>Actual</th>
            </tr>
          </thead>
          <tbody>
            {strategies.map(({ id, title, directory }, index) => (
              <tr
                key={id}
                data-probe={`baseurl/${id}`}
                data-outcome={outcomes[index].ok ? "ok" : "error"}
              >
                <td>{title}</td>
                <td>
                  <code data-directory>{directory}</code>
                </td>
                <td>{outcomes[index].ok ? "✅ imported" : "❌ error"}</td>
                <OutcomeCell outcome={outcomes[index]} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

async function DependencySection({ directory }: { directory: string }) {
  const probes: Probe[] = (["static", "dynamic"] as const).map((kind) => ({
    id: `dependency/${kind}`,
    mode: "mrf",
    target: "localDependency",
    kind,
    location: "root",
  }));
  const outcomes = await Promise.all(probes.map((probe) => runProbe(probe, directory)));
  return (
    <section className="panel" data-testid="dependency">
      <h2>Dependencies of native local modules</h2>
      <p className="muted">
        <code>native-modules/published.mjs</code> imports <code>date-fns</code>{" "}
        itself (MRF, native fallback enabled). Node.js resolves that import from
        the local module&apos;s own location, never from the NMRC registry.
      </p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Target</th>
              <th>Import</th>
              <th>From</th>
              <th>Result</th>
              <th>Actual</th>
            </tr>
          </thead>
          <tbody>
            {probes.map((probe, index) => (
              <ProbeRow key={probe.id} probe={probe} outcome={outcomes[index]} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default async function Page() {
  // Next.js runs both `next start` and the standalone `server.js` with the
  // application directory as the working directory.
  const directory = pathToFileURL(join(process.cwd(), "native-modules/")).href;

  return (
    <>
      <p className="kicker">Native module import fallback · production validation</p>
      <h1>Native fallback</h1>
      <section className="panel explain" data-testid="runtime">
        Each row is a separate <code>evaluate()</code> call that imports one
        module from the root document or from a nested raw source. Unregistered
        specifiers are loaded with a native <code>import()</code> at request
        time, so they must exist in the deployed server, not only in the
        bundle.
        <dl>
          <dt>Working directory</dt>
          <dd>
            <code data-testid="cwd">{process.cwd()}</code>
          </dd>
          <dt>Page module URL</dt>
          <dd>
            <code data-testid="module-url">{moduleUrl}</code>
          </dd>
          <dt>Bundler</dt>
          <dd>
            <code data-testid="bundler">{process.env.NMRC_BUILD_BUNDLER}</code>
          </dd>
          <dt>Build output</dt>
          <dd>
            <code data-testid="output">{process.env.NMRC_BUILD_OUTPUT}</code>
          </dd>
          <dt>Native import tracing includes</dt>
          <dd>
            <code data-testid="trace-native">{process.env.NMRC_BUILD_TRACE_NATIVE}</code>
          </dd>
          <dt>Deployment</dt>
          <dd>
            <code data-testid="deployment">
              {process.env.NMRC_DEPLOYMENT ?? "standard"}
            </code>
          </dd>
        </dl>
      </section>
      {(Object.keys(MODES) as ModeId[]).map((mode) => (
        <ModeSection key={mode} mode={mode} directory={directory} />
      ))}
      <DependencySection directory={directory} />
      <BaseUrlSection cwdDirectory={directory} />
    </>
  );
}
