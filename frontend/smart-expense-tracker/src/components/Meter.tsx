import { Box } from "@mui/material";
import { COLORS, tint } from "../theme";
import { useDrawIn } from "../hooks/useDrawIn";
import { useEntered } from "../hooks/useEntered";
import { DURATION, transition } from "../lib/motion";

// Thin progress bar. `value` is a fraction; anything above 1 is drawn full. It fills
// the first time its page is opened, then only moves when `value` changes. The track
// is a light step of the bar's own colour.
export default function Meter({ value, color = COLORS.ink, height = 6, label }: { value: number; color?: string; height?: number; label?: string }) {
  const entered = useEntered(useDrawIn());
  const fraction = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
  return (
    <Box
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(fraction * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
      sx={{ height, borderRadius: height, background: tint(color, 0.14), overflow: "hidden", transition: transition("background-color", DURATION.settle) }}
    >
      <Box
        sx={{
          height: "100%",
          width: entered ? `${fraction * 100}%` : 0,
          background: color,
          borderRadius: height,
          transition: transition("width, background-color", DURATION.settle),
        }}
      />
    </Box>
  );
}
