import type { ReactNode } from "react";
import type { MDXComponents } from "mdx/types";

function Badge({ children }: { children: ReactNode }) {
  return <span style={{ color: "purple" }}>{children}</span>;
}

export const components: MDXComponents = {
  Badge,
  h1: (props) => <h1 {...props} style={{ ...props.style, color: "darkblue" }} />,
  h2: (props) => <h2 {...props} style={{ ...props.style, color: "darkgreen" }} />,
};
