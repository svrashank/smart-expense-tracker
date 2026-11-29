import { type ReactNode } from "react";
import { Box, Tooltip } from "@mui/material";
import { COLORS } from "../../theme";

export type BadgeTone = "warning" | "neutral" | "accent" | "muted" | "negative";

const TONES: Record<BadgeTone, { bg: string; fg: string }> = {
  warning: { bg: COLORS.warningSoft, fg: COLORS.warning },
  neutral: { bg: COLORS.bg, fg: COLORS.ink },
  accent: { bg: COLORS.accentSoft, fg: COLORS.accent },
  muted: { bg: COLORS.bg, fg: COLORS.muted },
  negative: { bg: COLORS.negativeSoft, fg: COLORS.negative },
};

// Small-caps flag: DUPLICATE, TRANSFER, NEW, … With `tip`, it explains itself on
// hover and on keyboard focus.
export default function Badge({ tone = "neutral", tip, children, caps = true }: { tone?: BadgeTone; tip?: ReactNode; children: ReactNode; caps?: boolean }) {
  const { bg, fg } = TONES[tone];
  const badge = (
    <Box
      component="span"
      tabIndex={tip ? 0 : undefined}
      sx={{
        display: "inline-flex",
        alignItems: "center",
        height: caps ? 18 : 22,
        px: caps ? 0.75 : 1,
        borderRadius: "3px",
        background: bg,
        color: fg,
        border: tone === "neutral" || tone === "muted" ? `1px solid ${COLORS.border}` : "1px solid transparent",
        fontSize: caps ? 10.5 : 12,
        fontWeight: caps ? 700 : 600,
        letterSpacing: caps ? "0.06em" : 0,
        textTransform: caps ? "uppercase" : "none",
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
    <Tooltip title={tip} arrow={false} enterTouchDelay={0} leaveTouchDelay={4000}>
      {badge}
    </Tooltip>
  ) : (
    badge
  );
}
