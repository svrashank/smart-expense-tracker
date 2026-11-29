// Motion tokens. Every animation in the app uses these, so all pages move the
// same way. The MUI theme uses them too (theme.ts). Spec: docs/DESIGN.md §2.

export const DURATION = {
  instant: 100, // hover / press colour changes
  fast: 160, // fades, small UI, page transitions
  base: 240, // collapses, dialogs, reveals
  slow: 420, // meters and bars growing, chart draw
  count: 700, // number count-ups
} as const;

export const EASE = {
  standard: "cubic-bezier(0.2, 0, 0, 1)", // fast start, soft landing
  exit: "cubic-bezier(0.4, 0, 1, 1)",
} as const;

export const STAGGER_MS = 45;
export const MAX_STAGGER_STEPS = 6;

// CSS transition shorthand: transition("opacity, transform", DURATION.base)
export function transition(props: string, duration: number = DURATION.fast, easing: string = EASE.standard) {
  return props
    .split(",")
    .map((p) => `${p.trim()} ${duration}ms ${easing}`)
    .join(", ");
}

export const staggerDelay = (index: number) => Math.min(Math.max(index, 0), MAX_STAGGER_STEPS) * STAGGER_MS;

export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
