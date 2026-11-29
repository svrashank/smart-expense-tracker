import { Link as RouterLink } from "react-router-dom";
import { Box, Link, Stack, Typography } from "@mui/material";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import { COLORS } from "../../theme";
import { DURATION, transition } from "../../lib/motion";

// "These targets use defaults…" row, DESIGN.md §4.10 shared rules. Callers decide
// when to show it (profile_complete === false, or the profile was never saved).
// The compact variant is one line of text that wraps, for Overview.
export interface ProfileNudgeProps {
  compact?: boolean;
}

const COPY = "These targets use defaults: a 6-month emergency fund and a salaried income.";

const linkSx = {
  color: COLORS.accent,
  fontWeight: 600,
  textDecoration: "none",
  whiteSpace: "nowrap",
  transition: transition("opacity", DURATION.instant),
  "&:hover": { opacity: 0.75 },
  "&:focus-visible": { outline: `2px solid ${COLORS.accent}`, outlineOffset: 2, borderRadius: "2px" },
} as const;

export default function ProfileNudge({ compact = false }: ProfileNudgeProps) {
  const link = (
    <Link component={RouterLink} to="/settings?tab=financial-profile" sx={linkSx}>
      Fill in your financial profile →
    </Link>
  );

  if (compact) {
    return (
      <Stack
        direction="row"
        alignItems="flex-start"
        gap={1}
        sx={{ background: COLORS.bg, borderRadius: "4px", px: 1.5, py: 1, minHeight: 40 }}
      >
        <InfoOutlinedIcon sx={{ fontSize: 16, color: COLORS.muted, mt: "2px", flexShrink: 0 }} aria-hidden />
        <Typography fontSize={12.5} color={COLORS.ink} lineHeight={1.5}>
          {COPY} {link}
        </Typography>
      </Stack>
    );
  }

  return (
    <Stack
      direction={{ xs: "column", sm: "row" }}
      alignItems={{ xs: "flex-start", sm: "center" }}
      justifyContent="space-between"
      columnGap={2}
      rowGap={0.5}
      sx={{ background: COLORS.bg, borderRadius: "4px", px: 1.75, py: { xs: 1.25, sm: 0.5 }, minHeight: 44 }}
    >
      <Stack direction="row" alignItems="flex-start" gap={1}>
        <InfoOutlinedIcon sx={{ fontSize: 18, color: COLORS.muted, mt: "1px", flexShrink: 0 }} aria-hidden />
        <Typography fontSize={13.5} color={COLORS.ink} lineHeight={1.5}>
          {COPY}
        </Typography>
      </Stack>
      <Box sx={{ fontSize: 13.5, display: "flex", alignItems: "center", minHeight: 40, pl: { xs: 3.25, sm: 0 } }}>{link}</Box>
    </Stack>
  );
}
