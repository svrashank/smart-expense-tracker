import { useEffect, useState } from "react";

// False on the first render, true once the browser has painted it. Drive a CSS
// transition from it so bars and meters grow in on mount:
//   const entered = useEntered();
//   <Box sx={{ width: entered ? `${pct}%` : 0, transition: transition("width", DURATION.slow) }} />
export function useEntered() {
  const [entered, setEntered] = useState(false);
  useEffect(() => {
    // Two frames: the first lets the browser paint the "before" state.
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setEntered(true));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, []);
  return entered;
}
