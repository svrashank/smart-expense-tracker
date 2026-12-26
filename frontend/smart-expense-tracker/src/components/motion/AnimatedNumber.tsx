import { useCountUp } from "../../hooks/useCountUp";
import { visuallyHidden } from "../styles";

// A number that rolls to its new value when it changes. Screen readers get only the
// final value.
//   <AnimatedNumber value={balance} format={formatRupees} />
export default function AnimatedNumber({ value, format = (n) => String(Math.round(n)) }: { value: number; format?: (n: number) => string }) {
  const shown = useCountUp(value);
  return (
    <span>
      <span aria-hidden>{format(shown)}</span>
      <span style={visuallyHidden}>{format(value)}</span>
    </span>
  );
}
