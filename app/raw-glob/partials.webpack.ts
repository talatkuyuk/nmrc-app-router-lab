declare global {
  interface ImportMeta {
    webpackContext(
      directory: string,
      options: {
        recursive?: boolean;
        regExp?: RegExp;
        mode?: "sync";
      },
    ): {
      (key: string): unknown;
      keys(): string[];
    };
  }
}

const partials = import.meta.webpackContext("../../content/runtime/partials", {
  recursive: true,
  regExp: /\.mdx$/,
  mode: "sync",
});

export const modules = Object.fromEntries(
  partials.keys().map((path) => {
    const source = partials(path);

    if (typeof source !== "string") {
      throw new TypeError(`Expected MDX text for ${path}`);
    }

    return [
      new URL(path, "https://example.com/content/partials/").href,
      source,
    ];
  }),
);
