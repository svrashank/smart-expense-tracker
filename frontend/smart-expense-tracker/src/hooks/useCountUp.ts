import { useEffect, useRef, useState } from "react";
import { DURATION, easeOutCubic } from "../lib/motion";
import { useReducedMotion } from "./useReducedMotion";

// Animated stand-in for a number. On first show it settles in from 80% of the
// value (a calm "landing", not a spin from zero, so the width barely changes);
// after that it tweens from whatever is on screen to the new value.
export function useCountUp(target: number, { duration = DURATION.count }: { duration?: number } = {}) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(() => target * 0.8);
  const shown = useRef(target * 0.8);

  useEffect(() => {
    if (reduced || !Number.isFinite(target)) {
      shown.current = target;
      return;
    }
    const from = shown.current;
    if (from === target) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      // Land exactly on the target (floating-point maths can miss it by a hair).
      const value = progress === 1 ? target : from + (target - from) * easeOutCubic(progress);
      shown.current = value;
      setDisplay(value);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration, reduced]);

  return reduced || !Number.isFinite(target) ? target : display;
}
