import { Link as RouterLink } from "react-router-dom";
import { Stack, Typography } from "@mui/material";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import { COLORS } from "../../theme";

// "These targets use defaults…" (DESIGN.md §4.10 shared rules). Callers decide when to
// show it: profile_complete === false, or the profile was never saved.
export default function ProfileNudge() {
  return (
    <Stack direction="row" alignItems="flex-start" gap={1} sx={{ background: COLORS.bg, border: `1px solid ${COLORS.border}`, borderRadius: 1, px: 1.75, py: 1.25 }}>
      <InfoOutlinedIcon aria-hidden sx={{ fontSize: 18, color: COLORS.muted, mt: "1.5px", flexShrink: 0 }} />
      <Typography fontSize={14} color={COLORS.ink}>
        These targets use defaults: a 6-month emergency fund and a salaried income.{" "}
        <RouterLink to="/settings?tab=financial-profile">Fill in your financial profile</RouterLink>
      </Typography>
    </Stack>
  );
}
