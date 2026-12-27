// Written for recma-mdx-import-react: the plugin passes the React instance
// that renders the MDX as `runtimeProps.React` to default-imported components,
// so the hook runs on the renderer's React instead of the copy that Node.js
// resolves for this file.
export default function RuntimeIdBadge({ runtimeProps, children }) {
  const { React } = runtimeProps;
  const id = React.useId();
  return React.createElement("strong", { "data-badge": "runtime-id", id }, children);
}
