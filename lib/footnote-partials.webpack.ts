// `import.meta.webpackContext` is declared in ./raw-partials.webpack.ts.
const partials = import.meta.webpackContext("../content/runtime/footnotes/partials", {
  recursive: true,
  regExp: /\.mdx$/,
  mode: "sync",
});

export const sources = Object.fromEntries(
  partials.keys().map((path) => {
    const source = partials(path);

    if (typeof source !== "string") {
      throw new TypeError(`Expected MDX text for ${path}`);
    }

    return [
      new URL(path, "https://example.com/content/footnotes/partials/").href,
      source,
    ];
  }),
);
