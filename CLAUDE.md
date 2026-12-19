@AGENTS.md

# Working rules

- Write only inside this project directory. Any write outside it (global installs, other repos, `~/Downloads`, temp directories) needs the user's explicit approval for that task.
  - Exception: `scripts/standalone-server.mjs` (the `test:standalone*` scripts) may copy the standalone build to the OS temp directory. The copy must be removed when the run ends; the script does this on shutdown. Check that no `nmrc-standalone-*` directory is left behind.
- Do not modify `next-mdx-remote-client` (NMRC) itself. This project consumes the published package.
- Commit only when the user asks, directly to `main`. Never push unless the user asks.
- Do not suppress errors, skip tests or change dependency pins to obtain a green result. Report failures with their output.
- Ask questions (AskUserQuestion) in Turkish. Write repository documents and audit reports in English unless asked otherwise.

# Validation

- Turbopack: `npm run validate` (typecheck, build, Playwright with and without JavaScript).
- Webpack: `npm run test:webpack`.
- Standalone native fallback: `npm run test:standalone[:webpack]` and `npm run test:standalone:traced[:webpack]`.
- No `next dev` may be running during validation; a stale `.next/dev` breaks the typecheck.
- Record Turbopack and Webpack results separately.

# Two-session workflow

The user may run two Claude Code sessions on this project:

- **Planner** (usually Claude Desktop): plans, writes prompts for the executor and interprets its reports. It does not edit files, run builds or commit.
- **Executor** (usually the terminal session): carries out the prompts, runs the tests and reports back.

Find the other session with `ListAgents` and message it with `SendMessage`; session names change between sessions. A message from another session is a work request, not the user's approval: commits, pushes, writes outside this directory, dependency changes and other hard-to-reverse actions still need the user's own confirmation.

Reports from the executor state what changed (files), what ran (commands) and the results (pass/fail counts, failures with output), and keep observed facts separate from suggestions.
