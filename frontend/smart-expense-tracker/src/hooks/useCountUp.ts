import { useEffect, useRef, useState } from "react";
import { rollAt } from "../lib/motion";
import { useReducedMotion } from "./useReducedMotion";

// A number that rolls from its old value to its new one when the user's money
// changes. It's right from the first frame: it never counts up from a made-up start.
export function useCountUp(target: number) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(target);
  const shown = useRef(target);

  useEffect(() => {
    const from = shown.current;
    if (from === target) return;
    const show = (value: number) => {
      shown.current = value;
      setDisplay(value);
    };
    if (reduced || !Number.isFinite(target) || !Number.isFinite(from)) return show(target);

    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const value = rollAt(from, target, now - start);
      show(value);
      if (value !== target) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [target, reduced]);

  return display;
}
