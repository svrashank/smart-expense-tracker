import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Box, Button, Collapse, MenuItem, Skeleton, Stack, TextField, Tooltip, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DonutLargeOutlinedIcon from "@mui/icons-material/DonutLargeOutlined";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import TipsAndUpdatesOutlinedIcon from "@mui/icons-material/TipsAndUpdatesOutlined";
import TrendingUpRoundedIcon from "@mui/icons-material/TrendingUpRounded";
import PageHeader from "../components/PageHeader";
import Panel from "../components/Panel";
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
import { Reveal, TransitionGroup } from "../components/motion";
import { refetchSx, statStripSx } from "../components/styles";
import { createBudget, deleteBudget, getForecast, getSpendByCategory, listBudgets, listCategories, updateBudget } from "../api";
import { ApiError, errorMessage } from "../api/errors";
import type { Budget, Category } from "../api/types";
import { useApi } from "../hooks/useApi";
import { useDialog } from "../hooks/useDialog";
import { useToast } from "../context/toast";
import { categoryColors } from "../lib/categories";
import { formatINR, formatMonth, formatRupees, toDateKey } from "../lib/format";
import { parseAmount } from "../lib/validation";
import { DURATION, transition } from "../lib/motion";
import { COLORS, FONT_MONO } from "../theme";

type Status = "ok" | "near" | "over";

const STATUS = {
  ok: { label: "On track", color: COLORS.accent, track: COLORS.accentSoft, icon: CheckCircleOutlineRoundedIcon },
  near: { label: "Near limit", color: COLORS.warning, track: COLORS.warningSoft, icon: WarningAmberRoundedIcon },
  over: { label: "Over budget", color: COLORS.negative, track: COLORS.negativeSoft, icon: ErrorOutlineRoundedIcon },
} as const;

const statusOf = (spent: number, limit: number): Status => (spent > limit ? "over" : spent >= limit * 0.8 ? "near" : "ok");

const rowSx = { borderBottom: `1px solid ${COLORS.border}` };
// Rows sit in Collapse wrappers (for add/remove), so "last row" is the last wrapper.
const listSx = { "& > .MuiCollapse-root:last-child .budget-row": { borderBottom: "none" } };

function StatusLabel({ status }: { status: Status }) {
  const { label, color, icon: Icon } = STATUS[status];
  return (
    <Stack direction="row" alignItems="center" gap={0.5} sx={{ color }}>
      <Icon sx={{ fontSize: 15 }} />
      <Typography fontSize={12.5} fontWeight={600}>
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
  onSaved: (action: "created" | "updated") => void;
}) {
  const [categoryId, setCategoryId] = useState<number | "">(budget?.category_id ?? presetCategoryId ?? "");
  const [amount, setAmount] = useState(budget ? String(budget.amount) : "");
  const colors = useMemo(() => categoryColors(categories), [categories]);
  const options = categories.filter((c) => c.type === "expense" && (!budgetedIds.has(c.id) || c.id === budget?.category_id));
  const spent = categoryId ? spend.get(categoryId) ?? 0 : null;

  async function submit() {
    if (!categoryId) throw new ApiError("Pick a category.", 422);
    const value = parseAmount(amount, "a monthly limit");
    if (budget) await updateBudget(budget.id, value);
    else await createBudget({ category_id: categoryId, month, year, amount: value });
    onSaved(budget ? "updated" : "created");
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
  category,
  color,
  pace,
  projected,
  onEdit,
  onViewTransactions,
  onDelete,
}: {
  budget: Budget;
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
      ? { at: Math.min(projected / b.amount, 1), label: `Likely ${formatINR(Math.round(projected))} by month end`, opacity: 1 }
      : pace !== null
        ? { at: pace, label: "Even pace for today", opacity: 0.55 }
        : null;
  const onPaceOver = projected !== null && projected > b.amount;
  return (
    <Box className="budget-row" sx={{ py: 2, ...rowSx }}>
      <Stack direction="row" alignItems="center" gap={1.5} mb={1.25}>
        <CategoryDot color={color} size={8} />
        <Typography fontWeight={600} fontSize={14.5} color={COLORS.ink} flex={1} noWrap>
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
        <Meter value={b.spent / b.amount} color={STATUS[status].color} track={STATUS[status].track} label={`${category?.name} budget used`} />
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
                borderRadius: 1,
                opacity: tick.opacity,
                transition: transition("left", DURATION.slow),
              }}
            />
          </Tooltip>
        )}
      </Box>
      <Stack direction="row" justifyContent="space-between" mt={1} gap={2}>
        <Typography fontSize={13} color={COLORS.muted}>
          <Box component="span" fontFamily={FONT_MONO} fontWeight={600} color={COLORS.ink}>
            {formatINR(b.spent)}
          </Box>{" "}
          of {formatINR(b.amount)}
        </Typography>
        <Typography fontSize={13} color={remaining < 0 ? COLORS.negative : COLORS.muted} fontWeight={remaining < 0 ? 600 : 400}>
          {remaining >= 0 ? `${formatINR(remaining)} left` : `${formatINR(-remaining)} over`}
        </Typography>
      </Stack>
      {onPaceOver && (
        <Stack direction="row" alignItems="center" gap={0.5} mt={0.5} sx={{ color: remaining < 0 ? COLORS.negative : COLORS.warning }}>
          <TrendingUpRoundedIcon sx={{ fontSize: 15 }} />
          <Typography fontSize={12.5} fontWeight={600} sx={{ fontVariantNumeric: "tabular-nums" }}>
            On pace for {formatINR(Math.round(projected))} by month end
          </Typography>
        </Stack>
      )}
    </Box>
  );
}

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

  // Both lists carry the month they were fetched for. The lists are keyed on it, so
  // switching months swaps them in one go, while an edit animates only the rows
  // that came or went.
  const monthKey = `${year}-${month}`;
  const categories = useApi(listCategories, []);
  const budgets = useApi(async () => ({ key: monthKey, items: await listBudgets(month, year) }), [monthKey]);
  const spendRows = useApi(async () => ({ key: monthKey, items: await getSpendByCategory(month, year) }), [monthKey]);
  // The forecast exists for this month and later (a past month is a 422).
  const showForecast = !isPastMonth(month, year);
  const forecast = useApi(async () => (showForecast ? { key: monthKey, data: await getForecast(month, year) } : null), [monthKey]);

  const editor = useDialog<{ budget: Budget | null; categoryId?: number }>();
  const suggester = useDialog<null>();
  const [copyError, setCopyError] = useState<string | null>(null);
  const [copying, setCopying] = useState(false);

  const colors = useMemo(() => categoryColors(categories.data ?? []), [categories.data]);
  const categoryById = useMemo(() => new Map((categories.data ?? []).map((c) => [c.id, c])), [categories.data]);
  const spend = useMemo(() => new Map((spendRows.data?.items ?? []).map((r) => [r.category_id, r.amount])), [spendRows.data]);
  const budgetedIds = useMemo(() => new Set((budgets.data?.items ?? []).map((b) => b.category_id)), [budgets.data]);
  // Projected month-end spend per category, only when it's for the month on screen.
  const projectedBy = useMemo(
    () =>
      forecast.data && forecast.data.key === monthKey
        ? new Map(forecast.data.data.by_category.map((c) => [c.category_id, c.projected]))
        : null,
    [forecast.data, monthKey]
  );

  const rows = useMemo(
    () => [...(budgets.data?.items ?? [])].sort((a, b) => b.spent / b.amount - a.spent / a.amount),
    [budgets.data]
  );
  const unbudgeted = (spendRows.data?.items ?? []).filter((r) => !budgetedIds.has(r.category_id));

  const totalLimit = rows.reduce((n, b) => n + b.amount, 0);
  const totalSpent = rows.reduce((n, b) => n + b.spent, 0);
  const totalUnbudgeted = unbudgeted.reduce((n, r) => n + r.amount, 0);
  const left = totalLimit - totalSpent;
  const totalStatus = STATUS[statusOf(totalSpent, totalLimit)];

  // Where an even pace would put you today; only meaningful for the current month.
  const isCurrentMonth = month === today.getMonth() + 1 && year === today.getFullYear();
  const daysInMonth = new Date(year, month, 0).getDate();
  const pace = isCurrentMonth ? today.getDate() / daysInMonth : null;
  const daysLeft = daysInMonth - today.getDate() + 1;

  const reload = () => {
    budgets.reload();
    spendRows.reload();
    forecast.reload();
  };

  async function copyPreviousMonth() {
    setCopyError(null);
    setCopying(true);
    const prev = new Date(year, month - 2, 1);
    const prevName = formatMonth(prev.getMonth() + 1, prev.getFullYear());
    try {
      const previous = await listBudgets(prev.getMonth() + 1, prev.getFullYear());
      if (previous.length === 0) {
        setCopyError(`There were no budgets in ${prevName} either.`);
        return;
      }
      for (const b of previous) await createBudget({ category_id: b.category_id, amount: b.amount, month, year });
      reload();
      toast(`Copied ${previous.length} budget${previous.length === 1 ? "" : "s"} from ${prevName}`);
    } catch {
      setCopyError("Couldn't copy last month's budgets. Please try again.");
    } finally {
      setCopying(false);
    }
  }

  // Budgets hold nothing but a limit, so a delete can be undone by re-creating it.
  async function remove(b: Budget) {
    const name = categoryById.get(b.category_id)?.name ?? "Budget";
    try {
      await deleteBudget(b.id);
    } catch (e) {
      toast(errorMessage(e), { tone: "error" });
      return;
    }
    reload();
    toast(`${name} budget deleted`, {
      action: {
        label: "Undo",
        onClick: async () => {
          try {
            await createBudget({ category_id: b.category_id, month: b.month, year: b.year, amount: b.amount });
            reload();
            toast(`${name} budget restored`);
          } catch (e) {
            toast(errorMessage(e), { tone: "error" });
          }
        },
      },
    });
  }

  const monthRange = `date_from=${toDateKey(new Date(year, month - 1, 1))}&date_to=${toDateKey(new Date(year, month, 0))}`;
  const loading = budgets.loading || spendRows.loading;
  const ready = Boolean(budgets.data && spendRows.data);
  const error = budgets.error ?? spendRows.error;
  const empty = budgets.data && rows.length === 0;

  return (
    <>
      <PageHeader
        title="Budgets"
        subtitle="A monthly limit per category, and how close you are to it."
        actions={
          <>
            <MonthSwitcher month={month} year={year} onChange={setMonth} />
            <Button variant="outlined" startIcon={<TipsAndUpdatesOutlinedIcon />} onClick={() => suggester.show()}>
              Suggest budgets
            </Button>
            <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => editor.show({ budget: null })}>
              Add budget
            </Button>
          </>
        }
      />

      {error && (
        <Box mb={3}>
          <ErrorNotice message={error} onRetry={reload} />
        </Box>
      )}

      {empty && (
        <Reveal>
          <Panel sx={{ mb: 3 }}>
            <EmptyState
              icon={<DonutLargeOutlinedIcon />}
              title={`No budgets for ${formatMonth(month, year)}`}
              body="Pick the categories you want to keep an eye on and give each a monthly limit."
              action={
                <Stack direction="row" gap={1.5} justifyContent="center" flexWrap="wrap">
                  <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => editor.show({ budget: null })}>
                    Add budget
                  </Button>
                  <Button variant="outlined" startIcon={<TipsAndUpdatesOutlinedIcon />} onClick={() => suggester.show()}>
                    Suggest budgets
                  </Button>
                  <Button variant="outlined" onClick={copyPreviousMonth} disabled={copying}>
                    {copying ? "Copying…" : "Copy last month's"}
                  </Button>
                </Stack>
              }
            />
            <Collapse in={Boolean(copyError)}>
              <ErrorNotice message={copyError ?? ""} />
            </Collapse>
          </Panel>
        </Reveal>
      )}

      {!empty && (ready || loading) && (
        <>
          {/* ---------- Month summary ---------- */}
          <Reveal index={0}>
            <Panel sx={{ mb: 3 }}>
              {ready ? (
                <Stack direction={{ xs: "column", md: "row" }} gap={{ xs: 3, md: 6 }} alignItems={{ md: "flex-end" }} sx={refetchSx(loading)}>
                  <Box flex={1} minWidth={0}>
                    <Stat
                      size="hero"
                      label={left >= 0 ? "Left to spend" : "Over budget by"}
                      value={Math.abs(left)}
                      format={formatRupees}
                      valueColor={left >= 0 ? COLORS.ink : COLORS.negative}
                      caption={
                        isCurrentMonth && left > 0
                          ? `About ${formatINR(Math.floor(left / daysLeft))} a day for the next ${daysLeft} day${daysLeft === 1 ? "" : "s"}.`
                          : undefined
                      }
                    />
                    <Box mt={2.5} maxWidth={520}>
                      <Meter
                        value={totalLimit ? totalSpent / totalLimit : 0}
                        color={totalStatus.color}
                        track={totalStatus.track}
                        height={8}
                        label="Total budget used"
                      />
                    </Box>
                  </Box>
                  <Stack direction="row" sx={statStripSx}>
                    <Stat label="Budgeted" value={totalLimit} format={formatRupees} />
                    <Stat label="Spent" value={totalSpent} format={formatRupees} />
                    <Stat label="Not budgeted" value={totalUnbudgeted} format={formatRupees} />
                  </Stack>
                </Stack>
              ) : (
                <Stack direction={{ xs: "column", md: "row" }} gap={{ xs: 3, md: 6 }} alignItems={{ md: "flex-end" }}>
                  <Box flex={1} minWidth={0}>
                    <SkeletonStat hero />
                    <Skeleton variant="rounded" height={8} sx={{ mt: 2.5, maxWidth: 520 }} />
                  </Box>
                  <Stack direction="row" sx={statStripSx}>
                    <SkeletonStat />
                    <SkeletonStat />
                    <SkeletonStat />
                  </Stack>
                </Stack>
              )}
            </Panel>
          </Reveal>

          {/* ---------- Month-end forecast (this month and later) ---------- */}
          {showForecast && (
            <Reveal index={1} sx={{ mb: 3 }}>
              <ForecastPanel
                month={month}
                year={year}
                variant="budgets"
                categories={categories.data}
                forecast={{ data: forecast.data?.data, loading: forecast.loading, error: forecast.error, reload: forecast.reload }}
              />
            </Reveal>
          )}

          <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: "2fr 1fr" }, alignItems: "start" }}>
            {/* ---------- Per-category budgets ---------- */}
            <Reveal index={2}>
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
                {ready ? (
                  <Box key={budgets.data!.key} className="cs-fade" sx={{ ...listSx, ...refetchSx(loading) }}>
                    <TransitionGroup component={null}>
                      {rows.map((b) => (
                        <Collapse key={b.id}>
                          <BudgetRow
                            budget={b}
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
                ) : (
                  <SkeletonBars rows={5} />
                )}
              </Panel>
            </Reveal>

            {/* ---------- Spending with no budget ---------- */}
            <Reveal index={3}>
              <Panel title="Not budgeted" subtitle="Spending in categories without a limit.">
                {!ready ? (
                  <SkeletonRows rows={3} />
                ) : (
                  <Box key={spendRows.data!.key} className="cs-fade" sx={refetchSx(loading)}>
                    <Collapse in={unbudgeted.length === 0} unmountOnExit>
                      <Typography fontSize={13.5} color={COLORS.muted} py={1}>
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
                              <Typography fontFamily={FONT_MONO} fontSize={13.5} fontWeight={600} color={COLORS.ink}>
                                {formatINR(r.amount)}
                              </Typography>
                              <Button size="small" onClick={() => editor.show({ budget: null, categoryId: r.category_id })}>
                                Set limit
                              </Button>
                            </Stack>
                          </Collapse>
                        ))}
                      </TransitionGroup>
                    </Box>
                  </Box>
                )}
              </Panel>
            </Reveal>
          </Box>
        </>
      )}

      <BudgetDialog
        key={editor.key}
        open={editor.open}
        budget={editor.value?.budget ?? null}
        presetCategoryId={editor.value?.categoryId}
        month={month}
        year={year}
        categories={categories.data ?? []}
        budgetedIds={budgetedIds}
        spend={spend}
        onClose={editor.close}
        onSaved={(action) => {
          reload();
          toast(action === "created" ? "Budget added" : "Budget updated");
        }}
      />

      <SuggestBudgetsDialog
        key={`suggest-${suggester.key}`}
        open={suggester.open}
        month={month}
        year={year}
        categories={categories.data ?? []}
        budgets={budgets.data?.key === monthKey ? budgets.data.items : []}
        onClose={suggester.close}
        onSaved={reload}
      />
    </>
  );
}
