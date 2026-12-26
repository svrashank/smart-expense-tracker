import { type ReactNode } from "react";
import { Box, Stack, Typography } from "@mui/material";
import { COLORS } from "../theme";

// Nothing here yet: say what belongs here and offer the way to add it.
export default function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: ReactNode;
  title: string;
  body?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <Stack alignItems="center" textAlign="center" py={6} px={2} gap={0.75}>
      {icon && <Box sx={{ color: COLORS.faint, lineHeight: 0, mb: 1, "& svg": { fontSize: 24 } }}>{icon}</Box>}
      <Typography fontSize={16} fontWeight={600} color={COLORS.ink}>
        {title}
      </Typography>
      {body && (
        <Typography fontSize={14} color={COLORS.muted} maxWidth={400}>
          {body}
        </Typography>
      )}
      {action && <Box mt={1.5}>{action}</Box>}
    </Stack>
  );
}
