import { useEffect, useState } from "react";

// False on the first render, true once the browser has painted it. Drive a CSS
// transition from it so a bar can grow in from zero. Pass `active: false` to start
// in place instead (see useDrawIn).
export function useEntered(active = true) {
  const [entered, setEntered] = useState(!active);
  useEffect(() => {
    if (entered) return;
    // Two frames: the first lets the browser paint the "before" state.
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setEntered(true));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [entered]);
  return entered;
}
