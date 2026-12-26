import { type ReactNode } from "react";
import { Box, Stack, Typography } from "@mui/material";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import UndoRoundedIcon from "@mui/icons-material/UndoRounded";
import Panel from "../Panel";
import { COLORS } from "../../theme";

// The page body after an import, or for a finished one opened later: what happened,
// and what to do next.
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
      <Stack alignItems="center" textAlign="center" py={{ xs: 3, md: 5 }} px={{ xs: 0, sm: 2 }} gap={1}>
        <Box
          sx={{
            width: 48,
            height: 48,
            borderRadius: "50%",
            display: "grid",
            placeItems: "center",
            mb: 1,
            background: done ? COLORS.positiveSoft : COLORS.bg,
            color: done ? COLORS.positive : COLORS.muted,
          }}
        >
          {done ? <CheckRoundedIcon sx={{ fontSize: 24 }} /> : <UndoRoundedIcon sx={{ fontSize: 24 }} />}
        </Box>
        <Typography component="h2" fontSize={20} fontWeight={600} color={COLORS.ink}>
          {title}
        </Typography>
        {body && (
          <Typography fontSize={14} color={COLORS.muted} maxWidth={460}>
            {body}
          </Typography>
        )}
        <Stack direction={{ xs: "column", sm: "row" }} gap={1.25} mt={2} alignItems="stretch" sx={{ width: { xs: "100%", sm: "auto" } }}>
          {actions}
        </Stack>
      </Stack>
    </Panel>
  );
}
