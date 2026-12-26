import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Box, Button, Collapse, MenuItem, Skeleton, Stack, TextField, Tooltip, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DonutLargeOutlinedIcon from "@mui/icons-material/DonutLargeOutlined";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import TipsAndUpdatesOutlinedIcon from "@mui/icons-material/TipsAndUpdatesOutlined";
import TrendingUpRoundedIcon from "@mui/icons-material/TrendingUpRounded";
import PageHeader from "../components/PageHeader";
import Panel from "../components/Panel";
import Load from "../components/Load";
import Stat from "../components/Stat";
import Meter from "../components/Meter";
import MonthSwitcher from "../components/MonthSwitcher";
import EmptyState from "../components/EmptyState";
import RowMenu from "../components/RowMenu";
import FormDialog from "../components/FormDialog";
import MoneyField from "../components/MoneyField";
import CategoryDot from "../components/CategoryDot";
import ForecastPanel from "../components/advice/ForecastPanel";
import SuggestBudgetsDialog from "../components/advice/SuggestBudgetsDialog";
import { isPastMonth } from "../components/advice/ForecastFormat";
import { ErrorNotice } from "../components/LoadState";
import { SkeletonBars, SkeletonRows, SkeletonStat } from "../components/Skeletons";
import { AnimatedNumber, Sheet, TransitionGroup } from "../components/motion";
import { statStripSx } from "../components/styles";
import { createBudget, deleteBudget, getForecast, getSpendByCategory, listBudgets, listCategories, updateBudget } from "../api";
import { ApiError, errorMessage } from "../api/errors";
import type { Budget, Category, CategorySpend } from "../api/types";
import { combine, useApi } from "../hooks/useApi";
import { useDialog } from "../hooks/useDialog";
import { useLanded } from "../hooks/useLanded";
import { useToast } from "../context/toast";
import { categoryColors } from "../lib/categories";
import { formatINR, formatMonth, formatRupees, toDateKey } from "../lib/format";
import { refreshData } from "../lib/queryClient";
import { parseAmount } from "../lib/validation";
import { DURATION, transition } from "../lib/motion";
import { COLORS } from "../theme";

type Status = "ok" | "near" | "over";

// Colour is for budgets that need a look. One that's on track stays in ink.
const STATUS = {
  ok: { label: "On track", text: COLORS.muted, bar: COLORS.ink, icon: null },
  near: { label: "Near limit", text: COLORS.warning, bar: COLORS.warning, icon: WarningAmberRoundedIcon },
  over: { label: "Over budget", text: COLORS.negative, bar: COLORS.negative, icon: ErrorOutlineRoundedIcon },
} as const;

const statusOf = (spent: number, limit: number): Status => (spent > limit ? "over" : spent >= limit * 0.8 ? "near" : "ok");

const mastheadSx = { display: "flex", flexDirection: { xs: "column", md: "row" }, gap: { xs: 3, md: 6 }, alignItems: { md: "flex-end" } } as const;
const columnsSx = { display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: "2fr 1fr" }, alignItems: "start" } as const;

const rowSx = { borderBottom: `1px solid ${COLORS.border}` };
// Rows sit in Collapse wrappers (for add/remove), so "last row" is the last wrapper.
const listSx = { "& > .MuiCollapse-root:last-child .budget-row": { borderBottom: "none" } };

// Everything on the page that belongs to one month, loaded together, so two months
// can never be on screen at once.
async function loadMonth(month: number, year: number) {
  const [budgets, spending] = await Promise.all([listBudgets(month, year), getSpendByCategory(month, year)]);
  return { budgets, spending };
}

function StatusLabel({ status }: { status: Status }) {
  const { label, text, icon: Icon } = STATUS[status];
  return (
    <Stack direction="row" alignItems="center" gap={0.5} sx={{ color: text }}>
      {Icon && <Icon sx={{ fontSize: 16 }} />}
      <Typography fontSize={13} fontWeight={Icon ? 600 : 400}>
        {label}
      </Typography>
    </Stack>
  );
}

function BudgetDialog({
  open,
  budget,
  presetCategoryId,
  month,
  year,
  categories,
  budgetedIds,
  spend,
  onClose,
  onSaved,
}: {
  open: boolean;
  budget: Budget | null;
  presetCategoryId?: number;
  month: number;
  year: number;
  categories: Category[];
  budgetedIds: Set<number>;
  spend: Map<number, number>;
  onClose: () => void;
  onSaved: (saved: Budget, action: "created" | "updated") => void;
}) {
  const [categoryId, setCategoryId] = useState<number | "">(budget?.category_id ?? presetCategoryId ?? "");
  const [amount, setAmount] = useState(budget ? String(budget.amount) : "");
  const colors = useMemo(() => categoryColors(categories), [categories]);
  const options = categories.filter((c) => c.type === "expense" && (!budgetedIds.has(c.id) || c.id === budget?.category_id));
  const spent = categoryId ? spend.get(categoryId) ?? 0 : null;

  async function submit() {
    if (!categoryId) throw new ApiError("Pick a category.", 422);
    const value = parseAmount(amount, "a monthly limit");
    if (budget) onSaved(await updateBudget(budget.id, value), "updated");
    else onSaved(await createBudget({ category_id: categoryId, month, year, amount: value }), "created");
  }

  return (
    <FormDialog
      open={open}
      title={budget ? "Edit budget" : "Add budget"}
      subtitle={`For ${formatMonth(month, year)}`}
      submitLabel={budget ? "Save changes" : "Add budget"}
      onSubmit={submit}
      onClose={onClose}
    >
      <TextField
        select
        label="Category"
        value={categoryId}
        onChange={(e) => setCategoryId(Number(e.target.value))}
        disabled={Boolean(budget)}
        required
        fullWidth
        helperText={options.length === 0 ? "Every expense category already has a budget this month." : undefined}
      >
        {options.map((c) => (
          <MenuItem key={c.id} value={c.id}>
            <Stack direction="row" alignItems="center" gap={1.25}>
              <CategoryDot color={colors.get(c.id)} />
              {c.name}
            </Stack>
          </MenuItem>
        ))}
      </TextField>
      <MoneyField
        label="Monthly limit"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        autoFocus={Boolean(budget || presetCategoryId)}
        required
        fullWidth
        helperText={spent !== null ? `Spent so far in ${formatMonth(month, year)}: ${formatINR(spent)}` : undefined}
      />
    </FormDialog>
  );
}

function BudgetRow({
  budget: b,
  className = "",
  category,
  color,
  pace,
  projected,
  onEdit,
  onViewTransactions,
  onDelete,
}: {
  budget: Budget;
  className?: string;
  category?: Category;
  color?: string;
  pace: number | null;
  projected: number | null; // forecast spend by month end, when there is one
  onEdit: () => void;
  onViewTransactions: () => void;
  onDelete: () => void;
}) {
  const status = statusOf(b.spent, b.amount);
  const remaining = b.amount - b.spent;
  // With a forecast the tick shows where the month is likely to end; without one,
  // where an even pace would put you today. Never both on one bar.
  const tick =
    projected !== null
      ? { at: Math.min(projected / b.amount, 1), label: `Likely ${formatRupees(projected)} by month end` }
      : pace !== null
        ? { at: pace, label: "Even pace for today" }
        : null;
  const onPaceOver = projected !== null && projected > b.amount;
  return (
    <Box className={`budget-row ${className}`} sx={{ py: 2, ...rowSx }}>
      <Stack direction="row" alignItems="center" gap={1.5} mb={1.25}>
        <CategoryDot color={color} size={8} />
        <Typography fontWeight={600} fontSize={14} color={COLORS.ink} flex={1} noWrap>
          {category?.name ?? "Unknown category"}
        </Typography>
        <StatusLabel status={status} />
        <RowMenu
          label={`Actions for ${category?.name ?? "budget"}`}
          items={[
            { label: "Edit limit", icon: <EditOutlinedIcon />, onClick: onEdit },
            { label: "View transactions", icon: <ReceiptLongOutlinedIcon />, onClick: onViewTransactions },
            { label: "Delete", icon: <DeleteOutlineRoundedIcon />, onClick: onDelete, danger: true },
          ]}
        />
      </Stack>
      <Box position="relative">
        <Meter value={b.spent / b.amount} color={STATUS[status].bar} label={`${category?.name} budget used`} />
        {tick && (
          <Tooltip title={tick.label}>
            <Box
              aria-label={tick.label}
              sx={{
                position: "absolute",
                top: -3,
                bottom: -3,
                left: `${tick.at * 100}%`,
                width: 2,
                ml: "-1px",
                background: COLORS.ink,
                boxShadow: `0 0 0 1.5px ${COLORS.surface}`, // stands clear of the bar it crosses
                transition: transition("left", DURATION.settle),
              }}
            />
          </Tooltip>
        )}
      </Box>
      <Stack direction="row" justifyContent="space-between" mt={1} gap={2}>
        <Typography fontSize={13} color={COLORS.muted}>
          <Box component="span" fontWeight={600} color={COLORS.ink}>
            <AnimatedNumber value={b.spent} format={formatRupees} />
          </Box>{" "}
          of <AnimatedNumber value={b.amount} format={formatRupees} />
        </Typography>
        <Typography fontSize={13} color={remaining < 0 ? COLORS.negative : COLORS.muted} fontWeight={remaining < 0 ? 600 : 400}>
          <AnimatedNumber value={Math.abs(remaining)} format={formatRupees} /> {remaining >= 0 ? "left" : "over"}
        </Typography>
      </Stack>
      {onPaceOver && (
        <Stack direction="row" alignItems="center" gap={0.5} mt={0.5} sx={{ color: remaining < 0 ? COLORS.negative : COLORS.warning }}>
          <TrendingUpRoundedIcon sx={{ fontSize: 16 }} />
          <Typography fontSize={13} fontWeight={600}>
            On pace for {formatRupees(projected)} by month end
          </Typography>
        </Stack>
      )}
    </Box>
  );
}

// ---------------- The month's totals ----------------

function MonthTotals({ budgets, unbudgeted, month, year }: { budgets: Budget[]; unbudgeted: CategorySpend[]; month: number; year: number }) {
  const today = new Date();
  const limit = budgets.reduce((n, b) => n + b.amount, 0);
  const spent = budgets.reduce((n, b) => n + b.spent, 0);
  const left = limit - spent;
  const isCurrent = month === today.getMonth() + 1 && year === today.getFullYear();
  const daysLeft = new Date(year, month, 0).getDate() - today.getDate() + 1;
  return (
    <Panel sx={{ mb: 3 }}>
      <Box sx={mastheadSx}>
        <Box flex={1} minWidth={0}>
          <Stat
            size="hero"
            label={left >= 0 ? "Left to spend" : "Over budget by"}
            value={Math.abs(left)}
            format={formatRupees}
            valueColor={left >= 0 ? COLORS.ink : COLORS.negative}
            caption={isCurrent && left > 0 ? `About ${formatRupees(Math.floor(left / daysLeft))} a day for the next ${daysLeft} day${daysLeft === 1 ? "" : "s"}.` : undefined}
          />
          <Box mt={2.5} maxWidth={520}>
            <Meter value={limit ? spent / limit : 0} color={STATUS[statusOf(spent, limit)].bar} height={8} label="Total budget used" />
          </Box>
        </Box>
        <Box sx={statStripSx}>
          <Stat label="Budgeted" value={limit} format={formatRupees} />
          <Stat label="Spent" value={spent} format={formatRupees} />
          <Stat label="Not budgeted" value={unbudgeted.reduce((n, r) => n + r.amount, 0)} format={formatRupees} />
        </Box>
      </Box>
    </Panel>
  );
}

function PageSkeleton() {
  return (
    <>
      <Panel sx={{ mb: 3 }}>
        <Box sx={mastheadSx}>
          <Box flex={1} minWidth={0}>
            <SkeletonStat hero />
            <Skeleton variant="rounded" height={8} sx={{ mt: 2.5, maxWidth: 520 }} />
          </Box>
          <Box sx={statStripSx}>
            <SkeletonStat />
            <SkeletonStat />
            <SkeletonStat />
          </Box>
        </Box>
      </Panel>
      <Box sx={columnsSx}>
        <Panel title="By category">
          <SkeletonBars rows={5} />
        </Panel>
        <Panel title="Not budgeted" subtitle="Spending in categories without a limit.">
          <SkeletonRows rows={3} />
        </Panel>
      </Box>
    </>
  );
}

// A month without budgets: start fresh, take our suggestions, or repeat last month.
function NoBudgets({ month, year, onAdd, onSuggest }: { month: number; year: number; onAdd: () => void; onSuggest: () => void }) {
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const [copying, setCopying] = useState(false);

  async function copyPreviousMonth() {
    setCopying(true);
    const prev = new Date(year, month - 2, 1);
    const prevName = formatMonth(prev.getMonth() + 1, prev.getFullYear());
    try {
      const previous = await listBudgets(prev.getMonth() + 1, prev.getFullYear());
      if (previous.length === 0) {
        setError(`There were no budgets in ${prevName} either.`);
        return;
      }
      for (const b of previous) await createBudget({ category_id: b.category_id, amount: b.amount, month, year });
      toast(`Copied ${previous.length} budget${previous.length === 1 ? "" : "s"} from ${prevName}`);
    } catch {
      setError("Couldn't copy last month's budgets. Please try again.");
    } finally {
      refreshData(); // even if it stopped halfway, show the ones that were copied
      setCopying(false);
    }
  }

  return (
    <Panel>
      <EmptyState
        icon={<DonutLargeOutlinedIcon />}
        title={`No budgets for ${formatMonth(month, year)}`}
        body="Pick the categories you want to keep an eye on and give each a monthly limit."
        action={
          <Stack direction="row" gap={1.5} justifyContent="center" flexWrap="wrap">
            <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={onAdd}>
              Add budget
            </Button>
            <Button variant="outlined" startIcon={<TipsAndUpdatesOutlinedIcon />} onClick={onSuggest}>
              Suggest budgets
            </Button>
            <Button variant="outlined" onClick={copyPreviousMonth} disabled={copying}>
              {copying ? "Copying…" : "Copy last month's"}
            </Button>
          </Stack>
        }
      />
      <Collapse in={error !== null}>
        <ErrorNotice message={error ?? ""} />
      </Collapse>
    </Panel>
  );
}

// ---------------- Page ----------------

export default function Budgets() {
  const navigate = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const today = new Date();
  const [year, month] = (params.get("month") ?? `${today.getFullYear()}-${today.getMonth() + 1}`).split("-").map(Number);
  const setMonth = (m: number, y: number) => {
    const isCurrent = m === today.getMonth() + 1 && y === today.getFullYear();
    setParams(isCurrent ? {} : { month: `${y}-${String(m).padStart(2, "0")}` }, { replace: true });
  };

  const sheet = useApi(loadMonth, [month, year]);
  const categoriesApi = useApi(listCategories, []);
  // The forecast exists for this month and later (a past month is a 422).
  const forecast = useApi(getForecast, [month, year], { enabled: !isPastMonth(month, year) });
  // The month on screen: still the old one until the new month is here.
  const [shownMonth, shownYear] = sheet.shown;

  const editor = useDialog<{ budget: Budget | null; categoryId?: number }>();
  const suggester = useDialog<null>();
  const landed = useLanded();

  const categories = useMemo(() => categoriesApi.data ?? [], [categoriesApi.data]);
  const colors = useMemo(() => categoryColors(categories), [categories]);
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const budgets = useMemo(() => [...(sheet.data?.budgets ?? [])].sort((a, b) => b.spent / b.amount - a.spent / a.amount), [sheet.data]);
  const budgetedIds = useMemo(() => new Set(budgets.map((b) => b.category_id)), [budgets]);
  const spend = useMemo(() => new Map((sheet.data?.spending ?? []).map((r) => [r.category_id, r.amount])), [sheet.data]);
  const unbudgeted = (sheet.data?.spending ?? []).filter((r) => !budgetedIds.has(r.category_id));

  // Projected month-end spend per category, once the forecast is for the month on screen.
  const [forecastMonth, forecastYear] = forecast.shown;
  const projectedBy = useMemo(
    () => (forecast.data && forecastMonth === shownMonth && forecastYear === shownYear ? new Map(forecast.data.by_category.map((c) => [c.category_id, c.projected])) : null),
    [forecast.data, forecastMonth, forecastYear, shownMonth, shownYear]
  );
  // Where an even pace would put you today; only meaningful for the current month.
  const isCurrentMonth = shownMonth === today.getMonth() + 1 && shownYear === today.getFullYear();
  const pace = isCurrentMonth ? today.getDate() / new Date(shownYear, shownMonth, 0).getDate() : null;

  // Budgets hold nothing but a limit, so a delete can be undone by re-creating it.
  async function remove(b: Budget) {
    const name = categoryById.get(b.category_id)?.name ?? "Budget";
    try {
      await deleteBudget(b.id);
    } catch (e) {
      toast(errorMessage(e), { tone: "error" });
      return;
    }
    refreshData();
    toast(`${name} budget deleted`, {
      action: {
        label: "Undo",
        onClick: async () => {
          try {
            landed.mark((await createBudget({ category_id: b.category_id, month: b.month, year: b.year, amount: b.amount })).id);
            refreshData();
            toast(`${name} budget restored`);
          } catch (e) {
            toast(errorMessage(e), { tone: "error" });
          }
        },
      },
    });
  }

  const add = () => editor.show({ budget: null });
  const suggest = () => suggester.show();
  const monthRange = `date_from=${toDateKey(new Date(shownYear, shownMonth - 1, 1))}&date_to=${toDateKey(new Date(shownYear, shownMonth, 0))}`;

  return (
    <>
      <PageHeader
        title="Budgets"
        subtitle="A monthly limit per category, and how close you are to it."
        actions={
          <>
            <MonthSwitcher month={month} year={year} onChange={setMonth} />
            <Button variant="outlined" startIcon={<TipsAndUpdatesOutlinedIcon />} onClick={suggest}>
              Suggest budgets
            </Button>
            <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={add}>
              Add budget
            </Button>
          </>
        }
      />

      <Sheet at={shownYear * 12 + shownMonth}>
        <Load of={combine({ sheet, categories: categoriesApi })} skeleton={<PageSkeleton />}>
          {() =>
            budgets.length === 0 ? (
              <NoBudgets month={shownMonth} year={shownYear} onAdd={add} onSuggest={suggest} />
            ) : (
              <>
                <MonthTotals budgets={budgets} unbudgeted={unbudgeted} month={shownMonth} year={shownYear} />

                {!isPastMonth(shownMonth, shownYear) && (
                  <Box mb={3}>
                    <ForecastPanel month={shownMonth} year={shownYear} variant="budgets" />
                  </Box>
                )}

                <Box sx={columnsSx}>
                  <Panel
                    title="By category"
                    subtitle={
                      projectedBy
                        ? "The tick on each bar is where you're likely to end the month."
                        : pace !== null
                          ? "The tick on each bar is where an even pace would put you today."
                          : undefined
                    }
                  >
                    <Box sx={listSx}>
                      <TransitionGroup component={null}>
                        {budgets.map((b) => (
                          <Collapse key={b.id}>
                            <BudgetRow
                              budget={b}
                              className={landed.classFor(b.id)}
                              category={categoryById.get(b.category_id)}
                              color={colors.get(b.category_id)}
                              pace={pace}
                              projected={projectedBy?.get(b.category_id) ?? null}
                              onEdit={() => editor.show({ budget: b })}
                              onViewTransactions={() => navigate(`/transactions?category_id=${b.category_id}&${monthRange}`)}
                              onDelete={() => remove(b)}
                            />
                          </Collapse>
                        ))}
                      </TransitionGroup>
                    </Box>
                  </Panel>

                  <Panel title="Not budgeted" subtitle="Spending in categories without a limit.">
                    <Collapse in={unbudgeted.length === 0}>
                      <Typography fontSize={14} color={COLORS.muted} py={1}>
                        Every category you spent in has a budget.
                      </Typography>
                    </Collapse>
                    <Box sx={listSx}>
                      <TransitionGroup component={null}>
                        {unbudgeted.map((r) => (
                          <Collapse key={r.category_id}>
                            <Stack className="budget-row" direction="row" alignItems="center" gap={1.25} sx={{ py: 1.25, ...rowSx }}>
                              <CategoryDot color={colors.get(r.category_id)} />
                              <Typography fontSize={14} color={COLORS.ink} flex={1} noWrap>
                                {categoryById.get(r.category_id)?.name ?? "Unknown"}
                              </Typography>
                              <Typography fontSize={14} fontWeight={600} color={COLORS.ink}>
                                {formatRupees(r.amount)}
                              </Typography>
                              <Button size="small" onClick={() => editor.show({ budget: null, categoryId: r.category_id })}>
                                Set limit
                              </Button>
                            </Stack>
                          </Collapse>
                        ))}
                      </TransitionGroup>
                    </Box>
                  </Panel>
                </Box>
              </>
            )
          }
        </Load>
      </Sheet>

      <BudgetDialog
        key={editor.key}
        open={editor.open}
        budget={editor.value?.budget ?? null}
        presetCategoryId={editor.value?.categoryId}
        month={shownMonth}
        year={shownYear}
        categories={categories}
        budgetedIds={budgetedIds}
        spend={spend}
        onClose={editor.close}
        onSaved={(saved, action) => {
          landed.mark(saved.id);
          toast(action === "created" ? "Budget added" : "Budget updated");
        }}
      />

      <SuggestBudgetsDialog key={`suggest-${suggester.key}`} open={suggester.open} month={shownMonth} year={shownYear} categories={categories} budgets={budgets} onClose={suggester.close} />
    </>
  );
}
