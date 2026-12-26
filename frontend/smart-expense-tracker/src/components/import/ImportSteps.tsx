import { Fragment } from "react";
import { Box, Stack, Typography } from "@mui/material";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import { COLORS } from "../../theme";
import { transition } from "../../lib/motion";

const STEPS = ["Source", "Upload", "Review", "Done"];

// 1 Source, 2 Upload, 3 Review, 4 Done, joined by a rule. `step` is 1-based.
export default function ImportSteps({ step }: { step: 1 | 2 | 3 | 4 }) {
  return (
    <Stack component="ol" direction="row" alignItems="center" gap={{ xs: 0.75, sm: 1.25 }} aria-label="Import steps" sx={{ listStyle: "none", m: 0, p: 0 }}>
      {STEPS.map((label, i) => {
        const n = i + 1;
        const done = n < step || step === 4;
        const active = n === step && !done;
        return (
          <Fragment key={label}>
            {i > 0 && <Box aria-hidden sx={{ flex: "0 1 40px", minWidth: 10, height: "1px", background: n <= step ? COLORS.faint : COLORS.border }} />}
            <Stack component="li" direction="row" alignItems="center" gap={0.75} aria-current={n === step ? "step" : undefined} sx={{ flexShrink: 0 }}>
              <Box
                sx={{
                  width: 20,
                  height: 20,
                  borderRadius: "50%",
                  display: "grid",
                  placeItems: "center",
                  fontSize: 12,
                  fontWeight: 600,
                  border: `1px solid ${active ? COLORS.ink : done ? COLORS.positiveSoft : COLORS.border}`,
                  background: active ? COLORS.ink : done ? COLORS.positiveSoft : "transparent",
                  color: active ? COLORS.bg : done ? COLORS.positive : COLORS.muted,
                  transition: transition("background-color, color, border-color"),
                }}
              >
                {done ? <CheckRoundedIcon sx={{ fontSize: 14 }} /> : n}
              </Box>
              <Typography fontSize={13} fontWeight={n === step ? 600 : 500} color={n === step ? COLORS.ink : COLORS.muted}>
                {label}
              </Typography>
            </Stack>
          </Fragment>
        );
      })}
    </Stack>
  );
}
