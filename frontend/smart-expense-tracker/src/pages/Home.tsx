import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Box, Button, Stack, Typography, useMediaQuery, useTheme } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import FileUploadOutlinedIcon from "@mui/icons-material/FileUploadOutlined";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import PageHeader from "../components/PageHeader";
import Panel from "../components/Panel";
import Load from "../components/Load";
import Stat, { Delta } from "../components/Stat";
import Segmented, { type SegmentOption } from "../components/Segmented";
import CashFlowChart, { CashFlowLegend } from "../components/CashFlowChart";
import CategoryBars from "../components/CategoryBars";
import TransactionDialog from "../components/TransactionDialog";
import { CategoryLabel } from "../components/CategoryDot";
import { SkeletonBars, SkeletonChart, SkeletonRows, SkeletonStat } from "../components/Skeletons";
import { linkButtonSx, statStripSx } from "../components/styles";
import InsightList from "../components/insights/InsightList";
import { STATUS, checkValue } from "../components/insights/checks";
import NextMovePanel from "../components/advice/NextMovePanel";
import ForecastPanel from "../components/advice/ForecastPanel";
import AlertsPanel from "../components/advice/AlertsPanel";
import {
  getCashFlow,
  getDashboardSummary,
  getInsights,
  getSpendByCategory,
  listAccounts,
  listCategories,
  listHoldings,
  listTransactions,
} from "../api";
import type { HealthCheck, Holding, TransactionType } from "../api/types";
import { combine, useApi } from "../hooks/useApi";
import { useDialog } from "../hooks/useDialog";
import { useLanded } from "../hooks/useLanded";
import { useToast } from "../context/toast";
import { displayName, useUser } from "../context/user";
import { categoryColors } from "../lib/categories";
import { formatDateTimeShort, formatINR, formatPct, formatRupees, formatRupeesSigned } from "../lib/format";
import { COLORS } from "../theme";

const TOP_CATEGORIES = 5;
const TOP_INSIGHTS = 3;
const TOP_HOLDINGS = 3;
const RECENT = 8; // together with 3 holdings, both columns end at about the same height

const TYPES: SegmentOption<TransactionType | "all">[] = [
  { value: "all", label: "All" },
  { value: "expense", label: "Expenses" },
  { value: "income", label: "Income" },
];

function greeting(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

// Shown instead of the dashboard until there's at least one transaction.
function Welcome({ onImport, onAdd }: { onImport: () => void; onAdd: () => void }) {
  return (
    <Panel sx={{ p: { xs: 3, md: 5 } }}>
      <Typography component="h2" fontSize={20} fontWeight={600} color={COLORS.ink}>
        Let's fill this in
      </Typography>
      <Typography fontSize={14} color={COLORS.muted} mt={0.75} maxWidth={560}>
        Bring in a few months of transactions and the rest of Centsible fills itself in: cash flow, budgets and insights.
      </Typography>
      <Box sx={{ display: "grid", columnGap: 6, rowGap: 4, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, mt: 4 }}>
        <Stack alignItems="flex-start" gap={1} sx={{ borderTop: `1px solid ${COLORS.ink}`, pt: 2 }}>
          <Typography fontSize={16} fontWeight={600} color={COLORS.ink}>
            Start with a bank statement
          </Typography>
          <Typography fontSize={14} color={COLORS.muted} mb={1.5}>
            Download it from net banking and drop it in. A year of transactions takes about a minute, and you check every guess before it's saved.
          </Typography>
          <Button variant="contained" startIcon={<FileUploadOutlinedIcon />} onClick={onImport} sx={{ mt: "auto" }}>
            Import a statement
          </Button>
        </Stack>
        <Stack alignItems="flex-start" gap={1} sx={{ borderTop: `1px solid ${COLORS.border}`, pt: 2 }}>
          <Typography fontSize={16} fontWeight={600} color={COLORS.ink}>
            Or add a transaction by hand
          </Typography>
          <Typography fontSize={14} color={COLORS.muted} mb={1.5}>
            Good for cash, or for trying things out before you import anything.
          </Typography>
          <Button variant="outlined" startIcon={<AddRoundedIcon />} onClick={onAdd} sx={{ mt: "auto" }}>
            Add transaction
          </Button>
        </Stack>
      </Box>
      <Stack direction="row" alignItems="flex-start" gap={1} mt={4} color={COLORS.muted}>
        <LockOutlinedIcon sx={{ fontSize: 16, mt: "2px" }} />
        <Typography fontSize={13} color="inherit">
          Statements are read on your own server and deleted right after. Nothing is sent to banks, apps or AI services.
        </Typography>
      </Stack>
    </Panel>
  );
}

const mastheadSx = { display: "flex", flexDirection: { xs: "column", md: "row" }, gap: { xs: 3, md: 6 }, alignItems: { md: "flex-end" } } as const;

function Summary() {
  const summary = useApi(getDashboardSummary, []);
  const placeholder = (
    <Box sx={mastheadSx}>
      <SkeletonStat hero />
      <Box sx={statStripSx}>
        <SkeletonStat />
        <SkeletonStat />
        <SkeletonStat />
      </Box>
    </Box>
  );
  return (
    <Panel sx={{ mb: 3 }}>
      <Load of={summary} skeleton={placeholder} sx={mastheadSx}>
        {(s) => (
          <>
            <Stat
              size="hero"
              label="Total balance"
              value={s.balance}
              format={formatRupees}
              delta={<Delta value={s.balance_change_pct} period="last month" />}
            />
            <Box sx={statStripSx}>
              <Stat label="Income this month" value={s.income} format={formatRupees} delta={<Delta value={s.income_change_pct} />} />
              <Stat label="Spent this month" value={s.expenses} format={formatRupees} delta={<Delta value={s.expenses_change_pct} goodWhen="down" />} />
              <Stat
                label="Net savings"
                value={s.income - s.expenses}
                format={formatRupees}
                valueColor={s.income < s.expenses ? COLORS.negative : COLORS.ink}
              />
            </Box>
          </>
        )}
      </Load>
    </Panel>
  );
}

function RecentTransactions({ landedClass }: { landedClass: (id: number) => string | undefined }) {
  const [type, setType] = useState<TransactionType | "all">("all");
  const recent = useApi(listTransactions, [{ type: type === "all" ? undefined : type, page: 1, page_size: RECENT }]);
  const categories = useApi(listCategories, []);
  const colors = useMemo(() => categoryColors(categories.data ?? []), [categories.data]);
  const names = useMemo(() => new Map((categories.data ?? []).map((c) => [c.id, c.name])), [categories.data]);

  return (
    <Panel title="Recent transactions" link={{ label: "View all", to: "/transactions" }}>
      <Box mb={1}>
        <Segmented label="Show" value={type} options={TYPES} onChange={setType} />
      </Box>
      <Load of={recent} skeleton={<SkeletonRows rows={RECENT} />}>
        {({ items }) =>
          items.length === 0 ? (
            <Typography color={COLORS.muted} fontSize={14} py={3}>
              Nothing here yet.
            </Typography>
          ) : (
            items.map((t) => (
              <Stack
                key={t.id}
                className={landedClass(t.id)}
                direction="row"
                justifyContent="space-between"
                alignItems="center"
                gap={2}
                sx={{ py: 1.5, borderBottom: `1px solid ${COLORS.border}`, "&:last-of-type": { borderBottom: "none", pb: 0 } }}
              >
                <Box minWidth={0}>
                  <Typography fontWeight={600} color={COLORS.ink} fontSize={14} noWrap>
                    {t.description}
                  </Typography>
                  <Typography color={COLORS.muted} fontSize={13} mt={0.25}>
                    {formatDateTimeShort(t.date)}
                  </Typography>
                </Box>
                <Stack alignItems="flex-end" gap={0.25} flexShrink={0}>
                  <Typography fontWeight={600} color={t.type === "income" ? COLORS.positive : COLORS.ink} fontSize={14}>
                    {formatINR(t.type === "income" ? t.amount : -t.amount, { sign: true })}
                  </Typography>
                  <CategoryLabel name={names.get(t.category_id) ?? ""} color={colors.get(t.category_id)} />
                </Stack>
              </Stack>
            ))
          )
        }
      </Load>
    </Panel>
  );
}

// The savings rate, as one line above the insights.
function SavingsRate({ check }: { check: HealthCheck }) {
  const status = STATUS[check.status];
  return (
    <Stack direction="row" alignItems="center" gap={1.25} sx={{ borderTop: `1px solid ${COLORS.border}`, py: 1.75 }}>
      <Box sx={{ width: 8, height: 8, mx: "5px", borderRadius: "50%", background: status.color, flexShrink: 0 }} />
      <Typography fontSize={14} fontWeight={600} color={COLORS.ink} flex={1}>
        Savings rate
      </Typography>
      <Typography fontSize={13} fontWeight={600} color={check.status === "unknown" ? COLORS.muted : status.color}>
        {status.label}
      </Typography>
      <Typography fontSize={14} fontWeight={600} color={COLORS.ink}>
        {checkValue(check)}
      </Typography>
    </Stack>
  );
}

function InsightsPanel({ month, year }: { month: number; year: number }) {
  const report = useApi(getInsights, [month, year]);
  return (
    <Panel title="Insights" subtitle="This month" link={{ label: "All insights", to: "/insights" }}>
      <Load of={report} skeleton={<SkeletonRows rows={3} />}>
        {({ checks, insights }) => {
          const savings = checks.find((c) => c.key === "savings_rate");
          return (
            <>
              {savings && <SavingsRate check={savings} />}
              <InsightList
                compact
                insights={insights.slice(0, TOP_INSIGHTS)}
                empty={
                  <Typography fontSize={14} color={COLORS.muted}>
                    Nothing stands out this month.
                  </Typography>
                }
              />
            </>
          );
        }}
      </Load>
    </Panel>
  );
}

function topHoldings(holdings: Holding[]) {
  return holdings
    .map((h) => {
      const invested = h.units * h.avg_buy_price;
      const value = h.units * h.current_price;
      return { ...h, value, gain: value - invested, gainPct: invested ? ((value - invested) / invested) * 100 : 0 };
    })
    .sort((a, b) => b.value - a.value)
    .slice(0, TOP_HOLDINGS);
}

function InvestmentsPanel() {
  const holdings = useApi(listHoldings, []);
  const [inRupees, setInRupees] = useState(false);
  return (
    <Panel title="Investments" subtitle="Your largest holdings" link={{ label: "All holdings", to: "/investments" }}>
      <Load of={holdings} skeleton={<SkeletonRows rows={TOP_HOLDINGS} divided={false} />}>
        {(rows) => (
          <Stack spacing={1.75}>
            {topHoldings(rows).map((h) => (
              <Stack key={h.id} direction="row" alignItems="baseline" justifyContent="space-between" gap={2}>
                <Box minWidth={0}>
                  <Typography fontWeight={600} color={COLORS.ink} fontSize={14} noWrap>
                    {h.symbol ?? h.name}
                  </Typography>
                  <Typography fontSize={13} color={COLORS.muted}>
                    {formatRupees(h.value)}
                  </Typography>
                </Box>
                <Typography fontSize={14} fontWeight={600} color={h.gain >= 0 ? COLORS.positive : COLORS.negative} flexShrink={0}>
                  {inRupees ? formatRupeesSigned(h.gain) : formatPct(h.gainPct, { sign: true })}
                </Typography>
              </Stack>
            ))}
            <Typography component="button" type="button" onClick={() => setInRupees((v) => !v)} sx={linkButtonSx}>
              {inRupees ? "Show gains in %" : "Show gains in ₹"}
            </Typography>
          </Stack>
        )}
      </Load>
    </Panel>
  );
}

export default function Home() {
  const user = useUser();
  const navigate = useNavigate();
  const toast = useToast();
  const landed = useLanded();
  const adder = useDialog<null>();
  const today = new Date();
  const month = today.getMonth() + 1;
  const year = today.getFullYear();
  // Two columns from lg up. In one column, alerts move up under the forecast so they
  // aren't buried below recent transactions. Rendered in one place only.
  const twoColumns = useMediaQuery(useTheme().breakpoints.up("lg"));

  const cashFlow = useApi(getCashFlow, [7]);
  const spend = useApi(getSpendByCategory, [month, year]);
  const categories = useApi(listCategories, []);
  const accounts = useApi(listAccounts, []);
  // Is there anything at all? Decides between the dashboard and the welcome panel.
  const anyTransactions = useApi(listTransactions, [{ page: 1, page_size: 1 }]);
  const firstRun = anyTransactions.data?.total === 0;

  return (
    <>
      <PageHeader
        title={`${greeting(today.getHours())}${user ? `, ${displayName(user)}` : ""}`}
        subtitle={`${today.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}. Here's where things stand.`}
        actions={
          <>
            <Button
              variant="outlined"
              startIcon={<FileUploadOutlinedIcon />}
              onClick={() => navigate("/import")}
              sx={{ display: { xs: "none", sm: "inline-flex" } }}
            >
              Import
            </Button>
            <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => adder.show(null)}>
              Add transaction
            </Button>
          </>
        }
      />

      <Summary />

      {firstRun ? (
        <Welcome onImport={() => navigate("/import")} onAdd={() => adder.show(null)} />
      ) : (
        <Stack spacing={3}>
          <NextMovePanel month={month} year={year} />

          <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: "2fr 1fr" }, alignItems: "start" }}>
            {/* ===== LEFT ===== */}
            <Stack spacing={3} useFlexGap minWidth={0}>
              <ForecastPanel month={month} year={year} variant="overview" />
              {!twoColumns && <AlertsPanel />}
              <Panel title="Cash flow" subtitle="Last 7 months" action={<CashFlowLegend />}>
                <Load of={cashFlow} skeleton={<SkeletonChart height={240} />}>
                  {(months) => <CashFlowChart months={months} />}
                </Load>
              </Panel>
              <RecentTransactions landedClass={landed.classFor} />
            </Stack>

            {/* ===== RIGHT ===== */}
            <Stack spacing={3} useFlexGap minWidth={0}>
              {twoColumns && <AlertsPanel />}
              <Panel title="Spending by category" subtitle="This month" link={{ label: "Budgets", to: "/budgets" }}>
                <Load of={combine({ spend, categories })} skeleton={<SkeletonBars rows={6} />}>
                  {(data) =>
                    data.spend.length === 0 ? (
                      <Typography color={COLORS.muted} fontSize={14}>
                        No spending yet this month.
                      </Typography>
                    ) : (
                      <CategoryBars spend={data.spend} categories={data.categories} top={TOP_CATEGORIES} />
                    )
                  }
                </Load>
              </Panel>
              <InsightsPanel month={month} year={year} />
              <InvestmentsPanel />
            </Stack>
          </Box>
        </Stack>
      )}

      <TransactionDialog
        key={adder.key}
        open={adder.open}
        categories={categories.data ?? []}
        accounts={accounts.data ?? []}
        onClose={adder.close}
        onSaved={(saved) => {
          landed.mark(saved.id);
          toast("Transaction added");
        }}
      />
    </>
  );
}
