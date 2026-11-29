import { Box } from "@mui/material";
import { COLORS } from "../theme";
import { useEntered } from "../hooks/useEntered";
import { DURATION, transition } from "../lib/motion";

// Thin progress bar. `value` is a fraction; anything above 1 is drawn full.
// Grows in from zero on mount, then slides between values when `value` changes.
export default function Meter({
  value,
  color = COLORS.accent,
  track = COLORS.bg,
  height = 6,
  label,
}: {
  value: number;
  color?: string;
  track?: string;
  height?: number;
  label?: string;
}) {
  const entered = useEntered();
  const fraction = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
  return (
    <Box
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(fraction * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
      sx={{ height, borderRadius: height, background: track, overflow: "hidden", transition: transition("background-color", DURATION.slow) }}
    >
      <Box
        sx={{
          height: "100%",
          width: entered ? `${fraction * 100}%` : 0,
          background: color,
          borderRadius: height,
          transition: transition("width, background-color", DURATION.slow),
        }}
      />
    </Box>
  );
}
