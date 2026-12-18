import type { ReactNode } from "react";
import { CheckStatus } from "./check-status";

export function CheckGroup({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="check-group" data-testid={`group-${id}`} aria-labelledby={`group-${id}`}>
      <h2 id={`group-${id}`}>{title}</h2>
      <p className="muted">{description}</p>
      {children}
    </section>
  );
}

/**
 * One check: what it tests, how it is configured, the expected text and the
 * actual rendered outcome. The status badge compares them in the browser;
 * Playwright asserts the same expectations independently.
 */
export function Check({
  id,
  title,
  tests,
  setup,
  expected,
  children,
}: {
  id: string;
  title: string;
  tests: ReactNode;
  setup: ReactNode;
  expected: string[];
  children: ReactNode;
}) {
  return (
    <article className="check" id={id} data-check data-testid={id}>
      <header>
        <h3>{title}</h3>
        <CheckStatus expected={expected} />
      </header>
      <dl>
        <dt>Tests</dt>
        <dd>{tests}</dd>
        <dt>Setup</dt>
        <dd>{setup}</dd>
        <dt>Expected</dt>
        <dd>
          <ul>
            {expected.map((value) => (
              <li key={value}>
                <code>{value}</code>
              </li>
            ))}
          </ul>
        </dd>
        <dt>Actual</dt>
        <dd className="actual" data-actual>
          {children}
        </dd>
      </dl>
    </article>
  );
}

/** Renders an evaluate() result, or its error message when evaluation failed. */
export function Outcome({ result }: { result: { content: ReactNode; error?: Error } }) {
  return result.error ? (
    <code data-testid="error">{result.error.message}</code>
  ) : (
    result.content
  );
}
