"use client";

import { useState } from "react";

export function Counter({ start = 0 }: { start?: number }) {
  const [count, setCount] = useState(start);
  return (
    <button type="button" data-testid="counter" onClick={() => setCount((value) => value + 1)}>
      Clicked {count} times
    </button>
  );
}
