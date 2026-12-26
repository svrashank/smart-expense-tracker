import { Link as RouterLink } from "react-router-dom";
import { Box, Typography } from "@mui/material";
import type { MoneyMove } from "../../api/types";
import { COLORS } from "../../theme";

// Small pieces shared by NextMovePanel (Overview) and NextMoveTab (Insights).

// The step number in a small ruled circle. Hidden from screen readers: the steps are
// an ordered list, which already says the number.
export function StepNumber({ step }: { step: number }) {
  return (
    <Box
      aria-hidden
      sx={{
        width: 22,
        height: 22,
        borderRadius: "50%",
        border: `1px solid ${COLORS.border}`,
        display: "grid",
        placeItems: "center",
        flexShrink: 0,
        fontSize: 12,
        fontWeight: 600,
        color: COLORS.ink,
        lineHeight: 1,
      }}
    >
      {step}
    </Box>
  );
}

// "Pay card bill": the link that takes you to where the step happens.
export function MoveAction({ action }: { action: NonNullable<MoneyMove["action"]> }) {
  return (
    <Typography component={RouterLink} to={action.to} fontSize={13} fontWeight={600} sx={{ display: "inline-flex", alignItems: "center", minHeight: 40 }}>
      {action.label}
    </Typography>
  );
}
