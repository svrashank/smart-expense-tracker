import { useNavigate } from "react-router-dom";
import { Box, Button, Stack, Typography } from "@mui/material";
import FileUploadOutlinedIcon from "@mui/icons-material/FileUploadOutlined";
import CalendarMonthOutlinedIcon from "@mui/icons-material/CalendarMonthOutlined";
import Panel from "../Panel";
import Stat from "../Stat";
import EmptyState from "../EmptyState";
import Load from "../Load";
import CashFlowChart, { CashFlowLegend } from "../CashFlowChart";
import CategoryBars from "../CategoryBars";
import { SkeletonBars, SkeletonChart, SkeletonRows, SkeletonStat } from "../Skeletons";
import { Sheet } from "../motion";
import { getYearReview, listCategories } from "../../api";
import type { Category, YearReview as Review } from "../../api/types";
import { combine, useApi } from "../../hooks/useApi";
import { formatDate, formatRupees, parseDateKey } from "../../lib/format";
import { COLORS } from "../../theme";

const TOP_CATEGORIES = 8;

const monthLong = (key: string) => parseDateKey(`${key}-01`).toLocaleDateString("en-IN", { month: "long" });

const statsGrid = { display: "grid", gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4, minmax(0, 1fr))" }, gap: { xs: 3, md: 4 } };

function ReviewSkeleton() {
  return (
    <Stack spacing={3}>
      <Panel title="The year in money">
        <Box sx={statsGrid}>
          {[0, 1, 2, 3].map((i) => (
            <SkeletonStat key={i} />
          ))}
        </Box>
      </Panel>
      <Panel title="Month by month">
        <SkeletonChart height={240} />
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

function NothingRecorded({ year }: { year: number }) {
  const navigate = useNavigate();
  return (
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
  );
}

function ReviewBody({ year, review: r, categories }: { year: number; review: Review; categories: Category[] }) {
  if (r.income === 0 && r.expenses === 0) return <NothingRecorded year={year} />;

  const active = r.months.filter((m) => m.income > 0 || m.expenses > 0);
  const isCurrentYear = year === new Date().getFullYear();
  const span = active.length
    ? `${monthLong(active[0].month)} to ${monthLong(active[active.length - 1].month)}${isCurrentYear ? ", so far" : ""}`
    : undefined;
  const saved = r.income - r.expenses;
  const rated = r.months.filter((m) => m.income > 0).map((m) => ({ month: m.month, rate: ((m.income - m.expenses) / m.income) * 100 }));
  const toughest = rated.length >= 2 ? [...rated].sort((a, b) => a.rate - b.rate)[0] : null;

  return (
    <Stack spacing={3}>
      <Panel title={`Your ${year} in money`} subtitle={span}>
        <Box sx={statsGrid}>
          <Stat label="Earned" value={r.income} format={formatRupees} />
          <Stat label="Spent" value={r.expenses} format={formatRupees} />
          <Stat
            label="Saved"
            value={r.savings_rate ?? "—"}
            format={(n) => `${Math.round(n)}%`}
            valueColor={saved < 0 ? COLORS.negative : COLORS.ink}
            caption={`${formatRupees(saved)} kept`}
          />
          <Stat
            label="Best month"
            value={r.best_month ? monthLong(r.best_month.month) : "—"}
            caption={r.best_month ? `Saved ${Math.round(r.best_month.savings_rate)}%` : undefined}
          />
        </Box>
      </Panel>

      <Panel title="Month by month" subtitle="Income and spending" action={<CashFlowLegend />}>
        <CashFlowChart months={r.months} />
      </Panel>

      <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: "1fr 1fr" }, alignItems: "start" }}>
        <Panel
          title="Where it went"
          subtitle="Spending by category"
          link={{ label: "Transactions", to: `/transactions?type=expense&date_from=${year}-01-01&date_to=${year}-12-31` }}
        >
          <CategoryBars spend={r.by_category} categories={categories} top={TOP_CATEGORIES} share />
        </Panel>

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
                <Typography fontSize={12} color={COLORS.muted} width={18} textAlign="right" flexShrink={0}>
                  {i + 1}
                </Typography>
                <Box flex={1} minWidth={0}>
                  <Typography fontSize={14} fontWeight={600} color={COLORS.ink} noWrap>
                    {m.description}
                  </Typography>
                  <Typography fontSize={13} color={COLORS.muted}>
                    {m.count} payment{m.count === 1 ? "" : "s"}
                  </Typography>
                </Box>
                <Typography fontSize={14} fontWeight={600} color={COLORS.ink} flexShrink={0}>
                  {formatRupees(m.amount)}
                </Typography>
              </Stack>
            ))}
          </Box>
        </Panel>
      </Box>

      <Panel title="A few more facts">
        <Box sx={statsGrid}>
          <Stat
            label="Biggest one-off"
            value={r.biggest_expense ? formatRupees(r.biggest_expense.amount) : "—"}
            caption={r.biggest_expense ? `${r.biggest_expense.description}, ${formatDate(r.biggest_expense.date)}` : "Nothing outside regular bills"}
          />
          <Stat label="Subscriptions" value={formatRupees(r.subscriptions_total)} caption="Fixed charges under ₹5,000 a month" />
          <Stat label="No-spend days" value={r.no_spend_days} caption="Days with nothing spent" />
          <Stat
            label="Toughest month"
            value={toughest ? monthLong(toughest.month) : "—"}
            caption={toughest ? `Saved ${Math.round(toughest.rate)}%` : undefined}
          />
        </Box>
      </Panel>
    </Stack>
  );
}

export default function YearReview({ year }: { year: number }) {
  const review = useApi(getYearReview, [year]);
  const categories = useApi(listCategories, []);
  const [shownYear] = review.shown;
  return (
    <Sheet at={shownYear}>
      <Load of={combine({ review, categories })} skeleton={<ReviewSkeleton />}>
        {(data) => <ReviewBody year={shownYear} {...data} />}
      </Load>
    </Sheet>
  );
}
