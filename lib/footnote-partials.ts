const partials = import.meta.glob<string>(
  "../content/runtime/footnotes/partials/**/*.mdx",
  {
    eager: true,
    import: "default",
    query: "?raw",
  },
);

export const sources = Object.fromEntries(
  Object.entries(partials).map(([path, source]) => [
    new URL(
      path.slice("../content/runtime/footnotes/partials/".length),
      "https://example.com/content/footnotes/partials/",
    ).href,
    source,
  ]),
);
