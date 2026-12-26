import { Box, Tooltip } from "@mui/material";
import Meter from "../Meter";
import { useDrawIn } from "../../hooks/useDrawIn";
import { useEntered } from "../../hooks/useEntered";
import { DURATION, transition } from "../../lib/motion";
import { COLORS } from "../../theme";

// A target marker on a bar, like the even-pace tick on Budgets. `at` is 0..1.
export function TargetTick({ at, label, overhang = 3 }: { at: number; label: string; overhang?: number }) {
  return (
    <Tooltip title={label}>
      <Box
        aria-hidden
        sx={{
          position: "absolute",
          top: -overhang,
          bottom: -overhang,
          left: `${Math.max(0, Math.min(1, at)) * 100}%`,
          width: 2,
          ml: "-1px",
          background: COLORS.ink,
          borderRadius: 1,
          opacity: 0.55,
        }}
      />
    </Tooltip>
  );
}

// A Meter with target ticks on it.
export function TargetMeter({
  value,
  color,
  height = 6,
  ticks = [],
  label,
}: {
  value: number;
  color?: string;
  height?: number;
  ticks?: { at: number; label: string }[];
  label?: string;
}) {
  return (
    <Box position="relative">
      <Meter value={value} color={color} height={height} label={label} />
      {ticks.map((t) => (
        <TargetTick key={t.label} at={t.at} label={t.label} />
      ))}
    </Box>
  );
}

export interface Segment {
  key: string;
  share: number; // % of the whole bar, 0..100
  color: string;
  label: string; // tooltip text
}

// A stacked bar (needs/wants/savings, asset allocation). It fills from the left the
// first time its page is opened; after that each segment only moves to a new width.
// Ticks mark targets.
export function SegmentBar({
  segments,
  ticks = [],
  height = 10,
  label,
}: {
  segments: Segment[];
  ticks?: { at: number; label: string }[];
  height?: number;
  label?: string;
}) {
  const entered = useEntered(useDrawIn());
  const shown = segments.filter((s) => s.share > 0);
  return (
    <Box position="relative" role="img" aria-label={label ?? shown.map((s) => s.label).join(", ")}>
      <Box sx={{ height, borderRadius: "3px", background: COLORS.fillSubtle, overflow: "hidden" }}>
        <Box sx={{ display: "flex", height: "100%", width: entered ? "100%" : 0, transition: transition("width", DURATION.settle) }}>
          {shown.map((s, i) => (
            <Tooltip key={s.key} title={s.label}>
              <Box
                sx={{
                  width: `${s.share}%`,
                  flexShrink: 0,
                  background: s.color,
                  // A gap of the card colour between segments.
                  borderRight: i < shown.length - 1 ? `2px solid ${COLORS.surface}` : "none",
                  transition: transition("width", DURATION.settle),
                }}
              />
            </Tooltip>
          ))}
        </Box>
      </Box>
      {ticks.map((t) => (
        <TargetTick key={t.label} at={t.at} label={t.label} overhang={4} />
      ))}
    </Box>
  );
}
