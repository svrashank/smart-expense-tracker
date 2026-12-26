import { type ReactNode } from "react";
import { Box, Tooltip } from "@mui/material";
import { COLORS } from "../theme";

export type BadgeTone = "neutral" | "muted" | "positive" | "warning" | "negative";

const TONES: Record<BadgeTone, { bg: string; fg: string; border: string }> = {
  neutral: { bg: COLORS.bg, fg: COLORS.ink, border: COLORS.border },
  muted: { bg: COLORS.bg, fg: COLORS.muted, border: COLORS.border },
  positive: { bg: COLORS.positiveSoft, fg: COLORS.positive, border: "transparent" },
  warning: { bg: COLORS.warningSoft, fg: COLORS.warning, border: "transparent" },
  negative: { bg: COLORS.negativeSoft, fg: COLORS.negative, border: "transparent" },
};

// A small flag on a row: Duplicate, Transfer, New, Imported. With `tip`, it explains
// itself on hover and on keyboard focus.
export default function Badge({ tone = "neutral", tip, children }: { tone?: BadgeTone; tip?: ReactNode; children: ReactNode }) {
  const { bg, fg, border } = TONES[tone];
  const badge = (
    <Box
      component="span"
      tabIndex={tip ? 0 : undefined}
      sx={{
        display: "inline-flex",
        alignItems: "center",
        height: 20,
        px: 0.75,
        borderRadius: 1,
        background: bg,
        color: fg,
        border: `1px solid ${border}`,
        fontSize: 12,
        fontWeight: 600,
        whiteSpace: "nowrap",
        flexShrink: 0,
        cursor: tip ? "help" : "default",
        "&:focus-visible": { outline: `2px solid ${COLORS.accent}`, outlineOffset: 1 },
      }}
    >
      {children}
    </Box>
  );
  return tip ? (
    <Tooltip title={tip} enterTouchDelay={0} leaveTouchDelay={4000}>
      {badge}
    </Tooltip>
  ) : (
    badge
  );
}
