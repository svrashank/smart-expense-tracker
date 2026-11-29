import { Fragment } from "react";
import { Box, Stack, Typography } from "@mui/material";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import { COLORS, FONT_MONO } from "../../theme";
import { DURATION, transition } from "../../lib/motion";

const STEPS = ["Source", "Upload", "Review", "Done"];

// ① Source ─── ② Upload ─── ③ Review ─── ④ Done. `step` is 1-based.
export default function ImportSteps({ step }: { step: 1 | 2 | 3 | 4 }) {
  return (
    <Stack component="ol" direction="row" alignItems="center" gap={{ xs: 0.75, sm: 1.25 }} aria-label="Import steps" sx={{ listStyle: "none", m: 0, p: 0 }}>
      {STEPS.map((label, i) => {
        const n = i + 1;
        const done = n < step || step === 4;
        const active = n === step;
        return (
          <Fragment key={label}>
            {i > 0 && <Box aria-hidden sx={{ flex: "0 1 40px", minWidth: 10, height: "1px", background: n <= step ? COLORS.faint : COLORS.border }} />}
            <Stack component="li" direction="row" alignItems="center" gap={0.75} aria-current={active ? "step" : undefined} sx={{ flexShrink: 0 }}>
              <Box
                sx={{
                  width: 20,
                  height: 20,
                  borderRadius: "50%",
                  display: "grid",
                  placeItems: "center",
                  fontFamily: FONT_MONO,
                  fontSize: 11,
                  fontWeight: 600,
                  border: `1px solid ${active && !done ? COLORS.ink : done ? COLORS.accentSoft : COLORS.border}`,
                  background: active && !done ? COLORS.ink : done ? COLORS.accentSoft : "transparent",
                  color: active && !done ? COLORS.bg : done ? COLORS.accent : COLORS.faint,
                  transition: transition("background-color, color, border-color", DURATION.fast),
                }}
              >
                {done ? <CheckRoundedIcon sx={{ fontSize: 13 }} /> : n}
              </Box>
              <Typography fontSize={13} fontWeight={active ? 600 : 500} color={active ? COLORS.ink : done ? COLORS.muted : COLORS.faint}>
                {label}
              </Typography>
            </Stack>
          </Fragment>
        );
      })}
    </Stack>
  );
}
