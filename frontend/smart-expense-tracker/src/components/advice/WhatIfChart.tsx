import { memo } from "react";
import { Box, Stack, Typography } from "@mui/material";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { WhatIfResult } from "../../api/types";
import { useChartMotion } from "../../hooks/useDrawIn";
import { formatINRCompact, formatRupees, formatRupeesSigned } from "../../lib/format";
import { COLORS } from "../../theme";
import { axis, rupeeAxis, tooltipBox } from "../chart";
import { formatMonthYear } from "./WhatIfDraft";

type Point = WhatIfResult["series"][number];

const HEIGHT = 260;

function LegendKey({ dashed, color, label }: { dashed?: boolean; color: string; label: string }) {
  return (
    <Stack direction="row" alignItems="center" gap={0.75}>
      <Box sx={{ width: 16, borderTop: `2px ${dashed ? "dashed" : "solid"} ${color}` }} />
      <Typography fontSize={13} color={COLORS.muted}>
        {label}
      </Typography>
    </Stack>
  );
}

// Year ticks: each January (or every few years on long horizons). Short horizons
// get half-year ticks so the axis isn't empty.
function xTicks(series: Point[]) {
  if (series.length <= 24) {
    const idx = series.flatMap((p, i) => (p.month.endsWith("-01") || p.month.endsWith("-07") ? [i] : []));
    // Start at the first month too, unless it would crowd the next tick.
    if (idx[0] === undefined || idx[0] >= 3) idx.unshift(0);
    return idx.map((i) => series[i].month);
  }
  const januaries = series.filter((p) => p.month.endsWith("-01")).map((p) => p.month);
  const step = Math.max(1, Math.ceil(januaries.length / 6));
  return januaries.filter((_, i) => i % step === 0);
}

// Short horizons: every tick as "Jan ’27". Long ones: just the year.
const yearTick = (short: boolean) => (key: string) => (short ? formatMonthYear(key).replace(/ (\d{2})(\d{2})$/, " ’$2") : key.slice(0, 4));

// The last value of a line, in ink beside its end. `above` nudges the higher of two
// close lines up and the lower one down so the labels don't collide.
function endLabel(lastIndex: number, above: boolean) {
  return function EndLabel(props: { x?: number | string; y?: number | string; index?: number; value?: unknown }) {
    if (props.index !== lastIndex || props.x === undefined || props.y === undefined) return null;
    return (
      <text x={Number(props.x) + 6} y={Number(props.y) + (above ? -6 : 14)} fill={COLORS.ink} fontSize={12}>
        {formatINRCompact(Number(props.value))}
      </text>
    );
  };
}

function ChartTooltip({ active, payload, showScenario }: { active?: boolean; payload?: readonly { payload?: Point }[]; showScenario: boolean }) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  const diff = point.scenario - point.baseline;
  const row = (label: string, value: string, color: string = COLORS.ink) => (
    <Stack direction="row" justifyContent="space-between" gap={2}>
      <Box color={COLORS.muted}>{label}</Box>
      <Box color={color}>{value}</Box>
    </Stack>
  );
  return (
    <Box style={{ ...tooltipBox, minWidth: 190 }}>
      <Box fontWeight={600} mb={0.25}>
        {formatMonthYear(point.month)}
      </Box>
      {row("Today's path", formatRupees(point.baseline))}
      {showScenario && row("With changes", formatRupees(point.scenario))}
      {showScenario && row("Difference", diff === 0 ? "No change" : formatRupeesSigned(diff), diff > 0 ? COLORS.positive : diff < 0 ? COLORS.negative : COLORS.muted)}
    </Box>
  );
}

function WhatIfChart({ series, showScenario }: { series: Point[]; showScenario: boolean }) {
  const motion = useChartMotion(series);
  const last = series[series.length - 1];
  const scenarioOnTop = !last || last.scenario >= last.baseline;
  const lastIndex = series.length - 1;
  const highest = Math.max(0, ...series.flatMap((p) => (showScenario ? [p.baseline, p.scenario] : [p.baseline])));
  const short = series.length <= 24;
  const summary = last
    ? `Invested value over time. Today's path ends at ${formatRupees(last.baseline)}${showScenario ? `, with changes at ${formatRupees(last.scenario)}` : ""}.`
    : "Invested value over time.";

  return (
    <Box>
      <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" columnGap={2} rowGap={1} mb={1.5}>
        <Typography fontSize={13} fontWeight={500} color={COLORS.muted}>
          Invested value
        </Typography>
        <Stack direction="row" gap={2} flexWrap="wrap">
          {showScenario && <LegendKey color={COLORS.accent} label="With changes" />}
          <LegendKey dashed color={COLORS.muted} label="Today's path" />
        </Stack>
      </Stack>
      <Box sx={{ height: HEIGHT }} role="img" aria-label={summary}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={series} margin={{ top: 12, right: 64, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={COLORS.border} />
            <XAxis {...axis} dataKey="month" ticks={xTicks(series)} tickFormatter={yearTick(short)} dy={8} interval={0} />
            <YAxis {...rupeeAxis(highest)} />
            <Tooltip
              isAnimationActive={false}
              cursor={{ stroke: COLORS.faint, strokeWidth: 1 }}
              content={({ active, payload }) => <ChartTooltip active={active} payload={payload as readonly { payload?: Point }[]} showScenario={showScenario} />}
            />
            <Line
              type="monotone"
              dataKey="baseline"
              name="Today's path"
              stroke={COLORS.muted}
              strokeWidth={2}
              strokeDasharray="4 4"
              dot={false}
              activeDot={{ r: 4, fill: COLORS.muted, stroke: COLORS.surface, strokeWidth: 2 }}
              label={endLabel(lastIndex, !scenarioOnTop || !showScenario)}
              {...motion}
            />
            {showScenario && (
              <Line
                type="monotone"
                dataKey="scenario"
                name="With changes"
                stroke={COLORS.accent}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, fill: COLORS.accent, stroke: COLORS.surface, strokeWidth: 2 }}
                label={endLabel(lastIndex, scenarioOnTop)}
                {...motion}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </Box>
      {!showScenario && (
        <Typography fontSize={13} color={COLORS.muted} mt={1.5} textAlign="center">
          {/* The controls sit above the chart below lg. */}
          <Box component="span" sx={{ display: { xs: "none", lg: "inline" } }}>
            Tick a change on the left to compare.
          </Box>
          <Box component="span" sx={{ display: { xs: "inline", lg: "none" } }}>
            Tick a change above to compare.
          </Box>
        </Typography>
      )}
    </Box>
  );
}

// Invested value month by month: "Today's path" (dashed, muted) against "With
// changes" (solid, accent) on one y-axis. DESIGN.md §4.10 feature 4.
export default memo(WhatIfChart);
