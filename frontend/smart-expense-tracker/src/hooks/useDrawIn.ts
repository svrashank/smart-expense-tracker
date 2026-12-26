import { createContext, useContext, useEffect, useState } from "react";
import { DURATION } from "../lib/motion";
import { useReducedMotion } from "./useReducedMotion";

// Bars and charts draw themselves in the first time a page is opened, and never
// again until a reload. After that they only move when their numbers change.
const opened = new Set<string>();

export const FirstVisitContext = createContext(false);

// True if `id` (a path, or a tab on a page) hasn't been opened yet this session.
export function useFirstVisit(id: string) {
  const [first] = useState(() => !opened.has(id));
  useEffect(() => {
    opened.add(id);
  }, [id]);
  return first;
}

// Should this bar or chart draw itself in?
export function useDrawIn() {
  const first = useContext(FirstVisitContext);
  return !useReducedMotion() && first;
}

// Spread onto recharts series: <Line {...useChartMotion(data)} />. A chart that has been
// drawn before appears in place, then moves only when `data` changes. Pass the object
// that came from the API, not one built while rendering, and wrap the chart in memo():
// recharts replays its animation (and hides the labels meanwhile) on every new array.
export function useChartMotion(data: unknown) {
  const reduced = useReducedMotion();
  const drawIn = useDrawIn();
  const [initial] = useState(() => data);
  return {
    isAnimationActive: !reduced && (drawIn || data !== initial),
    animationDuration: DURATION.settle,
    animationEasing: "ease-out" as const,
  };
}
