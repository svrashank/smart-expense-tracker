import { Link as RouterLink } from "react-router-dom";
import { Box, Typography } from "@mui/material";
import type { MoneyMove } from "../../api/types";
import { DURATION, transition } from "../../lib/motion";
import { COLORS, FONT_MONO } from "../../theme";

// Small pieces shared by NextMovePanel (Overview) and NextMoveTab (Insights).

// The step number in a 22px paper circle. Hidden from screen readers: the steps are
// an ordered list, which already says the number.
export function StepNumber({ step }: { step: number }) {
  return (
    <Box
      aria-hidden
      sx={{
        width: 22,
        height: 22,
        borderRadius: "50%",
        background: COLORS.bg,
        border: `1px solid ${COLORS.border}`,
        display: "grid",
        placeItems: "center",
        flexShrink: 0,
        fontFamily: FONT_MONO,
        fontSize: 12,
        color: COLORS.ink,
        lineHeight: 1,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      {step}
    </Box>
  );
}

// "Pay card bill →", a router link with a 40px tap area.
export function MoveAction({ action }: { action: NonNullable<MoneyMove["action"]> }) {
  return (
    <Typography
      component={RouterLink}
      to={action.to}
      fontSize={13}
      fontWeight={600}
      color={COLORS.accent}
      sx={{
        display: "inline-flex",
        alignItems: "center",
        minHeight: 40,
        textDecoration: "none",
        transition: transition("opacity", DURATION.instant),
        "&:hover": { opacity: 0.75 },
        "&:focus-visible": { outline: `2px solid ${COLORS.accent}`, outlineOffset: 2, borderRadius: "2px" },
      }}
    >
      {action.label} →
    </Typography>
  );
}
