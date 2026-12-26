import { useCallback, useEffect, useState } from "react";
import { LANDED } from "../lib/motion";

// Remembers which row was just added or changed, so the list can tint it for a
// moment and the user sees where it landed:
//   const landed = useLanded();
//   onSaved={(saved) => landed.mark(saved.id)}
//   <Row className={landed.classFor(row.id)} />
export function useLanded() {
  const [id, setId] = useState<number | null>(null);
  useEffect(() => {
    if (id === null) return;
    const timer = setTimeout(() => setId(null), LANDED + 600); // the list may take a moment to refresh first
    return () => clearTimeout(timer);
  }, [id]);
  const classFor = (row: number) => (row === id ? "cs-landed" : undefined);
  return { mark: useCallback((row: number) => setId(row), []), classFor };
}
