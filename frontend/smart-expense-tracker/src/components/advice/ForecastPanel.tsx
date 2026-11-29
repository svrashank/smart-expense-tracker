import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Box, Skeleton, Stack, Typography } from "@mui/material";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import DonutLargeOutlinedIcon from "@mui/icons-material/DonutLargeOutlined";
import Panel from "../Panel";
import { ErrorNotice } from "../LoadState";
import { SkeletonChart, SkeletonRows } from "../Skeletons";
import { AnimatedNumber } from "../motion";
import { refetchSx } from "../styles";
import ForecastChart from "./ForecastChart";
import UpcomingBills from "./UpcomingBills";
import { budgetComparison, formatRange, isFutureMonth, isPastMonth } from "./ForecastFormat";
import { getForecast, listCategories } from "../../api";
import type { Category, MonthForecast } from "../../api/types";
import { useApi } from "../../hooks/useApi";
import { categoryColors } from "../../lib/categories";
import { formatDate, formatINR, formatRupees } from "../../lib/format";
import { DURATION, transition } from "../../lib/motion";
import { COLORS, FONT_SANS, FONT_SERIF } from "../../theme";

// What a page passes in when it already fetches the forecast itself (Budgets also
// needs `by_category`), so it isn't fetched twice. Same shape as useApi's result.
export interface ForecastState {
  data: MonthForecast | undefined;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export interface ForecastPanelProps {
  month: number;
  year: number;
  variant: "overview" | "budgets";
  /** Optional: forecast data the page already loaded. Omit it and the panel fetches its own. */
  forecast?: ForecastState;
  /** Optional: categories the page already loaded (for the bill dots). */
  categories?: Category[];
}

const STATUS = {
  over: { color: COLORS.negative, icon: ErrorOutlineRoundedIcon },
  close: { color: COLORS.warning, icon: WarningAmberRoundedIcon },
  under: { color: COLORS.accent, icon: CheckCircleOutlineRoundedIcon },
  none: { color: COLORS.muted, icon: DonutLargeOutlinedIcon },
} as const;

// Projected spend against the month's budgets, as an icon plus words (never colour alone).
function BudgetStatus({ forecast, linkToBudgets }: { forecast: MonthForecast; linkToBudgets: boolean }) {
  const navigate = useNavigate();
  const cmp = budgetComparison(forecast);
  const kind = cmp === null ? "none" : cmp.projected > cmp.budget ? "over" : cmp.projected >= cmp.budget * 0.95 ? "close" : "under";
  const scope = cmp?.covered ? "" : " in budgeted categories";
  const label =
    cmp === null
      ? "No budget set"
      : kind === "over"
        ? `${formatINR(Math.round(cmp.projected - cmp.budget))} over budget${scope}`
        : kind === "close"
          ? `Close to your budget${scope}`
          : `${formatINR(Math.round(cmp.budget - cmp.projected))} under budget${scope}`;
  const { color, icon: Icon } = STATUS[kind];
  const content = (
    <>
      <Icon sx={{ fontSize: 16 }} />
      <Typography component="span" fontSize={13} fontWeight={600} sx={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
        {label}
      </Typography>
    </>
  );
  if (kind === "none" && linkToBudgets) {
    return (
      <Box
        component="button"
        type="button"
        onClick={() => navigate("/budgets")}
        sx={{
          display: "inline-flex",
          alignItems: "center",
          alignSelf: "flex-start",
          gap: 0.5,
          flexShrink: 0,
          color,
          background: "none",
          border: "none",
          p: 0,
          minHeight: 32,
          cursor: "pointer",
          fontFamily: "inherit",
          transition: transition("color", DURATION.instant),
          "&:hover": { color: COLORS.ink },
          "&:focus-visible": { outline: `2px solid ${COLORS.accent}`, outlineOffset: 2 },
        }}
      >
        {content}
        <Typography component="span" fontSize={13} fontWeight={600}>
          →
        </Typography>
      </Box>
    );
  }
  return (
    <Stack direction="row" alignItems="center" gap={0.5} flexShrink={0} sx={{ color }}>
      {content}
    </Stack>
  );
}

// Month-end forecast (DESIGN.md §4.10 feature 2). Renders nothing for past months.
export default function ForecastPanel({ month, year, variant, forecast: external, categories: externalCategories }: ForecastPanelProps) {
  const past = isPastMonth(month, year);
  const own = useApi(() => (external || past ? Promise.resolve(undefined) : getForecast(month, year)), [month, year, Boolean(external), past]);
  const ownCategories = useApi(() => (externalCategories ? Promise.resolve(undefined) : listCategories()), [Boolean(externalCategories)]);
  const categories = externalCategories ?? ownCategories.data;
  const colors = useMemo(() => categoryColors(categories ?? []), [categories]);

  if (past) return null;

  const state: ForecastState = external ?? own;
  const f = state.data;
  const overview = variant === "overview";
  const chartHeight = overview ? 200 : 240;
  const isFuture = isFutureMonth(month, year);
  const budgetsLink = { label: "Budgets", to: isFuture ? `/budgets?month=${year}-${String(month).padStart(2, "0")}` : "/budgets" };

  return (
    <Panel title="Month-end forecast" link={overview ? budgetsLink : undefined}>
      {state.error && (
        <Box mb={f ? 2 : 0}>
          <ErrorNotice message={state.error} onRetry={state.reload} />
        </Box>
      )}

      {!f && state.loading && (
        <Box aria-busy="true">
          <Skeleton variant="rounded" width={220} height={30} />
          <Skeleton variant="rounded" width="min(280px, 80%)" height={14} sx={{ mt: 1, mb: 2.5 }} />
          <SkeletonChart height={chartHeight} />
          <Box mt={2.5}>
            <SkeletonRows rows={overview ? 2 : 3} />
          </Box>
        </Box>
      )}

      {f && (
        <Box sx={refetchSx(state.loading)}>
          <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "flex-start" }} gap={1.5} mb={2}>
            <Box minWidth={0}>
              <Typography fontFamily={FONT_SERIF} fontSize={26} fontWeight={500} color={COLORS.ink} lineHeight={1.2}>
                <AnimatedNumber value={f.projected_spend} format={formatRupees} />
                <Box component="span" fontFamily={FONT_SANS} fontSize={14} fontWeight={400} color={COLORS.muted} ml={1}>
                  likely by {formatDate(new Date(year, month, 0))}
                </Box>
              </Typography>
              <Typography fontSize={13} color={COLORS.muted} mt={0.5} sx={{ fontVariantNumeric: "tabular-nums" }}>
                Likely between {formatRange(f.projected_low, f.projected_high)}
                {!isFuture && ` · ${formatINR(Math.round(f.spent_so_far))} spent so far`}
              </Typography>
            </Box>
            <BudgetStatus forecast={f} linkToBudgets={overview} />
          </Stack>

          <ForecastChart forecast={f} height={chartHeight} />

          {!overview && (
            <Typography fontSize={12} color={COLORS.faint} mt={1.25} lineHeight={1.5}>
              {f.method}
            </Typography>
          )}

          <UpcomingBills bills={f.upcoming} colors={colors} limit={overview ? 3 : undefined} />
        </Box>
      )}
    </Panel>
  );
}
