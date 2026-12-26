// A local component module that MDX imports without registering it, so NMRC
// loads it with a native import(). It imports "react" itself, which Node.js
// resolves from node_modules, not from the copy that Next.js bundles.
import { createElement, useId } from "react";

export function StaticBadge({ children }) {
  return createElement("strong", { "data-badge": "static" }, children);
}

export function IdBadge({ children }) {
  const id = useId();
  return createElement("strong", { "data-badge": "id", id }, children);
}

export function greet(name) {
  return `Hello, ${name}`;
}
