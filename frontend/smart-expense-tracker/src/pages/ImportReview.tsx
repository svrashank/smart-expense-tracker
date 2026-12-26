import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Box, Button, InputAdornment, ListSubheader, Menu, MenuItem, Skeleton, Stack, TextField, Tooltip, Typography } from "@mui/material";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import type { SvgIconComponent } from "@mui/icons-material";
import PageHeader from "../components/PageHeader";
import Panel from "../components/Panel";
import Segmented from "../components/Segmented";
import Stat from "../components/Stat";
import ConfirmDialog from "../components/ConfirmDialog";
import CategoryDot from "../components/CategoryDot";
import { ErrorNotice } from "../components/LoadState";
import { SkeletonRows, SkeletonStat } from "../components/Skeletons";
import { Sheet } from "../components/motion";
import { linkButtonSx, menuHeadingSx } from "../components/styles";
import ImportSteps from "../components/import/ImportSteps";
import DoneState from "../components/import/DoneState";
import ReviewRows, { type RowCallbacks } from "../components/import/ReviewRows";
import BulkBar from "../components/import/BulkBar";
import ApplyPrompt from "../components/import/ApplyPrompt";
import ColumnMapper from "../components/import/ColumnMapper";
import { formatPeriod, listOf, plural } from "../components/import/labels";
import {
  commitImport,
  createRule,
  getImport,
  listAccounts,
  listCategories,
  listImportRows,
  listImportSources,
  listAllTransactions,
  undoImport,
  updateImportRows,
} from "../api";
import { errorMessage } from "../api/errors";
import type { Category, ImportBatch, ImportCounts, ImportRow, ImportRowsUpdate, TransactionType } from "../api/types";
import { combine, useApi } from "../hooks/useApi";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { useToast } from "../context/toast";
import { categoryColors } from "../lib/categories";
import { formatDate, formatRupees, parseDateKey, toDateKey } from "../lib/format";
import { DURATION, transition } from "../lib/motion";
import { refreshData } from "../lib/queryClient";
import { COLORS } from "../theme";

const PAGE = 50;

type Filter = "all" | "needs" | "duplicates" | "transfers" | "skipped";

const FILTERS: { key: Filter; label: string; test: (r: ImportRow) => boolean }[] = [
  { key: "all", label: "All", test: () => true },
  { key: "needs", label: "Needs category", test: (r) => r.include && r.category_id === null },
  { key: "duplicates", label: "Duplicates", test: (r) => r.flags.includes("duplicate") },
  { key: "transfers", label: "Transfers", test: (r) => r.flags.includes("transfer") },
  { key: "skipped", label: "Skipped", test: (r) => !r.include },
];

const statsGrid = {
  display: "grid",
  gap: { xs: 2.5, md: 3 },
  gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", sm: "repeat(3, minmax(0, 1fr))", md: "repeat(5, minmax(0, 1fr))" },
} as const;

const formatCount = (n: number) => Math.round(n).toLocaleString("en-IN");

// The batch and its rows, together: mapping the columns, importing and undoing all
// change both at once.
async function loadReview(id: number) {
  const [batch, rows] = await Promise.all([getImport(id), listImportRows(id)]);
  return { batch, rows };
}

function countRows(rows: ImportRow[]): ImportCounts {
  return {
    total: rows.length,
    included: rows.filter((r) => r.include).length,
    duplicates: rows.filter((r) => r.flags.includes("duplicate")).length,
    transfers: rows.filter((r) => r.flags.includes("transfer")).length,
    uncategorized: rows.filter((r) => r.include && r.category_id === null).length,
  };
}

// What the server will do with an update, applied here first so the table responds
// at once. The server's reply then replaces these rows.
function applyLocal(row: ImportRow, update: Omit<ImportRowsUpdate, "row_ids">, category: Category | undefined): ImportRow {
  let next = row;
  if (category && category.type === row.type) next = { ...next, category_id: category.id, category_source: "manual", confidence: null, reason: "You picked this." };
  if (update.description) next = { ...next, description: update.description.trim() };
  if (update.include !== undefined) next = { ...next, include: update.include };
  return next;
}

// The days the duplicates fall in, 3 either side: enough to find what they match.
function duplicateWindow(batch: ImportBatch, rows: ImportRow[]) {
  const dates = rows
    .filter((r) => r.duplicate_of !== null)
    .map((r) => r.date)
    .sort();
  if (dates.length === 0) return null;
  const shift = (key: string, days: number) => {
    const d = parseDateKey(key);
    return toDateKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days));
  };
  return { account_id: batch.account_id ?? undefined, date_from: shift(dates[0], -3), date_to: shift(dates[dates.length - 1], 3) };
}

interface Finished {
  imported: number;
  duplicates: number;
  transfers: number;
  other: number;
  rules: number;
}

// ---------------- Checks under the summary ----------------

function CheckLine({ icon: Icon, color, children }: { icon: SvgIconComponent; color: string; children: ReactNode }) {
  return (
    <Stack direction="row" gap={1} alignItems="flex-start" color={COLORS.ink} fontSize={14}>
      <Icon aria-hidden sx={{ fontSize: 18, color, mt: "1.5px" }} />
      <Box>{children}</Box>
    </Stack>
  );
}

function Reconciliation({ batch }: { batch: ImportBatch }) {
  if (batch.reconciled === null) {
    return (
      <CheckLine icon={InfoOutlinedIcon} color={COLORS.muted}>
        This file has no running balance, so the totals can't be checked against the bank. Glance over the rows before importing.
      </CheckLine>
    );
  }
  const range = `${formatRupees(batch.opening_balance ?? 0)} → ${formatRupees(batch.closing_balance ?? 0)}`;
  if (!batch.reconciled) {
    return <ErrorNotice message={`Balances don't add up (${range}). Some rows may not have been read correctly. Check the file, or download it again, before importing.`} />;
  }
  return (
    <CheckLine icon={CheckCircleOutlineRoundedIcon} color={COLORS.positive}>
      Balances match the statement{" "}
      <Box component="span" color={COLORS.muted} sx={{ whiteSpace: "nowrap" }}>
        ({range})
      </Box>
    </CheckLine>
  );
}

// ---------------- Review (status "ready") ----------------

function Review({
  batch,
  rows,
  categories,
  editRows,
  subtitle,
  onDiscard,
  onCommitted,
}: {
  batch: ImportBatch;
  rows: ImportRow[];
  categories: Category[];
  editRows: (change: (rows: ImportRow[]) => ImportRow[]) => void;
  subtitle: ReactNode;
  onDiscard: () => void;
  onCommitted: (finished: Finished) => void;
}) {
  const toast = useToast();
  const reduced = useReducedMotion();
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [menu, setMenu] = useState<{ anchor: HTMLElement; ids: number[]; mode: "row" | "bulk"; types: TransactionType[]; current: number | null } | null>(null);
  const [prompt, setPrompt] = useState<{ message: string; ids: number[]; category: Category; row: ImportRow } | null>(null);
  const [rulesCreated, setRulesCreated] = useState(0);
  const [busy, setBusy] = useState(false);
  const [committing, setCommitting] = useState(false);
  const tableTop = useRef<HTMLDivElement>(null);

  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const colors = useMemo(() => categoryColors(categories), [categories]);

  // Existing transactions the duplicates match, for the badge tooltips.
  const around = useMemo(() => duplicateWindow(batch, rows), [batch, rows]);
  const existing = useApi(listAllTransactions, [around ?? {}], { enabled: around !== null });
  const matches = useMemo(() => new Map((existing.data ?? []).map((t) => [t.id, t])), [existing.data]);

  const counts = useMemo(() => countRows(rows), [rows]);
  const skippedDuplicates = rows.filter((r) => r.flags.includes("duplicate") && !r.include).length;
  const skippedTransfers = rows.filter((r) => r.flags.includes("transfer") && !r.include).length;

  const filterOptions = useMemo(
    () =>
      FILTERS.map((f) => ({
        value: f.key,
        label: (
          <>
            {f.label}
            <Box component="span" fontWeight={500} color={COLORS.muted}>
              {rows.filter(f.test).length}
            </Box>
          </>
        ),
      })),
    [rows]
  );
  const filtered = useMemo(() => {
    const test = FILTERS.find((f) => f.key === filter)!.test;
    const q = search.trim().toLowerCase();
    return rows.filter((r) => test(r) && (!q || `${r.description} ${r.raw_description} ${r.amount}`.toLowerCase().includes(q)));
  }, [rows, filter, search]);
  const visible = filtered.slice(0, limit);

  const changeFilter = (next: Filter) => {
    setFilter(next);
    setLimit(PAGE);
    setSelected(new Set());
  };

  const mutate = useCallback(
    async (ids: number[], update: Omit<ImportRowsUpdate, "row_ids">) => {
      // Puts these rows in place of the ones with the same id.
      const swap = (changed: ImportRow[]) => {
        const byId = new Map(changed.map((r) => [r.id, r]));
        editRows((all) => all.map((r) => byId.get(r.id) ?? r));
      };
      const before = rowsRef.current.filter((r) => ids.includes(r.id));
      const category = update.category_id !== undefined ? categoryById.get(update.category_id) : undefined;
      swap(before.map((r) => applyLocal(r, update, category)));
      try {
        const result = await updateImportRows(batch.id, { row_ids: ids, ...update });
        swap(result.rows);
        return result.rows;
      } catch (e) {
        swap(before);
        toast(errorMessage(e), { tone: "error" });
        return null;
      }
    },
    [batch.id, categoryById, editRows, toast]
  );

  const makeRule = useCallback(
    async (row: ImportRow, category: Category) => {
      const pattern = row.merchant_key.toUpperCase();
      try {
        await createRule({ pattern, category_id: category.id, rename_to: row.description }, { applyToExisting: false });
        setRulesCreated((n) => n + 1);
        refreshData();
        return pattern;
      } catch (e) {
        toast(errorMessage(e), { tone: "error" });
        return null;
      }
    },
    [toast]
  );

  const callbacks = useMemo<RowCallbacks>(
    () => ({
      onToggle: (id) =>
        setSelected((s) => {
          const next = new Set(s);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
        }),
      onPickCategory: (anchor, row) => setMenu({ anchor, ids: [row.id], mode: "row", types: [row.type], current: row.category_id }),
      onRename: async (row, name) => {
        setPrompt(null);
        await mutate([row.id], { description: name });
      },
      onInclude: async (row, include) => {
        setPrompt(null);
        if (await mutate([row.id], { include }))
          toast(include ? `${row.description} will be imported` : `${row.description} skipped`, { action: { label: "Undo", onClick: () => mutate([row.id], { include: !include }) } });
      },
    }),
    [mutate, toast]
  );

  async function pickCategory(categoryId: number) {
    const target = menu;
    setMenu(null);
    setPrompt(null);
    const category = categoryById.get(categoryId);
    if (!target || !category) return;

    if (target.mode === "row") {
      const row = rows.find((r) => r.id === target.ids[0])!;
      if (row.category_id === categoryId) return;
      if (!(await mutate([row.id], { category_id: categoryId }))) return;
      const similar = rows.filter(
        (r) => r.id !== row.id && r.merchant_key === row.merchant_key && r.type === row.type && r.category_id !== categoryId && r.category_source !== "manual" && !r.flags.includes("transfer")
      );
      if (similar.length > 0) {
        setPrompt({ message: `Apply ${category.name} to ${similar.length} more ${row.description} row${similar.length === 1 ? "" : "s"}?`, ids: similar.map((r) => r.id), category, row });
      } else {
        toast(`${row.description} set to ${category.name}`, {
          action: {
            label: "Always",
            onClick: async () => {
              const pattern = await makeRule(row, category);
              if (pattern) toast(`Rule added: “${pattern}” goes to ${category.name} from now on.`);
            },
          },
        });
      }
      return;
    }

    const ids = target.ids;
    const matching = rows.filter((r) => ids.includes(r.id) && r.type === category.type).length;
    const others = ids.length - matching;
    setBusy(true);
    const changed = await mutate(ids, { category_id: categoryId });
    setBusy(false);
    if (!changed) return;
    setSelected(new Set());
    toast(
      `${plural(matching, "row")} set to ${category.name}.${others ? ` ${plural(others, category.type === "expense" ? "income row" : "spending row")} left as ${others === 1 ? "it was" : "they were"}.` : ""}`
    );
  }

  async function bulkInclude(include: boolean) {
    setPrompt(null);
    const ids = [...selected];
    const previous = new Map(rows.filter((r) => selected.has(r.id)).map((r) => [r.id, r.include]));
    setBusy(true);
    const changed = await mutate(ids, { include });
    setBusy(false);
    if (!changed) return;
    setSelected(new Set());
    toast(`${plural(ids.length, "row")} ${include ? "included" : "skipped"}`, {
      action: {
        label: "Undo",
        onClick: () => {
          const back = ids.filter((id) => previous.get(id) !== include);
          if (back.length) mutate(back, { include: !include });
        },
      },
    });
  }

  async function applyPrompt(always: boolean) {
    const current = prompt;
    setPrompt(null);
    if (!current) return;
    const changed = await mutate(current.ids, { category_id: current.category.id });
    if (!changed) return;
    if (!always) {
      toast(`${plural(current.ids.length, `more ${current.row.description} row`)} set to ${current.category.name}`);
      return;
    }
    const pattern = await makeRule(current.row, current.category);
    if (pattern) toast(`Done. A rule now puts “${pattern}” in ${current.category.name}.`);
  }

  async function commit() {
    setPrompt(null);
    setCommitting(true);
    try {
      const result = await commitImport(batch.id);
      refreshData();
      onCommitted({ imported: result.imported, duplicates: skippedDuplicates, transfers: skippedTransfers, other: result.skipped - skippedDuplicates - skippedTransfers, rules: rulesCreated });
    } catch (e) {
      toast(errorMessage(e), { tone: "error" });
      setCommitting(false);
    }
  }

  const needs = counts.uncategorized;
  const blocked = needs > 0 ? "Every row needs a category before you can import. Pick one for each, or skip them." : counts.included === 0 ? "Every row is skipped. Include at least one to import." : null;

  const filteredIds = filtered.map((r) => r.id);
  const selectedInView = filteredIds.filter((id) => selected.has(id)).length;
  const allState = selectedInView === 0 ? "none" : selectedInView === filteredIds.length ? "all" : "some";

  const menuCategories = menu ? categories.filter((c) => menu.types.includes(c.type)) : [];
  const groupedMenu = menu && menu.types.length > 1;

  return (
    <>
      <PageHeader
        title="Review import"
        subtitle={subtitle}
        actions={
          <>
            <Button variant="outlined" onClick={onDiscard} disabled={committing}>
              Discard
            </Button>
            <Tooltip title={blocked ?? ""}>
              <span>
                <Button variant="contained" onClick={commit} disabled={Boolean(blocked) || committing}>
                  {committing ? "Importing…" : `Import ${plural(counts.included, "transaction")}`}
                </Button>
              </span>
            </Tooltip>
          </>
        }
      />
      <Box sx={{ mb: 3 }}>
        <ImportSteps step={3} />
      </Box>

      <Panel sx={{ mb: 3 }}>
        <Box sx={statsGrid}>
          <Stat label="Rows read" value={counts.total} format={formatCount} />
          <Stat label="To import" value={counts.included} format={formatCount} />
          <Stat label={skippedDuplicates === counts.duplicates ? "Duplicates skipped" : `Duplicates, ${counts.duplicates - skippedDuplicates} kept`} value={counts.duplicates} format={formatCount} />
          <Stat label={skippedTransfers === counts.transfers ? "Transfers skipped" : `Transfers, ${counts.transfers - skippedTransfers} kept`} value={counts.transfers} format={formatCount} />
          <Stat label="Need a category" value={needs} format={formatCount} valueColor={needs ? COLORS.warning : COLORS.ink} />
        </Box>
        <Stack gap={1} sx={{ mt: 2.5, pt: 2, borderTop: `1px solid ${COLORS.border}` }}>
          <Reconciliation batch={batch} />
          {needs > 0 ? (
            <CheckLine icon={WarningAmberRoundedIcon} color={COLORS.warning}>
              {plural(needs, "row")} still {needs === 1 ? "needs" : "need"} a category.{" "}
              <Box
                component="button"
                type="button"
                onClick={() => {
                  changeFilter("needs");
                  tableTop.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
                }}
                sx={{ ...linkButtonSx, fontSize: 14 }}
              >
                Show {needs === 1 ? "it" : "them"}
              </Box>
            </CheckLine>
          ) : (
            <CheckLine icon={CheckCircleOutlineRoundedIcon} color={COLORS.positive}>
              Every row you're importing has a category
            </CheckLine>
          )}
        </Stack>
      </Panel>

      <Box ref={tableTop} sx={{ scrollMarginTop: 80 }} />
      <Stack direction={{ xs: "column", md: "row" }} alignItems={{ md: "center" }} justifyContent="space-between" gap={2} mb={2}>
        <Segmented label="Show rows" value={filter} options={filterOptions} onChange={changeFilter} />
        <TextField
          size="small"
          placeholder="Search rows"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setLimit(PAGE);
          }}
          sx={{ width: { xs: "100%", md: 260 }, flexShrink: 0 }}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRoundedIcon fontSize="small" sx={{ color: COLORS.faint }} />
                </InputAdornment>
              ),
            },
            htmlInput: { "aria-label": "Search rows" },
          }}
        />
      </Stack>

      <Panel>
        <ReviewRows
          rows={visible}
          groupKey={`${filter}:${search}:${limit}`}
          selected={selected}
          allState={allState}
          onToggleAll={() => setSelected(allState === "all" ? new Set() : new Set(filteredIds))}
          categories={categoryById}
          colors={colors}
          matches={matches}
          endYear={(batch.period_end ?? "").slice(0, 4)}
          callbacks={callbacks}
        />
        {filtered.length === 0 && (
          <Typography fontSize={14} color={COLORS.muted} textAlign="center" py={5}>
            {search ? `No rows match “${search.trim()}”.` : filter === "needs" ? "Every row you're importing has a category. You're ready to import." : "No rows here."}
          </Typography>
        )}
        {filtered.length > 0 && (
          <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems="center" gap={1.5} mt={2}>
            <Typography fontSize={13} color={COLORS.muted}>
              Showing 1–{visible.length} of {filtered.length.toLocaleString("en-IN")}
            </Typography>
            {filtered.length > visible.length && (
              <Button variant="outlined" size="small" onClick={() => setLimit((l) => l + PAGE)}>
                Show {Math.min(PAGE, filtered.length - visible.length)} more
              </Button>
            )}
          </Stack>
        )}
      </Panel>
      {/* Room for the bulk bar, so it never covers the last rows. */}
      <Box sx={{ height: selected.size ? 88 : 0, transition: transition("height", DURATION.move) }} />

      <Menu
        anchorEl={menu?.anchor}
        open={Boolean(menu)}
        onClose={() => setMenu(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        slotProps={{ paper: { sx: { maxHeight: 380, minWidth: 220 } } }}
      >
        {(groupedMenu ? (["expense", "income"] as TransactionType[]) : [null]).flatMap((type) => [
          ...(type
            ? [
                <ListSubheader key={`h-${type}`} sx={menuHeadingSx}>
                  {type === "expense" ? "Spending" : "Income"}
                </ListSubheader>,
              ]
            : []),
          ...menuCategories
            .filter((c) => !type || c.type === type)
            .map((c) => (
              <MenuItem key={c.id} selected={menu?.current === c.id} onClick={() => pickCategory(c.id)}>
                <Stack direction="row" alignItems="center" gap={1.25} flex={1}>
                  <CategoryDot color={colors.get(c.id)} size={8} />
                  {c.name}
                </Stack>
                {menu?.current === c.id && <CheckRoundedIcon sx={{ fontSize: 18, color: COLORS.accent, ml: 2 }} />}
              </MenuItem>
            )),
        ])}
      </Menu>

      <BulkBar
        count={selected.size}
        busy={busy}
        onSetCategory={(anchor) => {
          const types = [...new Set(rows.filter((r) => selected.has(r.id)).map((r) => r.type))];
          setMenu({ anchor, ids: [...selected], mode: "bulk", types, current: null });
        }}
        onSkip={() => bulkInclude(false)}
        onInclude={() => bulkInclude(true)}
        onClear={() => setSelected(new Set())}
      />
      <ApplyPrompt open={Boolean(prompt)} message={prompt?.message ?? ""} onApply={() => applyPrompt(false)} onAlways={() => applyPrompt(true)} onClose={() => setPrompt(null)} />
    </>
  );
}

// ---------------- Done / undone ----------------

function Done({ batch, finished, subtitle, onUndone }: { batch: ImportBatch; finished: Finished | null; subtitle: ReactNode; onUndone: () => void }) {
  const navigate = useNavigate();
  const [undoOpen, setUndoOpen] = useState(false);
  const undone = batch.status === "undone" && !finished;
  const imported = finished?.imported ?? batch.imported_count;

  // Right after importing we know exactly what was skipped. Later, only what was flagged.
  const { duplicates, transfers } = finished ?? batch.counts;
  const other = finished?.other ?? 0;
  const parts = [duplicates > 0 && plural(duplicates, "duplicate"), transfers > 0 && plural(transfers, "transfer"), other > 0 && plural(other, "other row")].filter((p) => p !== false);
  const skipped = parts.length ? `${listOf(parts)} ${duplicates + transfers + other === 1 ? "was" : "were"} skipped.` : "Nothing was skipped.";
  const when = finished || !batch.committed_at ? "" : `Imported on ${formatDate(batch.committed_at, { year: true })}. `;
  const rules = finished?.rules ? ` ${plural(finished.rules, "rule")} created.` : "";

  return (
    <>
      <PageHeader title={undone ? "Import undone" : "Import finished"} subtitle={subtitle} />
      <Box sx={{ mb: 3 }}>
        <ImportSteps step={4} />
      </Box>
      {undone ? (
        <DoneState
          tone="undone"
          title="This import was undone"
          body={`The ${plural(batch.imported_count, "transaction")} from ${batch.file_name} were removed. Nothing else changed.`}
          actions={
            <>
              <Button variant="contained" onClick={() => navigate("/import")}>
                Import a statement
              </Button>
              <Button variant="outlined" onClick={() => navigate("/import?tab=history")}>
                See import history
              </Button>
            </>
          }
        />
      ) : (
        <DoneState
          title={`${plural(imported, "transaction")} imported`}
          body={`${when}${skipped}${rules}`}
          actions={
            <>
              <Button variant="contained" onClick={() => navigate(`/transactions?import_id=${batch.id}`)}>
                View transactions
              </Button>
              <Button variant="outlined" onClick={() => setUndoOpen(true)}>
                Undo import
              </Button>
              <Button onClick={() => navigate("/import")}>Import another</Button>
            </>
          }
        />
      )}
      <ConfirmDialog
        open={undoOpen}
        title="Undo this import?"
        confirmLabel="Undo import"
        message={`${plural(imported, "transaction")} from ${batch.file_name} will be deleted. Your rules stay as they are.`}
        onConfirm={async () => {
          await undoImport(batch.id);
          onUndone();
        }}
        onClose={() => setUndoOpen(false)}
      />
    </>
  );
}

// ---------------- Page ----------------

function ReviewSkeleton() {
  return (
    <>
      <PageHeader title="Review import" subtitle={<Skeleton variant="rounded" width={320} height={14} component="span" sx={{ display: "inline-block" }} />} />
      <Box sx={{ mb: 3 }}>
        <ImportSteps step={3} />
      </Box>
      <Panel sx={{ mb: 3 }}>
        <Box sx={statsGrid}>
          {Array.from({ length: 5 }, (_, i) => (
            <SkeletonStat key={i} />
          ))}
        </Box>
      </Panel>
      <Panel>
        <SkeletonRows rows={8} />
      </Panel>
    </>
  );
}

export default function ImportReview() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const review = useApi(loadReview, [Number(id)]);
  const page = combine({ review, sources: useApi(listImportSources, []), accounts: useApi(listAccounts, []), categories: useApi(listCategories, []) });
  const [finished, setFinished] = useState<Finished | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);

  const { edit } = review;
  const editRows = useCallback((change: (rows: ImportRow[]) => ImportRow[]) => edit((d) => ({ ...d, rows: change(d.rows) })), [edit]);

  if (!page.data) {
    if (!page.error) return <ReviewSkeleton />;
    return (
      <>
        <PageHeader title="Review import" />
        <ErrorNotice message={page.error} onRetry={page.reload} />
        <Button sx={{ mt: 2 }} onClick={() => navigate("/import?tab=history")}>
          See import history
        </Button>
      </>
    );
  }

  const { sources, accounts, categories } = page.data;
  const { batch, rows } = page.data.review;
  const done = finished !== null || batch.status === "committed" || batch.status === "undone";
  const from = [sources.find((s) => s.id === batch.source_id)?.name, accounts.find((a) => a.id === batch.account_id)?.name, batch.file_name].filter(Boolean).join(" · ");
  const subtitle = (
    <Box component="span" sx={{ overflowWrap: "anywhere" }}>
      {from}
      {batch.period_start && ` · ${formatPeriod(batch.period_start, batch.period_end)}`}
    </Box>
  );

  return (
    <>
      <Sheet at={done ? 2 : batch.status === "ready" ? 1 : 0}>
        {done ? (
          <Done batch={batch} finished={finished} subtitle={subtitle} onUndone={() => setFinished(null)} />
        ) : batch.status === "ready" ? (
          <Review batch={batch} rows={rows} categories={categories} editRows={editRows} subtitle={subtitle} onDiscard={() => setDiscardOpen(true)} onCommitted={setFinished} />
        ) : (
          <ColumnMapper batch={batch} subtitle={subtitle} onDiscard={() => setDiscardOpen(true)} onMapped={refreshData} />
        )}
      </Sheet>
      <ConfirmDialog
        open={discardOpen}
        title="Discard this import?"
        confirmLabel="Discard"
        message={`Nothing has been saved yet. ${rows.length ? `The ${plural(rows.length, "row")} read from ${batch.file_name}` : batch.file_name} will be thrown away.`}
        onConfirm={async () => {
          await undoImport(batch.id);
          toast("Import discarded");
          navigate("/import");
        }}
        onClose={() => setDiscardOpen(false)}
      />
    </>
  );
}
