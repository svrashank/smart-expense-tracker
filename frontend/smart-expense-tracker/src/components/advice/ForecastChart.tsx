import { memo, useMemo } from "react";
import { Box, Stack, Typography } from "@mui/material";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { MonthForecast } from "../../api/types";
import { useChartMotion } from "../../hooks/useDrawIn";
import { formatDate, formatRupees, parseDateKey } from "../../lib/format";
import { axis, rupeeAxis, tooltipBox } from "../chart";
import { budgetComparison, formatRange } from "./ForecastFormat";
import { COLORS, tint } from "../../theme";

const BAND = tint(COLORS.ink, 0.14);

interface Row {
  day: number;
  date: string;
  actual: number | null;
  projected: number | null;
  band: [number, number] | null; // likely range, fanned out from today
}

// Builds the chart rows. The contract gives the likely range only at month end, so
// the band fans out linearly from today's actual (DESIGN.md §4.10 feature 2):
//   band(d) = a + (projected(d) − a) × (low or high − a) / (projected_end − a)
function buildRows(f: MonthForecast) {
  const todayIndex = f.daily.reduce((last, d, i) => (d.actual !== null ? i : last), -1);
  const anchor = todayIndex >= 0 ? f.daily[todayIndex].actual! : 0; // a future month starts from nothing
  const last = f.daily.length - 1;
  const projectedEnd = f.daily[last]?.projected ?? f.projected_spend;
  const span = projectedEnd - anchor;

  const rows: Row[] = f.daily.map((d, i) => {
    const day = parseDateKey(d.date).getDate();
    // Start the dashed line at today's actual, so the two lines join.
    const projected = i === todayIndex ? d.actual : d.projected;
    let band: [number, number] | null = null;
    if (i >= todayIndex && projected !== null) {
      // With nothing left to spend the ratio is undefined; fan out by days instead.
      const t = span !== 0 ? (projected - anchor) / span : last > todayIndex ? (i - todayIndex) / (last - todayIndex) : 1;
      band = [anchor + t * (f.projected_low - anchor), anchor + t * (f.projected_high - anchor)];
    }
    return { day, date: d.date, actual: d.actual, projected, band };
  });

  const peak = Math.max(f.projected_high, budgetComparison(f)?.covered ? (f.budget_total ?? 0) : 0, ...rows.map((r) => Math.max(r.actual ?? 0, r.projected ?? 0)));
  return { rows, todayDay: todayIndex >= 0 ? rows[todayIndex].day : null, lastIndex: last, projectedEnd, peak };
}

function LegendKey({ label, dashed = false, band = false }: { label: string; dashed?: boolean; band?: boolean }) {
  const swatch = band
    ? { height: 8, background: BAND }
    : dashed
      ? { height: 2, backgroundImage: `linear-gradient(to right, ${COLORS.ink} 50%, transparent 50%)`, backgroundSize: "6px 2px" }
      : { height: 2, background: COLORS.ink };
  return (
    <Stack direction="row" alignItems="center" gap={0.75}>
      <Box sx={{ width: 14, borderRadius: 1, ...swatch }} />
      <Typography fontSize={13} color={COLORS.muted}>
        {label}
      </Typography>
    </Stack>
  );
}

// The direct label at the end of the projected line, cloned by recharts per point.
function EndLabel({
  index,
  lastIndex,
  text,
  x,
  y,
  viewBox,
}: {
  index?: number;
  lastIndex: number;
  text: string;
  x?: number | string;
  y?: number | string;
  viewBox?: { x?: number; y?: number };
}) {
  const px = Number(viewBox?.x ?? x);
  const py = Number(viewBox?.y ?? y);
  if (index !== lastIndex || !Number.isFinite(px) || !Number.isFinite(py)) return null;
  return (
    <text x={px} y={py - 10} textAnchor="end" fill={COLORS.ink} fontSize={12} fontWeight={600}>
      {text}
    </text>
  );
}

function TooltipBody({ row, isLast, range }: { row: Row; isLast: boolean; range: string }) {
  const spent = row.actual !== null;
  return (
    <Box style={tooltipBox}>
      <Box sx={{ color: COLORS.muted, mb: 0.25 }}>{formatDate(row.date)}</Box>
      <Box>
        {spent ? "Spent" : "Projected"} {formatRupees((spent ? row.actual : row.projected) ?? 0)}
      </Box>
      {isLast && !spent && <Box sx={{ color: COLORS.muted }}>Likely {range}</Box>}
    </Box>
  );
}

function ForecastChart({ forecast, height }: { forecast: MonthForecast; height: number }) {
  const motion = useChartMotion(forecast);
  const { rows, todayDay, lastIndex, projectedEnd, peak } = useMemo(() => buildRows(forecast), [forecast]);
  const lastDay = rows[lastIndex]?.day ?? 30;
  const ticks = [1, 8, 15, 22, 29].filter((d) => d <= lastDay);
  const range = formatRange(forecast.projected_low, forecast.projected_high);
  // Only draw the budget against total spending when budgets cover every category.
  const cmp = budgetComparison(forecast);
  const budget = cmp?.covered ? cmp.budget : null;
  // Keep the budget label clear of the end label when the two sit close together.
  const budgetNearEnd = budget !== null && Math.abs(budget - projectedEnd) < peak * 0.12;
  // The label sits left of the Today line late in the month, so it isn't cut off.
  const todayLate = todayDay !== null && todayDay > lastDay * 0.75;

  const summary =
    `Spending this month: ${formatRupees(forecast.spent_so_far)} so far, heading for about ${formatRupees(forecast.projected_spend)} ` +
    `(likely ${range})${budget !== null ? ` against a budget of ${formatRupees(budget)}` : ""}.`;

  return (
    <Box>
      <Box role="img" aria-label={summary} sx={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 18, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={COLORS.border} />
            <XAxis
              type="number"
              dataKey="day"
              domain={[1, lastDay]}
              ticks={ticks}
              {...axis}
              dy={8}
            />
            <YAxis {...rupeeAxis(peak * 1.05)} />
            <ChartTooltip
              cursor={{ stroke: COLORS.faint, strokeWidth: 1 }}
              isAnimationActive={false}
              content={(props) => {
                const row = props.active ? (props.payload?.[0]?.payload as Row | undefined) : undefined;
                return row ? <TooltipBody row={row} isLast={row.day === lastDay} range={range} /> : null;
              }}
            />
            <Area
              dataKey="band"
              name="Likely range"
              stroke="none"
              fill={BAND}
              fillOpacity={1}
              activeDot={false}
              {...motion}
            />
            {budget !== null && (
              <ReferenceLine
                y={budget}
                stroke={COLORS.faint}
                strokeWidth={1}
                strokeDasharray="4 4"
                label={{
                  value: `Budget ${formatRupees(budget)}`,
                  position: budgetNearEnd ? "insideBottomLeft" : "insideTopRight",
                  fill: COLORS.muted,
                  fontSize: 12,
                }}
              />
            )}
            {todayDay !== null && (
              <ReferenceLine
                x={todayDay}
                stroke={COLORS.border}
                strokeWidth={1}
                label={{ value: "Today", position: todayLate ? "insideBottomRight" : "insideBottomLeft", fill: COLORS.muted, fontSize: 12 }}
              />
            )}
            <Line dataKey="actual" name="Spent" stroke={COLORS.ink} strokeWidth={2} dot={false} activeDot={{ r: 4, fill: COLORS.ink, stroke: COLORS.surface, strokeWidth: 2 }} {...motion} />
            <Line
              dataKey="projected"
              name="Projected"
              stroke={COLORS.ink}
              strokeWidth={2}
              strokeDasharray="4 4"
              dot={false}
              activeDot={{ r: 4, fill: COLORS.surface, stroke: COLORS.ink, strokeWidth: 2 }}
              label={<EndLabel lastIndex={lastIndex} text={formatRupees(projectedEnd)} />}
              {...motion}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </Box>
      <Stack direction="row" gap={2} mt={1.5} flexWrap="wrap">
        {todayDay !== null && <LegendKey label="Spent" />}
        <LegendKey label="Projected" dashed />
        <LegendKey label="Likely range" band />
      </Stack>
    </Box>
  );
}

// Cumulative spend this month: what's spent (solid), where it's heading (dashed),
// the likely range (band), the budget and today. One y-axis. Spec: DESIGN.md §4.10.
export default memo(ForecastChart);
