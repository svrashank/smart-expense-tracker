import { IconButton, Stack, Typography } from "@mui/material";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import { COLORS } from "../../theme";

// MonthSwitcher's twin for Year in review. Stops at the current year.
export default function YearSwitcher({ year, onChange }: { year: number; onChange: (year: number) => void }) {
  const latest = new Date().getFullYear();
  return (
    <Stack
      direction="row"
      alignItems="center"
      sx={{ border: `1px solid ${COLORS.border}`, borderRadius: 1, background: COLORS.surface, height: 36.5 }}
    >
      <IconButton size="small" aria-label="Previous year" onClick={() => onChange(year - 1)} sx={{ color: COLORS.muted }}>
        <ChevronLeftRoundedIcon fontSize="small" />
      </IconButton>
      <Typography fontSize={14} fontWeight={600} color={COLORS.ink} sx={{ minWidth: 118, textAlign: "center" }} aria-live="polite">
        {year}
      </Typography>
      <IconButton
        size="small"
        aria-label="Next year"
        onClick={() => onChange(year + 1)}
        disabled={year >= latest}
        sx={{ color: COLORS.muted }}
      >
        <ChevronRightRoundedIcon fontSize="small" />
      </IconButton>
    </Stack>
  );
}
