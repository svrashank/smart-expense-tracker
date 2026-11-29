import { useCountUp } from "../../hooks/useCountUp";

const visuallyHidden = {
  position: "absolute",
  width: 1,
  height: 1,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
} as const;

// A number that counts into place and tweens when it changes. Screen readers get
// only the final value.
//   <AnimatedNumber value={balance} format={(n) => formatINR(Math.round(n))} />
export default function AnimatedNumber({
  value,
  format = (n) => String(Math.round(n)),
  duration,
}: {
  value: number;
  format?: (n: number) => string;
  duration?: number;
}) {
  const shown = useCountUp(value, { duration });
  return (
    <span style={{ fontVariantNumeric: "tabular-nums" }}>
      <span aria-hidden>{format(shown)}</span>
      <span style={visuallyHidden}>{format(value)}</span>
    </span>
  );
}
