"use client";

import { useEffect, useState, type ReactNode } from "react";
import { MDXClient, type MDXClientProps } from "next-mdx-remote-client/csr";
import { format } from "date-fns";

function Shout({ children }: { children: ReactNode }) {
  return <strong data-testid="shout">{children}!</strong>;
}

// The registry lives in the client module so functions never cross the RSC boundary.
const modules = {
  "date-fns": { format },
  "@/shout": { Shout },
};

export function CsrArticle(props: Pick<MDXClientProps, "compiledSource" | "frontmatter" | "scope">) {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  return (
    <div data-testid="csr-article" data-hydrated={hydrated}>
      <MDXClient {...props} modules={modules} />
    </div>
  );
}
