import { Box, Stack, Typography } from "@mui/material";
import ArrowUpwardRoundedIcon from "@mui/icons-material/ArrowUpwardRounded";
import ArrowDownwardRoundedIcon from "@mui/icons-material/ArrowDownwardRounded";
import type { WhatIfResult } from "../../api/types";
import { AnimatedNumber } from "../motion";
import { statStripSx } from "../styles";
import { formatINRCompact, formatRupees, formatRupeesSigned } from "../../lib/format";
import { COLORS, FONT_MONO } from "../../theme";
import { horizonLabel } from "./WhatIfDraft";

// The compare strip: baseline → scenario for three numbers, with the difference
// under each (DESIGN.md §4.10 feature 4). Equal values show just the one number.

const compact = (n: number) => formatINRCompact(Math.round(n));
const signedCompact = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${formatINRCompact(Math.abs(Math.round(n)))}`;
const months = (n: number) => n.toFixed(1);
const signedMonths = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(1)} months`;

function Difference({ value, format, showScenario }: { value: number | null; format: (n: number) => string; showScenario: boolean }) {
  if (!showScenario || value === null) {
    return (
      <Typography fontSize={12.5} color={COLORS.muted}>
        {showScenario ? "Can't compare" : "Today's path"}
      </Typography>
    );
  }
  if (value === 0) {
    return (
      <Typography fontSize={12.5} color={COLORS.muted}>
        No change
      </Typography>
    );
  }
  const Icon = value > 0 ? ArrowUpwardRoundedIcon : ArrowDownwardRoundedIcon;
  return (
    <Stack direction="row" alignItems="center" gap={0.25} sx={{ color: value > 0 ? COLORS.accent : COLORS.negative }}>
      <Icon sx={{ fontSize: 13 }} aria-hidden />
      <Typography fontSize={12.5} fontWeight={600} sx={{ fontVariantNumeric: "tabular-nums" }}>
        {format(value)}
      </Typography>
    </Stack>
  );
}

function CompareStat({
  label,
  baseline,
  scenario,
  format,
  diffFormat,
  unit,
  showScenario,
}: {
  label: string;
  baseline: number | null;
  scenario: number | null;
  format: (n: number) => string;
  diffFormat: (n: number) => string;
  unit?: string;
  showScenario: boolean;
}) {
  const value = (n: number | null) => (n === null ? "Not known" : <AnimatedNumber value={n} format={format} />);
  // Compare what's shown, so 4.21 and 4.24 months both reading "4.2" count as equal.
  const same = baseline === scenario || (baseline !== null && scenario !== null && format(baseline) === format(scenario));
  const diff = baseline === null || scenario === null ? null : same ? 0 : scenario - baseline;
  return (
    <Box minWidth={0}>
      <Typography fontSize={13} fontWeight={500} color={COLORS.muted}>
        {label}
      </Typography>
      <Typography
        fontFamily={FONT_MONO}
        fontSize={{ xs: 16, md: 17 }}
        fontWeight={600}
        color={COLORS.ink}
        lineHeight={1.3}
        mt={0.5}
        mb={0.25}
        sx={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}
      >
        {showScenario && !same ? (
          <>
            {value(baseline)}
            <Box component="span" sx={{ color: COLORS.faint, mx: 0.75 }} aria-label="to">
              →
            </Box>
            {value(scenario)}
          </>
        ) : (
          value(showScenario ? scenario : baseline)
        )}
        {unit && (
          <Box component="span" sx={{ fontFamily: "inherit", fontSize: 13, fontWeight: 500, color: COLORS.muted, ml: 0.5 }}>
            {unit}
          </Box>
        )}
      </Typography>
      <Difference value={diff} format={diffFormat} showScenario={showScenario} />
    </Box>
  );
}

export default function WhatIfCompare({ result, showScenario }: { result: WhatIfResult; showScenario: boolean }) {
  const at = horizonLabel(result.horizon_months);
  return (
    <Stack direction="row" sx={{ ...statStripSx, borderLeft: "none", pl: 0 }}>
      <CompareStat
        label="Left each month"
        baseline={result.baseline.surplus_monthly}
        scenario={result.scenario.surplus_monthly}
        format={formatRupees}
        diffFormat={formatRupeesSigned}
        showScenario={showScenario}
      />
      <CompareStat
        label={`Emergency fund at ${at}`}
        baseline={result.emergency_months.baseline}
        scenario={result.emergency_months.scenario}
        format={months}
        diffFormat={signedMonths}
        unit="months"
        showScenario={showScenario}
      />
      <CompareStat
        label={`Invested in ${at}`}
        baseline={result.invested_at_horizon.baseline}
        scenario={result.invested_at_horizon.scenario}
        format={compact}
        diffFormat={signedCompact}
        showScenario={showScenario}
      />
    </Stack>
  );
}
