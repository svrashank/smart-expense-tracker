import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Box, Button, Stack, Typography, useMediaQuery, useTheme } from "@mui/material";
import FileUploadOutlinedIcon from "@mui/icons-material/FileUploadOutlined";
import CalendarMonthOutlinedIcon from "@mui/icons-material/CalendarMonthOutlined";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from "recharts";
import Panel from "../Panel";
import Stat from "../Stat";
import Meter from "../Meter";
import EmptyState from "../EmptyState";
import { ErrorNotice } from "../LoadState";
import { SkeletonBars, SkeletonChart, SkeletonRows, SkeletonStat } from "../Skeletons";
import { refetchSx } from "../styles";
import { AnimatedNumber, Reveal } from "../motion";
import { getYearReview, listCategories } from "../../api";
import { useApi } from "../../hooks/useApi";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { categoryColors } from "../../lib/categories";
import { formatDate, formatINR, formatINRCompact, formatMonthShort, parseDateKey } from "../../lib/format";
import { DURATION } from "../../lib/motion";
import { COLORS, FONT_MONO, FONT_SERIF, OTHER_COLOR } from "../../theme";

const TOP_CATEGORIES = 8;

const monthLong = (key: string) => parseDateKey(`${key}-01`).toLocaleDateString("en-IN", { month: "long" });

function LegendKey({ color, label }: { color: string; label: string }) {
  return (
    <Stack direction="row" alignItems="center" gap={0.75}>
      <Box sx={{ width: 8, height: 8, borderRadius: "2px", background: color }} />
      <Typography fontSize={12.5} color={COLORS.muted}>
        {label}
      </Typography>
    </Stack>
  );
}

const statsGrid = { display: "grid", gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4, minmax(0, 1fr))" }, gap: { xs: 3, md: 4 } };

function ReviewSkeleton({ year }: { year: number }) {
  return (
    <Stack spacing={3}>
      <Panel title={`Your ${year} in money`}>
        <Box sx={statsGrid}>
          {[0, 1, 2, 3].map((i) => (
            <SkeletonStat key={i} />
          ))}
        </Box>
      </Panel>
      <Panel title="Month by month">
        <SkeletonChart height={260} />
      </Panel>
      <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: "1fr 1fr" } }}>
        <Panel title="Where it went">
          <SkeletonBars rows={6} />
        </Panel>
        <Panel title="Top merchants">
          <SkeletonRows rows={6} />
        </Panel>
      </Box>
    </Stack>
  );
}

export default function YearReview({ year }: { year: number }) {
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const narrow = useMediaQuery(useTheme().breakpoints.down("sm"));
  const review = useApi(() => getYearReview(year), [year]);
  const categories = useApi(listCategories, []);

  const colors = useMemo(() => categoryColors(categories.data ?? []), [categories.data]);
  const categoryName = useMemo(() => new Map((categories.data ?? []).map((c) => [c.id, c.name])), [categories.data]);
  const r = review.data;

  // Top categories; the tail folds into "Other" rather than taking new colours.
  const categoryRows = useMemo(() => {
    const rows = r?.by_category ?? [];
    const top = rows.slice(0, TOP_CATEGORIES).map((c) => ({
      key: String(c.category_id),
      name: categoryName.get(c.category_id) ?? "Unknown",
      amount: c.amount,
      color: colors.get(c.category_id) ?? OTHER_COLOR,
    }));
    const rest = rows.slice(TOP_CATEGORIES).reduce((n, c) => n + c.amount, 0);
    if (rest > 0) top.push({ key: "other", name: "Other", amount: rest, color: OTHER_COLOR });
    return top;
  }, [r, categoryName, colors]);

  if (review.error && !r) {
    return (
      <Panel>
        <ErrorNotice message={review.error} onRetry={review.reload} />
      </Panel>
    );
  }
  if (!r) return <ReviewSkeleton year={year} />;

  if (r.income === 0 && r.expenses === 0) {
    return (
      <Reveal>
        <Panel>
          <EmptyState
            icon={<CalendarMonthOutlinedIcon />}
            title={`Nothing recorded in ${year}`}
            body="Import a statement that covers this year to see where the money came from and where it went."
            action={
              <Button variant="contained" startIcon={<FileUploadOutlinedIcon />} onClick={() => navigate("/import")}>
                Import a statement
              </Button>
            }
          />
        </Panel>
      </Reveal>
    );
  }

  const active = r.months.filter((m) => m.income > 0 || m.expenses > 0);
  const isCurrentYear = year === new Date().getFullYear();
  const span = active.length
    ? `${monthLong(active[0].month)} to ${monthLong(active[active.length - 1].month)}${isCurrentYear ? ", so far" : ""}`
    : undefined;
  const chartData = r.months.map((m) => ({ ...m, label: formatMonthShort(m.month) }));
  const saved = r.income - r.expenses;
  const totalSpend = r.by_category.reduce((n, c) => n + c.amount, 0);
  const maxCategory = Math.max(1, ...categoryRows.map((c) => c.amount));
  const rated = r.months.filter((m) => m.income > 0).map((m) => ({ month: m.month, rate: ((m.income - m.expenses) / m.income) * 100 }));
  const toughest = rated.length >= 2 ? [...rated].sort((a, b) => a.rate - b.rate)[0] : null;
  const animate = { isAnimationActive: !reduced, animationDuration: DURATION.slow, animationEasing: "ease-out" as const };

  return (
    <Stack spacing={3} sx={refetchSx(review.loading)}>
      <Reveal index={0}>
        <Panel title={`Your ${year} in money`} subtitle={span}>
          <Box sx={statsGrid}>
            <Stat label="Earned" value={<AnimatedNumber value={r.income} format={(n) => formatINR(Math.round(n))} />} />
            <Stat label="Spent" value={<AnimatedNumber value={r.expenses} format={(n) => formatINR(Math.round(n))} />} />
            <Stat
              label="Saved"
              value={r.savings_rate === null ? "—" : <AnimatedNumber value={r.savings_rate} format={(n) => `${Math.round(n)}%`} />}
              valueColor={saved < 0 ? COLORS.negative : COLORS.ink}
              caption={`${formatINR(Math.round(saved), { sign: saved < 0 })} kept`}
            />
            <Stat
              label="Best month"
              value={r.best_month ? monthLong(r.best_month.month) : "—"}
              caption={r.best_month ? `Saved ${Math.round(r.best_month.savings_rate)}%` : undefined}
            />
          </Box>
        </Panel>
      </Reveal>

      <Reveal index={1}>
        <Panel
          title="Month by month"
          subtitle="Income and spending"
          action={
            <Stack direction="row" gap={2} mt={0.5}>
              <LegendKey color={COLORS.accent} label="Income" />
              <LegendKey color={COLORS.negative} label="Spending" />
            </Stack>
          }
        >
          <Box sx={{ height: 260, mx: { xs: -1, md: 0 } }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 5, right: 4, left: 0, bottom: 0 }} barGap={2} barCategoryGap="22%">
                <CartesianGrid vertical={false} stroke={COLORS.border} />
                <XAxis dataKey="label" interval={narrow ? 1 : 0} axisLine={false} tickLine={false} tick={{ fill: COLORS.muted, fontSize: 11.5, fontFamily: FONT_MONO }} dy={8} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={52}
                  tickFormatter={formatINRCompact}
                  tick={{ fill: COLORS.muted, fontSize: 11.5, fontFamily: FONT_MONO }}
                />
                <ChartTooltip
                  cursor={{ fill: COLORS.bg }}
                  formatter={(v) => formatINR(Math.round(Number(v)))}
                  contentStyle={{ background: COLORS.surface, borderRadius: 4, border: `1px solid ${COLORS.border}`, boxShadow: "none", fontFamily: FONT_MONO, fontSize: 12.5 }}
                  labelStyle={{ fontFamily: FONT_SERIF, color: COLORS.ink }}
                />
                <Bar dataKey="income" name="Income" fill={COLORS.accent} radius={[2, 2, 0, 0]} maxBarSize={16} {...animate} />
                <Bar dataKey="expenses" name="Spending" fill={COLORS.negative} radius={[2, 2, 0, 0]} maxBarSize={16} {...animate} />
              </BarChart>
            </ResponsiveContainer>
          </Box>
        </Panel>
      </Reveal>

      <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: "1fr 1fr" }, alignItems: "start" }}>
        <Reveal index={2}>
          <Panel
            title="Where it went"
            subtitle="Spending by category"
            link={{ label: "Transactions", to: `/transactions?type=expense&date_from=${year}-01-01&date_to=${year}-12-31` }}
          >
            <Stack spacing={2.25}>
              {categoryRows.map((c) => (
                <Box key={c.key}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" mb={0.75} gap={1}>
                    <Stack direction="row" alignItems="center" gap={1} minWidth={0}>
                      <Box sx={{ width: 7, height: 7, borderRadius: "50%", background: c.color, flexShrink: 0 }} />
                      <Typography variant="body2" color={COLORS.ink} fontWeight={500} noWrap>
                        {c.name}
                      </Typography>
                    </Stack>
                    <Stack direction="row" alignItems="baseline" gap={1.25} flexShrink={0}>
                      <Typography fontSize={12.5} fontFamily={FONT_MONO} color={COLORS.muted}>
                        {Math.round((c.amount / Math.max(1, totalSpend)) * 100)}%
                      </Typography>
                      <Typography variant="body2" fontFamily={FONT_MONO} color={COLORS.ink} fontWeight={600}>
                        {formatINR(Math.round(c.amount))}
                      </Typography>
                    </Stack>
                  </Stack>
                  <Meter value={c.amount / maxCategory} color={c.color} height={5} label={`${c.name} spending`} />
                </Box>
              ))}
            </Stack>
          </Panel>
        </Reveal>

        <Reveal index={3}>
          <Panel title="Top merchants" subtitle="Where you spent the most">
            <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0 }}>
              {r.top_merchants.map((m, i) => (
                <Stack
                  component="li"
                  key={m.description}
                  direction="row"
                  alignItems="center"
                  gap={1.5}
                  sx={{ py: 1.25, borderBottom: `1px solid ${COLORS.border}`, "&:last-of-type": { borderBottom: "none", pb: 0 } }}
                >
                  <Typography fontFamily={FONT_MONO} fontSize={12} color={COLORS.faint} width={18} textAlign="right" flexShrink={0}>
                    {i + 1}
                  </Typography>
                  <Box flex={1} minWidth={0}>
                    <Typography fontSize={14} fontWeight={600} color={COLORS.ink} noWrap>
                      {m.description}
                    </Typography>
                    <Typography fontSize={12.5} color={COLORS.muted}>
                      {m.count} payment{m.count === 1 ? "" : "s"}
                    </Typography>
                  </Box>
                  <Typography fontFamily={FONT_MONO} fontSize={14} fontWeight={600} color={COLORS.ink} flexShrink={0} sx={{ fontVariantNumeric: "tabular-nums" }}>
                    {formatINR(Math.round(m.amount))}
                  </Typography>
                </Stack>
              ))}
            </Box>
          </Panel>
        </Reveal>
      </Box>

      <Reveal index={4}>
        <Panel title="A few more facts">
          <Box sx={statsGrid}>
            <Stat
              label="Biggest one-off"
              value={r.biggest_expense ? formatINR(Math.round(r.biggest_expense.amount)) : "—"}
              caption={r.biggest_expense ? `${r.biggest_expense.description}, ${formatDate(r.biggest_expense.date)}` : "Nothing outside regular bills"}
            />
            <Stat label="Subscriptions" value={formatINR(Math.round(r.subscriptions_total))} caption="Fixed charges under ₹5,000 a month" />
            <Stat label="No-spend days" value={r.no_spend_days} caption="Days with nothing spent" />
            <Stat
              label="Toughest month"
              value={toughest ? monthLong(toughest.month) : "—"}
              caption={toughest ? `Saved ${Math.round(toughest.rate)}%` : undefined}
              valueColor={COLORS.ink}
            />
          </Box>
        </Panel>
      </Reveal>
    </Stack>
  );
}
