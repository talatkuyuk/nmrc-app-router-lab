/** An async Server Component, as a page would use to load data. */
export async function Stats({ repo }: { repo: string }) {
  const stars = await new Promise<number>((resolve) => setTimeout(() => resolve(1234), 10));
  return (
    <span data-testid="stats">
      {repo}: {stars} stars
    </span>
  );
}

export function Plain() {
  return <span>plain</span>;
}
