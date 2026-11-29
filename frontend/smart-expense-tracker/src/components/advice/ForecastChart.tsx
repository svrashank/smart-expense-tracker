import { useMemo } from "react";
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
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { formatDate, formatINR, formatINRCompact, parseDateKey } from "../../lib/format";
import { DURATION } from "../../lib/motion";
import { budgetComparison, formatRange } from "./ForecastFormat";
import { COLORS, FONT_MONO } from "../../theme";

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
    ? { height: 8, background: COLORS.border, opacity: 0.6 }
    : dashed
      ? { height: 2, backgroundImage: `linear-gradient(to right, ${COLORS.ink} 50%, transparent 50%)`, backgroundSize: "6px 2px" }
      : { height: 2, background: COLORS.ink };
  return (
    <Stack direction="row" alignItems="center" gap={0.75}>
      <Box sx={{ width: 14, borderRadius: 1, ...swatch }} />
      <Typography fontSize={12.5} color={COLORS.muted}>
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
    <text x={px} y={py - 10} textAnchor="end" fill={COLORS.ink} fontFamily={FONT_MONO} fontSize={12} style={{ fontVariantNumeric: "tabular-nums" }}>
      {text}
    </text>
  );
}

function TooltipBody({ row, isLast, range }: { row: Row; isLast: boolean; range: string }) {
  const spent = row.actual !== null;
  return (
    <Box
      sx={{
        background: COLORS.surface,
        border: `1px solid ${COLORS.border}`,
        borderRadius: "4px",
        px: 1.25,
        py: 0.75,
        fontFamily: FONT_MONO,
        fontSize: 12.5,
        color: COLORS.ink,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      <Box sx={{ color: COLORS.muted, mb: 0.25 }}>{formatDate(row.date)}</Box>
      <Box>
        {spent ? "Spent" : "Projected"} {formatINR(Math.round((spent ? row.actual : row.projected) ?? 0))}
      </Box>
      {isLast && !spent && <Box sx={{ color: COLORS.muted }}>Likely {range}</Box>}
    </Box>
  );
}

// Cumulative spend this month: what's spent (solid), where it's heading (dashed),
// the likely range (band), the budget and today. One y-axis. Spec: DESIGN.md §4.10.
// Round the axis top up to 1, 2, 2.5 or 5 × a power of ten, so the 4 even steps are
// round numbers (₹20K, ₹40K, … instead of ₹19.9K).
function niceCeil(n: number) {
  if (n <= 0) return 1;
  const step = 10 ** Math.floor(Math.log10(n / 4));
  const unit = [1, 2, 2.5, 5, 10].find((u) => u * step * 4 >= n) ?? 10;
  return unit * step * 4;
}

export default function ForecastChart({ forecast, height }: { forecast: MonthForecast; height: number }) {
  const reduced = useReducedMotion();
  const { rows, todayDay, lastIndex, projectedEnd, peak } = useMemo(() => buildRows(forecast), [forecast]);
  const motion = { isAnimationActive: !reduced, animationDuration: DURATION.slow, animationEasing: "ease-out" as const };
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
  const yMax = niceCeil(peak * 1.05);

  const summary =
    `Spending this month: ${formatINR(Math.round(forecast.spent_so_far))} so far, heading for about ${formatINR(Math.round(forecast.projected_spend))} ` +
    `(likely ${range})${budget !== null ? ` against a budget of ${formatINR(budget)}` : ""}.`;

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
              axisLine={false}
              tickLine={false}
              tick={{ fill: COLORS.muted, fontSize: 11.5, fontFamily: FONT_MONO }}
              dy={8}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              width={56}
              domain={[0, yMax]}
              ticks={[0, 1, 2, 3, 4].map((i) => (yMax / 4) * i)}
              tickFormatter={formatINRCompact}
              tick={{ fill: COLORS.muted, fontSize: 11.5, fontFamily: FONT_MONO }}
            />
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
              fill={COLORS.border}
              fillOpacity={0.6}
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
                  value: `Budget ${formatINR(budget)}`,
                  position: budgetNearEnd ? "insideBottomLeft" : "insideTopRight",
                  fill: COLORS.muted,
                  fontSize: 11.5,
                  fontFamily: FONT_MONO,
                }}
              />
            )}
            {todayDay !== null && (
              <ReferenceLine
                x={todayDay}
                stroke={COLORS.border}
                strokeWidth={1}
                label={{ value: "Today", position: todayLate ? "insideBottomRight" : "insideBottomLeft", fill: COLORS.muted, fontSize: 11.5 }}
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
              label={<EndLabel lastIndex={lastIndex} text={formatINR(Math.round(projectedEnd))} />}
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
