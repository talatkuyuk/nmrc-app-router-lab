import { useId } from "react";
import type { ReactNode } from "react";

/**
 * A component written the usual way: it imports react itself and calls a hook.
 * Registered through modules, it is bundled with the app and uses the same
 * React copy as the renderer, unlike the native badges in content/stress/native.
 */
export default function Badge({ children }: { children: ReactNode }) {
  const id = useId();
  return (
    <strong data-badge="registry-id" id={id}>
      {children}
    </strong>
  );
}

export function Pill({ children }: { children: ReactNode }) {
  const id = useId();
  return (
    <span data-badge="registry-id" id={id}>
      {children}
    </span>
  );
}
