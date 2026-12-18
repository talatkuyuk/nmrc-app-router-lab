import type { ReactNode } from "react";

/**
 * Shows `label` above its children on hover. The label is drawn by CSS from
 * `data-tooltip`, so it never becomes part of the text or accessible name.
 */
export function Tooltip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="tooltip" data-tooltip={label}>
      {children}
    </span>
  );
}
