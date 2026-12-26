import { formatINRCompact } from "../lib/format";
import { COLORS } from "../theme";

// What every chart shares: quiet axes, and a tooltip that looks like the app and
// jumps straight to the pointer (recharts slides it around by default).
//   <XAxis {...axis} dataKey="label" />
//   <YAxis {...rupeeAxis(highest)} />
//   <ChartTooltip {...tooltip} />
export const axis = { axisLine: false, tickLine: false, tick: { fill: COLORS.muted, fontSize: 12 } } as const;

// Gridlines at round amounts, at most 4 steps up to the first one at or above `max`.
// recharts' own choice (₹35K, ₹70K, ₹1.05L) can't be written short without rounding,
// so its labels were wrong.
export function roundTicks(max: number) {
  if (!(max > 0)) return [0];
  const unit = 10 ** Math.floor(Math.log10(max / 4));
  const step = unit * [1, 2, 2.5, 5, 10].find((n) => n * unit * 4 >= max)!;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}

export function rupeeAxis(max: number) {
  const ticks = roundTicks(max);
  return { ...axis, width: 52, ticks, domain: [0, ticks[ticks.length - 1] || 1], tickFormatter: formatINRCompact };
}

export const tooltipBox = {
  background: COLORS.surface,
  border: `1px solid ${COLORS.border}`,
  borderRadius: 4,
  boxShadow: "none",
  padding: "8px 12px",
  fontSize: 13,
  color: COLORS.ink,
} as const;

export const tooltip = { isAnimationActive: false, contentStyle: tooltipBox, itemStyle: { padding: 0, color: COLORS.ink }, labelStyle: { color: COLORS.muted, marginBottom: 2 } } as const;
