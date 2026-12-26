// The motion rule for the whole app: things move only when the user's place or
// their money changes. Three speeds, one curve. The MUI theme uses the same values
// (theme.ts), and index.css mirrors them. Spec: docs/DESIGN.md §2.

export const DURATION = {
  quick: 120, // hover and press colours, and anything leaving
  move: 220, // pages, months, tabs, dialogs, opening and closing
  settle: 450, // numbers, meters and charts
} as const;

// A wait shorter than this shows nothing at all: no placeholder, no dimming.
export const GRACE = 150;

// How long a row that was just added or changed stays tinted (cs-landed).
export const LANDED = 1400;

// Fast start, soft landing.
export const EASE = "cubic-bezier(0.2, 0, 0, 1)";

// CSS transition shorthand: transition("opacity, transform", DURATION.move)
export function transition(props: string, duration: number = DURATION.quick) {
  return props
    .split(",")
    .map((p) => `${p.trim()} ${duration}ms ${EASE}`)
    .join(", ");
}

// Where a rolling number is, `elapsed` ms after it started. It never leaves from…to
// (the first frame can report a time just before the start), and it ends exactly on `to`.
export function rollAt(from: number, to: number, elapsed: number) {
  const t = Math.min(1, Math.max(0, elapsed / DURATION.settle));
  return t === 1 ? to : from + (to - from) * (1 - (1 - t) ** 3);
}
