import { type ReactNode } from "react";
import { Box, Stack, Typography } from "@mui/material";
import { keyframes } from "@mui/material/styles";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import UndoRoundedIcon from "@mui/icons-material/UndoRounded";
import Panel from "../Panel";
import { COLORS, FONT_SERIF } from "../../theme";
import { DURATION, EASE } from "../../lib/motion";

const popIn = keyframes`
  from { opacity: 0; transform: scale(0.6); }
  to { opacity: 1; transform: none; }
`;

// The page body after an import (or for a finished one opened later): a mark that
// scales in once, what happened, and what to do next.
export default function DoneState({
  title,
  body,
  actions,
  tone = "done",
}: {
  title: ReactNode;
  body?: ReactNode;
  actions: ReactNode;
  tone?: "done" | "undone";
}) {
  const done = tone === "done";
  return (
    <Panel>
      <Stack alignItems="center" textAlign="center" py={{ xs: 4, md: 6 }} px={{ xs: 0, sm: 2 }} gap={1.25}>
        <Box
          sx={{
            width: 56,
            height: 56,
            borderRadius: "50%",
            display: "grid",
            placeItems: "center",
            mb: 1.5,
            background: done ? COLORS.accent : COLORS.bg,
            border: done ? "none" : `1px solid ${COLORS.border}`,
            color: done ? COLORS.surface : COLORS.muted,
            animation: `${popIn} ${DURATION.base}ms ${EASE.standard} both`,
            animationDelay: "80ms",
            "@media (prefers-reduced-motion: reduce)": { animation: "cs-fade 100ms linear both" },
          }}
        >
          {done ? <CheckRoundedIcon sx={{ fontSize: 30 }} /> : <UndoRoundedIcon sx={{ fontSize: 26 }} />}
        </Box>
        <Typography component="h2" fontFamily={FONT_SERIF} fontSize={{ xs: 22, md: 26 }} fontWeight={500} color={COLORS.ink} sx={{ fontVariantNumeric: "tabular-nums" }}>
          {title}
        </Typography>
        {body && (
          <Typography fontSize={14.5} color={COLORS.muted} maxWidth={460} lineHeight={1.55}>
            {body}
          </Typography>
        )}
        <Stack direction={{ xs: "column", sm: "row" }} gap={1.25} mt={2.5} alignItems="stretch" sx={{ width: { xs: "100%", sm: "auto" } }}>
          {actions}
        </Stack>
      </Stack>
    </Panel>
  );
}
