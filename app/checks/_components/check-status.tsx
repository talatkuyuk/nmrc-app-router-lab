"use client";

import { useEffect, useRef, useState } from "react";

type State = { kind: "pending" } | { kind: "pass" } | { kind: "fail"; missing: string[] };

const normalize = (text: string) => text.replace(/\s+/g, " ").trim();

/** Compares the card's rendered "actual" text with its expected strings, in the browser. */
export function CheckStatus({ expected }: { expected: string[] }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [state, setState] = useState<State>({ kind: "pending" });

  useEffect(() => {
    const actual = ref.current?.closest("[data-check]")?.querySelector("[data-actual]");
    const text = normalize(actual?.textContent ?? "");
    const missing = expected.filter((value) => !text.includes(normalize(value)));
    setState(missing.length === 0 ? { kind: "pass" } : { kind: "fail", missing });
  }, [expected]);

  const label =
    state.kind === "pending"
      ? "JavaScript off: verified by Playwright"
      : state.kind === "pass"
        ? "✅ Verified"
        : `❌ Missing: ${state.missing.join(" · ")}`;

  return (
    <span ref={ref} className="status" data-testid="status" data-state={state.kind}>
      {label}
    </span>
  );
}
