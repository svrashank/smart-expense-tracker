import { type ReactNode } from "react";
import { Box, Stack, Typography } from "@mui/material";
import { ProfileAvatar } from "./DashboardLayout";
import { COLORS } from "../theme";

export default function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <Stack
      direction={{ xs: "column", sm: "row" }}
      justifyContent="space-between"
      alignItems={{ xs: "stretch", sm: "flex-start" }}
      gap={2}
      mb={4}
    >
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={2}>
        <Box>
          <Typography component="h1" fontWeight={600} fontSize={28} lineHeight={1.25} color={COLORS.ink} sx={{ letterSpacing: "-0.015em" }}>
            {title}
          </Typography>
          {subtitle && (
            <Typography fontSize={14} color={COLORS.muted} mt={0.5}>
              {subtitle}
            </Typography>
          )}
        </Box>
        <Box sx={{ display: { xs: "block", sm: "none" } }}>
          <ProfileAvatar />
        </Box>
      </Stack>
      <Stack direction="row" alignItems="center" gap={1.5} flexWrap="wrap" sx={{ display: { xs: actions ? "flex" : "none", sm: "flex" } }}>
        {actions}
        <Box sx={{ display: { xs: "none", sm: "block" } }}>
          <ProfileAvatar />
        </Box>
      </Stack>
    </Stack>
  );
}
