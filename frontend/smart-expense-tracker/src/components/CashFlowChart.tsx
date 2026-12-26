import { memo, useMemo } from "react";
import { Box, Stack, Typography, useMediaQuery, useTheme } from "@mui/material";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from "recharts";
import { axis, rupeeAxis, tooltip } from "./chart";
import { useChartMotion } from "../hooks/useDrawIn";
import { formatMonthShort, formatRupees } from "../lib/format";
import { COLORS } from "../theme";

// Money in is green; spending is plain ink, because spending isn't trouble.
const SERIES = [
  { key: "income", label: "Income", color: COLORS.positive },
  { key: "expenses", label: "Spent", color: COLORS.ink },
] as const;

export function CashFlowLegend() {
  return (
    <Stack direction="row" gap={2} mt={0.5}>
      {SERIES.map((s) => (
        <Stack key={s.key} direction="row" alignItems="center" gap={0.75}>
          <Box sx={{ width: 8, height: 8, borderRadius: "2px", background: s.color }} />
          <Typography fontSize={13} color={COLORS.muted}>
            {s.label}
          </Typography>
        </Stack>
      ))}
    </Stack>
  );
}

function CashFlowChart({ months, height = 240 }: { months: { month: string; income: number; expenses: number }[]; height?: number }) {
  const motion = useChartMotion(months);
  const narrow = useMediaQuery(useTheme().breakpoints.down("sm"));
  const data = useMemo(() => months.map((m) => ({ ...m, label: formatMonthShort(m.month) })), [months]);
  const highest = Math.max(0, ...months.flatMap((m) => [m.income, m.expenses]));
  return (
    <Box sx={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 0, left: 0, bottom: 0 }} barGap={2} barCategoryGap="24%">
          <CartesianGrid vertical={false} stroke={COLORS.border} />
          <XAxis {...axis} dataKey="label" interval={narrow && data.length > 8 ? 1 : 0} dy={8} />
          <YAxis {...rupeeAxis(highest)} />
          <ChartTooltip {...tooltip} cursor={{ fill: COLORS.fillSubtle, fillOpacity: 0.6 }} formatter={(v) => formatRupees(Number(v))} />
          {SERIES.map((s) => (
            <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={20} {...motion} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </Box>
  );
}

// Income and spending per month, side by side. Bars, not a line: each month is its
// own total, and a curve would draw values between months that never existed.
export default memo(CashFlowChart);
