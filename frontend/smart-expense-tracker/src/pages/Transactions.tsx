import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Box,
  Button,
  Chip,
  Collapse,
  InputAdornment,
  MenuItem,
  Pagination,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import FileUploadOutlinedIcon from "@mui/icons-material/FileUploadOutlined";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import PageHeader from "../components/PageHeader";
import Panel from "../components/Panel";
import Stat from "../components/Stat";
import EmptyState from "../components/EmptyState";
import RowMenu from "../components/RowMenu";
import TransactionDialog from "../components/TransactionDialog";
import { CategoryLabel } from "../components/CategoryDot";
import AlertMarker from "../components/advice/AlertMarker";
import { useAlertDismiss } from "../components/advice/AlertDismiss";
import { ErrorNotice } from "../components/LoadState";
import { SkeletonRows, SkeletonStat } from "../components/Skeletons";
import { Reveal, TransitionGroup } from "../components/motion";
import { refetchSx, rowHoverSx } from "../components/styles";
import { createTransaction, deleteTransaction, listAccounts, listAlerts, listCategories, listTransactions } from "../api";
import { errorMessage } from "../api/errors";
import type { Account, Category, Transaction, TransactionAlert, TransactionIn, TransactionType } from "../api/types";
import { useApi } from "../hooks/useApi";
import { useDialog } from "../hooks/useDialog";
import { useToast } from "../context/toast";
import { categoryColors } from "../lib/categories";
import { formatDate, formatDayLabel, formatINR, formatRupees, formatRupeesSigned, formatTime, parseDateKey, toDateKey } from "../lib/format";
import { COLORS, FONT_MONO } from "../theme";

const PAGE_SIZE = 25;

type Period = "this_month" | "last_month" | "last_3_months" | "this_year" | "all";

const PERIODS: { value: Period; label: string }[] = [
  { value: "this_month", label: "This month" },
  { value: "last_month", label: "Last month" },
  { value: "last_3_months", label: "Last 3 months" },
  { value: "this_year", label: "This year" },
  { value: "all", label: "All time" },
];

function periodRange(period: Period): { from?: string; to?: string } {
  const today = new Date();
  const y = today.getFullYear();
  const m = today.getMonth();
  const range = (from: Date, to: Date) => ({ from: toDateKey(from), to: toDateKey(to) });
  switch (period) {
    case "this_month":
      return range(new Date(y, m, 1), new Date(y, m + 1, 0));
    case "last_month":
      return range(new Date(y, m - 1, 1), new Date(y, m, 0));
    case "last_3_months":
      return range(new Date(y, m - 2, 1), new Date(y, m + 1, 0));
    case "this_year":
      return range(new Date(y, 0, 1), new Date(y, 11, 31));
    case "all":
      return {};
  }
}

// Filter selects share each row evenly on phones and keep their own width above.
const selectFlex = { xs: "1 1 140px", sm: "0 0 auto" };

const formatCount = (n: number) => Math.round(n).toLocaleString("en-IN");

// What createTransaction needs to put a deleted row back (Undo).
const toInput = (t: Transaction): TransactionIn => ({
  type: t.type,
  amount: t.amount,
  description: t.description,
  category_id: t.category_id,
  account_id: t.account_id,
  date: t.date,
  mode_of_purchase: t.mode_of_purchase,
  note: t.note,
});

function TransactionRow({
  t,
  category,
  color,
  account,
  alert,
  onOpen,
  onLooksFine,
  onDelete,
}: {
  t: Transaction;
  category?: Category;
  color?: string;
  account?: Account;
  alert?: TransactionAlert;
  onOpen: () => void;
  onLooksFine: () => void;
  onDelete: () => void;
}) {
  const income = t.type === "income";
  return (
    <Box
      className="tx-row"
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => e.key === "Enter" && onOpen()}
      sx={{ display: "flex", alignItems: "center", gap: 2, py: 1.5, ...rowHoverSx }}
    >
      <Box flex={1} minWidth={0}>
        <Stack direction="row" alignItems="center" gap={0.75} minWidth={0}>
          <Typography fontWeight={600} color={COLORS.ink} fontSize={14.5} noWrap>
            {t.description}
          </Typography>
          {alert && <AlertMarker alert={alert} />}
          {t.import_id !== null && (
            <Tooltip title="Imported from a statement">
              <FileUploadOutlinedIcon aria-label="Imported from a statement" sx={{ fontSize: 15, color: COLORS.faint, flexShrink: 0 }} />
            </Tooltip>
          )}
        </Stack>
        <Stack direction="row" alignItems="center" gap={1} mt={0.25} minWidth={0} sx={{ color: COLORS.muted, fontSize: 12.5 }}>
          <CategoryLabel name={category?.name ?? "Uncategorised"} color={color} />
          <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
            · {formatTime(t.date)}
          </Box>
          {account && (
            <Box component="span" sx={{ display: { xs: "none", sm: "inline" }, whiteSpace: "nowrap" }}>
              · {account.name}
            </Box>
          )}
          {t.note && (
            <Box component="span" sx={{ display: { xs: "none", md: "inline" }, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              · {t.note}
            </Box>
          )}
        </Stack>
      </Box>
      <Typography
        fontFamily={FONT_MONO}
        fontWeight={600}
        fontSize={14.5}
        color={income ? COLORS.accent : COLORS.ink}
        sx={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}
      >
        {formatINR(income ? t.amount : -t.amount, { sign: true })}
      </Typography>
      <RowMenu
        label={`Actions for ${t.description}`}
        items={[
          { label: "Edit", icon: <EditOutlinedIcon />, onClick: onOpen },
          ...(alert ? [{ label: "Looks fine", icon: <CheckCircleOutlineRoundedIcon />, onClick: onLooksFine }] : []),
          { label: "Delete", icon: <DeleteOutlineRoundedIcon />, onClick: onDelete, danger: true },
        ]}
      />
    </Box>
  );
}

export default function Transactions() {
  const navigate = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();

  // Every filter lives in the URL, so other pages can deep-link here (DESIGN.md §3).
  const type = (params.get("type") as TransactionType | null) ?? undefined;
  const categoryId = Number(params.get("category_id")) || undefined;
  const accountId = Number(params.get("account_id")) || undefined;
  const importId = Number(params.get("import_id")) || undefined;
  const page = Number(params.get("page")) || 1;
  const search = params.get("search") ?? "";
  // A date_from/date_to pair (e.g. from a budget) wins over the period presets.
  const customRange =
    params.get("date_from") && params.get("date_to") ? { from: params.get("date_from")!, to: params.get("date_to")! } : null;
  // An import spans months, so its rows default to all time.
  const defaultPeriod: Period = importId ? "all" : "this_month";
  const period = (params.get("period") as Period | null) ?? defaultPeriod;
  const range = customRange ?? periodRange(period);

  const [searchInput, setSearchInput] = useState(search);

  function update(patch: Record<string, string | null>) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        Object.entries(patch).forEach(([k, v]) => (v === null || v === "" ? next.delete(k) : next.set(k, v)));
        if (!("page" in patch)) next.delete("page");
        return next;
      },
      { replace: true }
    );
  }

  function clearFilters() {
    setSearchInput("");
    setParams({}, { replace: true });
  }

  // Debounce typing into the URL so each keystroke isn't a request.
  useEffect(() => {
    if (searchInput === search) return;
    const timer = setTimeout(() => update({ search: searchInput.trim() || null }), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  const categories = useApi(listCategories, []);
  const accounts = useApi(listAccounts, []);
  // `key` names the filters the rows were fetched with. The list is keyed on it, so
  // a new filter or page swaps the list in one go, while a reload after an edit
  // (same key) animates just the rows that came or went.
  const filterKey = [search, type, categoryId, accountId, importId, range.from, range.to, page].join("|");
  const txns = useApi(
    async () => ({
      key: filterKey,
      ...(await listTransactions({
        search: search || undefined,
        type,
        category_id: categoryId,
        account_id: accountId,
        import_id: importId,
        date_from: range.from,
        date_to: range.to,
        page,
        page_size: PAGE_SIZE,
      })),
    }),
    [filterKey]
  );

  const editor = useDialog<Transaction>();

  // Unusual-charge alerts, fetched once and mapped by transaction id. If they fail
  // to load, the markers are simply left out (DESIGN.md §4.10 feature 6).
  const alerts = useApi(listAlerts, []);
  const { hidden: dismissedAlerts, dismiss: dismissAlert } = useAlertDismiss();
  const alertByTx = useMemo(() => {
    const map = new Map<number, TransactionAlert>();
    for (const a of alerts.data ?? []) {
      if (dismissedAlerts.has(a.id)) continue;
      for (const id of a.transaction_ids) if (!map.has(id)) map.set(id, a);
    }
    return map;
  }, [alerts.data, dismissedAlerts]);

  const colors = useMemo(() => categoryColors(categories.data ?? []), [categories.data]);
  const categoryById = useMemo(() => new Map((categories.data ?? []).map((c) => [c.id, c])), [categories.data]);
  const accountById = useMemo(() => new Map((accounts.data ?? []).map((a) => [a.id, a])), [accounts.data]);

  const groups = useMemo(() => {
    const byDay = new Map<string, Transaction[]>();
    for (const t of txns.data?.items ?? []) {
      const key = toDateKey(new Date(t.date));
      byDay.set(key, [...(byDay.get(key) ?? []), t]);
    }
    return Array.from(byDay, ([day, items]) => ({
      day,
      items,
      net: items.reduce((n, t) => n + (t.type === "income" ? t.amount : -t.amount), 0),
    }));
  }, [txns.data]);

  const filtersActive = Boolean(search || type || categoryId || accountId || importId || customRange || params.get("period"));
  const totals = txns.data?.totals;
  const pageCount = txns.data ? Math.ceil(txns.data.total / PAGE_SIZE) : 0;
  const refresh = () => {
    txns.reload();
    accounts.reload();
  };

  async function remove(t: Transaction) {
    try {
      await deleteTransaction(t.id);
    } catch (e) {
      toast(errorMessage(e), { tone: "error" });
      return;
    }
    refresh();
    toast("Transaction deleted", {
      action: {
        label: "Undo",
        onClick: async () => {
          try {
            await createTransaction(toInput(t));
            refresh();
            toast("Transaction restored");
          } catch (e) {
            toast(errorMessage(e), { tone: "error" });
          }
        },
      },
    });
  }

  const categoryOptions = (categories.data ?? []).filter((c) => !type || c.type === type);
  // Only show a selected id once its option exists, so the select never holds an unknown value.
  const categoryValue = categoryId && categoryOptions.some((c) => c.id === categoryId) ? categoryId : "";
  const accountValue = accountId && accountById.has(accountId) ? accountId : "";

  return (
    <>
      <PageHeader
        title="Transactions"
        subtitle="Every rupee in and out, searchable."
        actions={
          <>
            <Button variant="outlined" startIcon={<FileUploadOutlinedIcon />} onClick={() => navigate("/import")}>
              Import
            </Button>
            <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => editor.show(null)}>
              Add transaction
            </Button>
          </>
        }
      />

      {/* ---------- Filters: one row above everything they scope ---------- */}
      <Reveal index={0}>
        <Stack direction="row" gap={1.5} flexWrap="wrap" alignItems="center" mb={3}>
          <TextField
            size="small"
            placeholder="Search payee or note"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            sx={{ flex: "1 1 220px", maxWidth: { sm: 300 } }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchRoundedIcon fontSize="small" sx={{ color: COLORS.faint }} />
                  </InputAdornment>
                ),
              },
              htmlInput: { "aria-label": "Search transactions" },
            }}
          />
          <ToggleButtonGroup
            exclusive
            size="small"
            value={type ?? "all"}
            onChange={(_, v) => v && update({ type: v === "all" ? null : v, category_id: null })}
            aria-label="Type"
            sx={{ flex: { xs: "1 1 100%", sm: "0 0 auto" }, "& .MuiToggleButton-root": { flex: { xs: 1, sm: "0 0 auto" } } }}
          >
            <ToggleButton value="all">All</ToggleButton>
            <ToggleButton value="expense">Expenses</ToggleButton>
            <ToggleButton value="income">Income</ToggleButton>
          </ToggleButtonGroup>
          <TextField
            select
            size="small"
            label="Category"
            slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
            value={categoryValue}
            onChange={(e) => update({ category_id: e.target.value ? String(e.target.value) : null })}
            sx={{ minWidth: 160, flex: selectFlex }}
          >
            <MenuItem value="">All categories</MenuItem>
            {categoryOptions.map((c) => (
              <MenuItem key={c.id} value={c.id}>
                {c.name}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Account"
            slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
            value={accountValue}
            onChange={(e) => update({ account_id: e.target.value ? String(e.target.value) : null })}
            sx={{ minWidth: 150, flex: selectFlex }}
          >
            <MenuItem value="">All accounts</MenuItem>
            {(accounts.data ?? []).map((a) => (
              <MenuItem key={a.id} value={a.id}>
                {a.name}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Period"
            value={customRange ? "custom" : period}
            onChange={(e) => update({ period: e.target.value === defaultPeriod ? null : e.target.value, date_from: null, date_to: null })}
            sx={{ minWidth: 150, flex: selectFlex }}
          >
            {customRange && (
              <MenuItem value="custom">
                {formatDate(parseDateKey(customRange.from))} – {formatDate(parseDateKey(customRange.to), { year: true })}
              </MenuItem>
            )}
            {PERIODS.map((p) => (
              <MenuItem key={p.value} value={p.value}>
                {p.label}
              </MenuItem>
            ))}
          </TextField>
          {importId && (
            <Chip
              icon={<FileUploadOutlinedIcon />}
              label="From one import"
              onDelete={() => update({ import_id: null })}
              sx={{
                height: 36,
                background: COLORS.surface,
                border: `1px solid ${COLORS.border}`,
                color: COLORS.ink,
                "& .MuiChip-icon": { color: COLORS.muted, fontSize: 17 },
                "& .MuiChip-deleteIcon": { color: COLORS.faint, "&:hover": { color: COLORS.ink } },
              }}
            />
          )}
          {filtersActive && (
            <Button size="small" onClick={clearFilters}>
              Clear filters
            </Button>
          )}
        </Stack>
      </Reveal>

      {/* ---------- Totals for the filtered set ---------- */}
      <Reveal index={1}>
        <Panel sx={{ mb: 3 }}>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4, 1fr)" },
              gap: 3,
              ...refetchSx(txns.loading && Boolean(totals)),
            }}
          >
            {totals ? (
              <>
                <Stat label="Income" value={totals.income} format={formatRupees} />
                <Stat label="Expenses" value={totals.expense} format={formatRupees} />
                <Stat label="Net" value={totals.income - totals.expense} format={formatRupeesSigned} />
                <Stat label="Transactions" value={txns.data!.total} format={formatCount} />
              </>
            ) : (
              Array.from({ length: 4 }, (_, i) => <SkeletonStat key={i} />)
            )}
          </Box>
        </Panel>
      </Reveal>

      {/* ---------- List ---------- */}
      <Reveal index={2}>
        <Panel>
          {txns.error && (
            <Box mb={2}>
              <ErrorNotice message={txns.error} onRetry={txns.reload} />
            </Box>
          )}
          {!txns.data && txns.loading && <SkeletonRows rows={8} />}
          {txns.data && txns.data.total === 0 && (
            <EmptyState
              icon={<ReceiptLongOutlinedIcon />}
              title={filtersActive ? "Nothing matches these filters" : "No transactions this month"}
              body={filtersActive ? "Try a wider period or clear the filters." : "Add your first one, or look at an earlier period."}
              action={
                filtersActive ? (
                  <Button variant="outlined" onClick={clearFilters}>
                    Clear filters
                  </Button>
                ) : (
                  <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => editor.show(null)}>
                    Add transaction
                  </Button>
                )
              }
            />
          )}

          {txns.data && (
            <Box key={txns.data.key} className="cs-fade" sx={refetchSx(txns.loading)}>
              <TransitionGroup component={null}>
                {groups.map((group) => (
                  <Collapse key={group.day}>
                    <Box
                      component="section"
                      aria-label={formatDayLabel(group.items[0].date)}
                      mb={1}
                      sx={{
                        "& .tx-row": { borderBottom: `1px solid ${COLORS.border}` },
                        "& > .MuiCollapse-root:last-child .tx-row": { borderBottom: "none" },
                      }}
                    >
                      <Stack direction="row" justifyContent="space-between" sx={{ py: 1, borderBottom: `1px solid ${COLORS.border}` }}>
                        <Typography fontSize={12.5} fontWeight={600} color={COLORS.muted}>
                          {formatDayLabel(group.items[0].date)}
                        </Typography>
                        <Typography fontSize={12.5} fontFamily={FONT_MONO} color={COLORS.muted} sx={{ fontVariantNumeric: "tabular-nums" }}>
                          {formatINR(group.net, { sign: true })}
                        </Typography>
                      </Stack>
                      <TransitionGroup component={null}>
                        {group.items.map((t) => (
                          <Collapse key={t.id}>
                            <TransactionRow
                              t={t}
                              category={categoryById.get(t.category_id)}
                              color={colors.get(t.category_id)}
                              account={t.account_id ? accountById.get(t.account_id) : undefined}
                              alert={alertByTx.get(t.id)}
                              onOpen={() => editor.show(t)}
                              onLooksFine={() => {
                                const a = alertByTx.get(t.id);
                                if (a) dismissAlert(a);
                              }}
                              onDelete={() => remove(t)}
                            />
                          </Collapse>
                        ))}
                      </TransitionGroup>
                    </Box>
                  </Collapse>
                ))}
              </TransitionGroup>
            </Box>
          )}

          {pageCount > 1 && (
            <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems="center" gap={1.5} mt={2}>
              <Typography fontSize={13} color={COLORS.muted}>
                Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, txns.data!.total)} of {txns.data!.total}
              </Typography>
              <Pagination
                count={pageCount}
                page={page}
                onChange={(_, p) => update({ page: p === 1 ? null : String(p) })}
                shape="rounded"
                size="small"
              />
            </Stack>
          )}
        </Panel>
      </Reveal>

      <TransactionDialog
        key={editor.key}
        open={editor.open}
        transaction={editor.value}
        defaults={{ account_id: accountId ?? null, category_id: categoryId, type: type ?? (categoryId ? categoryById.get(categoryId)?.type : undefined) }}
        categories={categories.data ?? []}
        accounts={accounts.data ?? []}
        onClose={editor.close}
        onSaved={(_, action) => {
          refresh();
          toast(action === "created" ? "Transaction added" : "Transaction updated");
        }}
        onDelete={(t) => {
          editor.close();
          remove(t);
        }}
      />
    </>
  );
}
