import type { ComponentProps, ReactNode } from "react";
import type { MDXComponents } from "mdx/types";
import { Tooltip } from "./tooltip";

function Badge({ children }: { children: ReactNode }) {
  return <span style={{ color: "purple" }}>{children}</span>;
}

type HeadingTag = "h1" | "h2" | "h3" | "h4" | "h5" | "h6";

/** A heading that shows its `#id` in a tooltip on hover. */
function heading(Tag: HeadingTag, color?: string) {
  return function Heading({ id, children, style, ...props }: ComponentProps<HeadingTag>) {
    return (
      <Tag id={id} {...props} style={color ? { ...style, color } : style}>
        {id ? <Tooltip label={`#${id}`}>{children}</Tooltip> : children}
      </Tag>
    );
  };
}

export const components: MDXComponents = {
  Badge,
  h1: heading("h1", "darkblue"),
  h2: heading("h2", "darkgreen"),
  h3: heading("h3"),
  h4: heading("h4"),
  h5: heading("h5"),
  h6: heading("h6"),
};
