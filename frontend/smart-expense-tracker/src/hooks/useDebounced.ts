import { useEffect, useState } from "react";

// The value once it has stopped changing for `ms`, so typing or dragging a slider
// doesn't send a request per step. The first value counts straight away.
export function useDebounced<T>(value: T, ms: number) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
