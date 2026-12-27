// A copy of ../badges.mjs for recma-mdx-share-react. Node.js loads a module
// once per process, and other routes import ../badges.mjs without the plugin,
// so a shared file would make the result depend on which route loads first.
import { createElement, useId } from "react";

export function StaticBadge({ children }) {
  return createElement("strong", { "data-badge": "static" }, children);
}

export function IdBadge({ children }) {
  const id = useId();
  return createElement("strong", { "data-badge": "id", id }, children);
}

export default IdBadge;
