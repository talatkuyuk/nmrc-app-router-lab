"use client";

/** Render-time errors of the page: shown instead of the default error page. */
export default function Error({ error }: { error: Error & { digest?: string } }) {
  return (
    <section className="panel" data-testid="error-boundary">
      <h2>The page failed while rendering</h2>
      <p data-testid="error-message">{error.message}</p>
      <p className="muted">digest: {error.digest ?? "none"}</p>
    </section>
  );
}
