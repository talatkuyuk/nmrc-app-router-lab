const partials = import.meta.glob<string>(
  "../../content/runtime/partials/**/*.mdx",
  {
    eager: true,
    import: "default",
    query: "?raw",
  },
);

export const modules = Object.fromEntries(
  Object.entries(partials).map(([path, source]) => [
    new URL(
      path.slice("../../content/runtime/partials/".length),
      "https://example.com/content/partials/",
    ).href,
    source,
  ]),
);
