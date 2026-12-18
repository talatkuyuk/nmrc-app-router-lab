// Runs the standalone build from an isolated copy, for Playwright's webServer.
//
// Native import() succeeds whenever Node.js can find the file, so a standalone
// server started inside the project would silently resolve packages from the
// project's (or a parent's) node_modules and read the original source tree.
// This script copies `.next/standalone` to a directory that has no
// node_modules in any parent and starts `server.js` there under the Node.js
// permission model, which denies file reads outside that directory.
//
//   NMRC_STANDALONE_DIR  target directory (default: a new directory in the OS
//                        temp directory). It must be outside the project.
//   PORT                 port for server.js (default 3216)

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";

const MARKER = ".nmrc-standalone";
const project = await realpath(fileURLToPath(new URL("..", import.meta.url)));
const build = join(project, ".next");
const source = join(build, "standalone");

function fail(message) {
  console.error(`[standalone-server] ${message}`);
  process.exit(1);
}

if (!existsSync(join(source, "server.js"))) {
  fail("No standalone build found. Run a build with NMRC_OUTPUT=standalone first.");
}
const [buildId, standaloneBuildId] = await Promise.all([
  readFile(join(build, "BUILD_ID"), "utf8"),
  readFile(join(source, ".next", "BUILD_ID"), "utf8"),
]);
if (buildId !== standaloneBuildId) {
  fail("`.next/standalone` belongs to an older build. Rebuild with NMRC_OUTPUT=standalone.");
}

/** Refuses any location from which Node.js could reach the project. */
function checkLocation(target) {
  const fromProject = relative(project, target);
  if (!fromProject || (!fromProject.startsWith("..") && !isAbsolute(fromProject))) {
    fail(`${target} is inside the project.`);
  }
  if (!relative(target, project).startsWith("..")) {
    fail(`${target} contains the project.`);
  }
  for (let directory = dirname(target); ; directory = dirname(directory)) {
    if (existsSync(join(directory, "node_modules"))) {
      fail(`${join(directory, "node_modules")} would be visible to Node.js module resolution.`);
    }
    if (directory === dirname(directory)) break;
  }
}

const requested = process.env.NMRC_STANDALONE_DIR;
let target;
if (requested) {
  target = resolve(requested);
  checkLocation(target);
  if (existsSync(target)) {
    // Only ever replace a directory this script created.
    const entries = await readdir(target);
    if (entries.length > 0 && !entries.includes(MARKER)) {
      fail(`${target} is not empty and was not created by this script.`);
    }
    await rm(target, { recursive: true, force: true });
  }
  await mkdir(target, { recursive: true });
} else {
  target = await mkdtemp(join(await realpath(tmpdir()), "nmrc-standalone-"));
}
// Check again after resolving symlinks such as macOS /tmp -> /private/tmp.
target = await realpath(target);
checkLocation(target);

await cp(source, target, { recursive: true, verbatimSymlinks: true });
// The standalone server does not copy static assets; Next.js documents this step.
await cp(join(build, "static"), join(target, ".next", "static"), { recursive: true });
await writeFile(join(target, MARKER), `${project}\n`);
console.log(`[standalone-server] Serving ${target}`);

const server = spawn(
  process.execPath,
  ["--permission", `--allow-fs-read=${target}`, `--allow-fs-write=${target}`, "server.js"],
  {
    cwd: target,
    stdio: "inherit",
    env: {
      ...process.env,
      PORT: process.env.PORT ?? "3216",
      HOSTNAME: "127.0.0.1",
      NMRC_DEPLOYMENT: "standalone",
    },
  },
);

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.kill(signal));
}
server.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
