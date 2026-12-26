import { useMemo } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Box, Skeleton, Stack, Typography } from "@mui/material";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import Panel from "../Panel";
import Load from "../Load";
import { SkeletonChart, SkeletonRows } from "../Skeletons";
import { AnimatedNumber } from "../motion";
import ForecastChart from "./ForecastChart";
import UpcomingBills from "./UpcomingBills";
import { budgetComparison, formatRange, isFutureMonth, isPastMonth } from "./ForecastFormat";
import { getForecast, listCategories } from "../../api";
import type { MonthForecast } from "../../api/types";
import { useApi } from "../../hooks/useApi";
import { categoryColors } from "../../lib/categories";
import { formatDate, formatRupees } from "../../lib/format";
import { COLORS } from "../../theme";

// Projected spend against the month's budgets, as an icon plus words (never colour alone).
function BudgetStatus({ forecast }: { forecast: MonthForecast }) {
  const cmp = budgetComparison(forecast);
  if (cmp === null) {
    return (
      <Typography component={RouterLink} to="/budgets" fontSize={13} fontWeight={600} flexShrink={0}>
        Set a budget
      </Typography>
    );
  }
  // Say so when budgets don't cover everything, because the forecast above them does.
  const word = (covered: string, partly: string) => (cmp.covered ? covered : `Budgeted categories: ${partly}`);
  const status =
    cmp.projected > cmp.budget
      ? { color: COLORS.negative, icon: ErrorOutlineRoundedIcon, label: word(`${formatRupees(cmp.projected - cmp.budget)} over budget`, `${formatRupees(cmp.projected - cmp.budget)} over`) }
      : cmp.projected >= cmp.budget * 0.95
        ? { color: COLORS.warning, icon: WarningAmberRoundedIcon, label: word("Close to your budget", "close to the limit") }
        : { color: COLORS.positive, icon: CheckCircleOutlineRoundedIcon, label: word(`${formatRupees(cmp.budget - cmp.projected)} under budget`, `${formatRupees(cmp.budget - cmp.projected)} under`) };
  return (
    <Stack direction="row" alignItems="center" gap={0.5} flexShrink={0} sx={{ color: status.color }}>
      <status.icon sx={{ fontSize: 16 }} />
      <Typography component="span" fontSize={13} fontWeight={600} whiteSpace="nowrap">
        {status.label}
      </Typography>
    </Stack>
  );
}

function PanelSkeleton({ chartHeight, bills }: { chartHeight: number; bills: number }) {
  return (
    <Box aria-busy="true">
      <Skeleton variant="rounded" width={220} height={30} />
      <Skeleton variant="rounded" width="min(280px, 80%)" height={14} sx={{ mt: 1, mb: 2.5 }} />
      <SkeletonChart height={chartHeight} />
      <Box mt={2.5}>
        <SkeletonRows rows={bills} />
      </Box>
    </Box>
  );
}

// Month-end forecast (DESIGN.md §4.10 feature 2). Renders nothing for past months.
export default function ForecastPanel({ month, year, variant }: { month: number; year: number; variant: "overview" | "budgets" }) {
  const past = isPastMonth(month, year);
  const forecast = useApi(getForecast, [month, year], { enabled: !past });
  const categories = useApi(listCategories, []);
  const colors = useMemo(() => categoryColors(categories.data ?? []), [categories.data]);

  if (past) return null;

  const overview = variant === "overview";
  const chartHeight = overview ? 200 : 240;

  return (
    <Panel title="Month-end forecast" link={overview ? { label: "Budgets", to: "/budgets" } : undefined}>
      <Load of={forecast} skeleton={<PanelSkeleton chartHeight={chartHeight} bills={overview ? 2 : 3} />}>
        {(f) => (
          <>
            <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "flex-start" }} gap={1.5} mb={2}>
              <Box minWidth={0}>
                <Typography fontSize={28} fontWeight={600} color={COLORS.ink} lineHeight={1.2} letterSpacing="-0.015em">
                  <AnimatedNumber value={f.projected_spend} format={formatRupees} />
                  <Box component="span" fontSize={14} fontWeight={400} letterSpacing={0} color={COLORS.muted} ml={1}>
                    likely by {formatDate(new Date(year, month, 0))}
                  </Box>
                </Typography>
                <Typography fontSize={13} color={COLORS.muted} mt={0.5}>
                  Likely between {formatRange(f.projected_low, f.projected_high)}
                  {!isFutureMonth(month, year) && ` · ${formatRupees(f.spent_so_far)} spent so far`}
                </Typography>
              </Box>
              <BudgetStatus forecast={f} />
            </Stack>

            <ForecastChart forecast={f} height={chartHeight} />

            {!overview && (
              <Typography fontSize={12} color={COLORS.muted} mt={1.25}>
                {f.method}
              </Typography>
            )}

            <UpcomingBills bills={f.upcoming} colors={colors} limit={overview ? 3 : undefined} />
          </>
        )}
      </Load>
    </Panel>
  );
}
