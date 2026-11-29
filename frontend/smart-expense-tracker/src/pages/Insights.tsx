import { useEffect } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { Box, Skeleton, Stack, Typography } from "@mui/material";
import PageHeader from "../components/PageHeader";
import Panel from "../components/Panel";
import MonthSwitcher from "../components/MonthSwitcher";
import { ErrorNotice } from "../components/LoadState";
import { refetchSx } from "../components/styles";
import { Reveal } from "../components/motion";
import PageTabs from "../components/insights/PageTabs";
import HealthChecklist, { ChecklistSkeleton } from "../components/insights/HealthChecklist";
import { InsightList } from "../components/insights/InsightCard";
import RecurringPanel from "../components/insights/RecurringPanel";
import YearReview from "../components/insights/YearReview";
import YearSwitcher from "../components/insights/YearSwitcher";
import { useInsightDismiss } from "../components/insights/useInsightDismiss";
import NextMoveTab from "../components/advice/NextMoveTab";
import WhatIfTab from "../components/advice/WhatIfTab";
import { getInsights, listRecurring } from "../api";
import { useApi } from "../hooks/useApi";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { formatMonth } from "../lib/format";
import { COLORS, FONT_MONO } from "../theme";

type TabKey = "month" | "next-move" | "what-if" | "year";

const TABS: { key: TabKey; label: string }[] = [
  { key: "month", label: "This month" },
  { key: "next-move", label: "Next move" },
  { key: "what-if", label: "What if" },
  { key: "year", label: "Year in review" },
];

// Unknown ?tab= values land on "This month".
const toTab = (value: string | null): TabKey => TABS.find((t) => t.key === value)?.key ?? "month";

// ?goal_id= (from Goals → Simulate) as a positive whole number, or null.
function toGoalId(value: string | null) {
  const n = Number(value);
  return value && Number.isInteger(n) && n > 0 ? n : null;
}

function ThisMonth({ month, year }: { month: number; year: number }) {
  const location = useLocation();
  const reduced = useReducedMotion();
  const report = useApi(() => getInsights(month, year), [month, year]);
  const recurring = useApi(listRecurring, []);
  const { hidden, dismiss } = useInsightDismiss(report.reload);

  const insights = report.data?.insights ?? [];
  const visibleCount = insights.filter((i) => !hidden.has(i.id)).length;

  // "/insights#recurring" (from a subscriptions card) scrolls to that panel once it's there.
  useEffect(() => {
    if (location.hash === "#recurring" && recurring.data) {
      document.getElementById("recurring")?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    }
  }, [location.hash, recurring.data, reduced]);

  return (
    <>
      <Reveal index={0}>
        <Panel title="Health check" subtitle={`${formatMonth(month, year)}. Open a row to see why it matters and how it's worked out.`}>
          {report.error && <ErrorNotice message={report.error} onRetry={report.reload} />}
          {!report.data && report.loading && <ChecklistSkeleton />}
          {report.data && (
            <Box sx={refetchSx(report.loading)}>
              <HealthChecklist checks={report.data.checks} month={month} year={year} />
            </Box>
          )}
        </Panel>
      </Reveal>

      <Box sx={{ display: "grid", gap: 3, mt: 3, gridTemplateColumns: { xs: "1fr", lg: "2fr 1fr" }, alignItems: "start" }}>
        <Reveal index={1}>
          <Panel
            title={
              <>
                Worth a look{" "}
                {report.data && (
                  <Box component="span" fontFamily={FONT_MONO} fontSize={14} color={COLORS.muted}>
                    ({visibleCount})
                  </Box>
                )}
              </>
            }
            subtitle="Patterns in your money, with the numbers behind them."
          >
            {report.error && !report.data && <ErrorNotice message={report.error} onRetry={report.reload} />}
            {!report.data && report.loading && (
              <Stack spacing={1.5}>
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} variant="rounded" height={92} />
                ))}
              </Stack>
            )}
            {report.data && (
              <Box sx={refetchSx(report.loading)}>
                <InsightList
                  insights={insights}
                  hidden={hidden}
                  onDismiss={dismiss}
                  limit={5}
                  empty={
                    <Typography fontSize={14} color={COLORS.muted} py={1}>
                      Nothing stands out for {formatMonth(month, year)}. The health check above still shows where things stand.
                    </Typography>
                  }
                />
              </Box>
            )}
          </Panel>
        </Reveal>

        <Reveal index={2}>
          <RecurringPanel data={recurring.data} loading={recurring.loading} error={recurring.error} onRetry={recurring.reload} />
        </Reveal>
      </Box>
    </>
  );
}

export default function Insights() {
  const [params, setParams] = useSearchParams();
  const today = new Date();
  const currentYear = today.getFullYear();
  const tab = toTab(params.get("tab"));
  const [year, month] = (params.get("month") ?? `${currentYear}-${today.getMonth() + 1}`).split("-").map(Number);
  const reviewYear = Math.min(Number(params.get("year")) || currentYear, currentYear);

  // Keeps the other params (and drops defaults), so links and reloads land on the same view.
  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([key, value]) => (value === null ? next.delete(key) : next.set(key, value)));
    setParams(next, { replace: true });
  };
  const setMonth = (m: number, y: number) => {
    const isCurrent = m === today.getMonth() + 1 && y === currentYear;
    update({ month: isCurrent ? null : `${y}-${String(m).padStart(2, "0")}` });
  };

  return (
    <>
      <PageHeader
        title="Insights"
        subtitle="How your money habits look against a few rules of thumb."
        actions={
          tab === "month" || tab === "next-move" ? (
            <MonthSwitcher month={month} year={year} onChange={setMonth} />
          ) : tab === "year" ? (
            <YearSwitcher year={reviewYear} onChange={(y) => update({ year: y === currentYear ? null : String(y) })} />
          ) : undefined
        }
      />
      <PageTabs
        value={tab}
        tabs={TABS}
        // goal_id only means something on What if, so leaving that tab drops it.
        onChange={(t) => update({ tab: t === "month" ? null : t, ...(t === "what-if" ? {} : { goal_id: null }) })}
      />
      {tab === "month" && <ThisMonth month={month} year={year} />}
      {tab === "next-move" && <NextMoveTab month={month} year={year} />}
      {tab === "what-if" && <WhatIfTab goalId={toGoalId(params.get("goal_id"))} />}
      {tab === "year" && <YearReview year={reviewYear} />}
    </>
  );
}
