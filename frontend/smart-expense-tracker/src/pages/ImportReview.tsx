import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Box, Button, InputAdornment, ListSubheader, Menu, MenuItem, Skeleton, Stack, TextField, Tooltip, Typography } from "@mui/material";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import PageHeader from "../components/PageHeader";
import Panel from "../components/Panel";
import ConfirmDialog from "../components/ConfirmDialog";
import CategoryDot from "../components/CategoryDot";
import { ErrorNotice } from "../components/LoadState";
import { SkeletonRows } from "../components/Skeletons";
import { AnimatedNumber, Reveal } from "../components/motion";
import ImportSteps from "../components/import/ImportSteps";
import DoneState from "../components/import/DoneState";
import ReviewRows, { type RowCallbacks } from "../components/import/ReviewRows";
import BulkBar from "../components/import/BulkBar";
import ApplyPrompt from "../components/import/ApplyPrompt";
import ColumnMapper from "../components/import/ColumnMapper";
import { formatPeriod, plural } from "../components/import/labels";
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
import { useApi } from "../hooks/useApi";
import { useToast } from "../context/toast";
import { categoryColors } from "../lib/categories";
import { formatDate, formatRupees, parseDateKey, toDateKey } from "../lib/format";
import { DURATION, transition } from "../lib/motion";
import { COLORS, FONT_MONO } from "../theme";

const PAGE = 50;

type Filter = "all" | "needs" | "duplicates" | "transfers" | "skipped";

const FILTERS: { key: Filter; label: string; test: (r: ImportRow) => boolean }[] = [
  { key: "all", label: "All", test: () => true },
  { key: "needs", label: "Needs category", test: (r) => r.include && r.category_id === null },
  { key: "duplicates", label: "Duplicates", test: (r) => r.flags.includes("duplicate") },
  { key: "transfers", label: "Transfers", test: (r) => r.flags.includes("transfer") },
  { key: "skipped", label: "Skipped", test: (r) => !r.include },
];

function countRows(rows: ImportRow[]): ImportCounts {
  return {
    total: rows.length,
    included: rows.filter((r) => r.include).length,
    duplicates: rows.filter((r) => r.flags.includes("duplicate")).length,
    transfers: rows.filter((r) => r.flags.includes("transfer")).length,
    uncategorized: rows.filter((r) => r.include && r.category_id === null).length,
  };
}

// What the server will do with an update, applied locally first so the table
// responds instantly. The server's reply then replaces these rows.
function applyLocal(row: ImportRow, update: Omit<ImportRowsUpdate, "row_ids">, category: Category | undefined): ImportRow {
  let next = row;
  if (category && category.type === row.type) next = { ...next, category_id: category.id, category_source: "manual", confidence: null, reason: "You picked this." };
  if (update.description) next = { ...next, description: update.description.trim() };
  if (update.include !== undefined) next = { ...next, include: update.include };
  return next;
}

interface Finished {
  imported: number;
  duplicates: number;
  transfers: number;
  other: number;
  rules: number;
}

// ---------------- Summary ----------------

function SummaryStat({ value, label, tone, active, onClick }: { value: number; label: string; tone?: "warning" | "accent"; active?: boolean; onClick?: () => void }) {
  const color = tone === "warning" ? COLORS.warning : tone === "accent" ? COLORS.accent : COLORS.ink;
  const content = (
    <>
      <Typography fontSize={{ xs: 22, md: 26 }} fontWeight={600} color={color} lineHeight={1.15} sx={{ letterSpacing: "-0.01em" }}>
        <AnimatedNumber value={value} format={(n) => Math.round(n).toLocaleString("en-IN")} />
      </Typography>
      <Typography fontSize={13} color={COLORS.muted} mt={0.25}>
        {label}
      </Typography>
    </>
  );
  if (!onClick) return <Box py={0.5}>{content}</Box>;
  return (
    <Box
      component="button"
      type="button"
      onClick={onClick}
      aria-pressed={active}
      sx={{
        textAlign: "left",
        border: "none",
        background: "none",
        fontFamily: "inherit",
        cursor: "pointer",
        p: 0,
        py: 0.5,
        borderBottom: `2px solid ${active ? COLORS.accent : "transparent"}`,
        transition: transition("border-color", DURATION.instant),
        "&:hover": { borderBottomColor: active ? COLORS.accent : COLORS.border },
        "&:focus-visible": { outline: `2px solid ${COLORS.accent}`, outlineOffset: 2 },
      }}
    >
      {content}
    </Box>
  );
}

function Reconciliation({ batch }: { batch: ImportBatch }) {
  const line = (icon: ReactNode, color: string, text: ReactNode) => (
    <Stack direction="row" gap={1} alignItems="flex-start" sx={{ color, fontSize: 13.5, lineHeight: 1.5 }}>
      <Box sx={{ mt: "1px", display: "flex" }}>{icon}</Box>
      <Box>{text}</Box>
    </Stack>
  );
  if (batch.reconciled === null) {
    return line(<InfoOutlinedIcon sx={{ fontSize: 17 }} />, COLORS.muted, "This file has no running balance, so the totals can't be checked against the bank. Glance over the rows before importing.");
  }
  const range = (
    <Box component="span" fontFamily={FONT_MONO} fontSize={12.5} color={COLORS.muted} sx={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
      ({formatRupees(batch.opening_balance ?? 0)} → {formatRupees(batch.closing_balance ?? 0)})
    </Box>
  );
  if (batch.reconciled) {
    return line(
      <CheckCircleOutlineRoundedIcon sx={{ fontSize: 17 }} />,
      COLORS.accent,
      <>
        <Box component="span" fontWeight={600}>
          Balances match the statement
        </Box>{" "}
        {range}
      </>
    );
  }
  return (
    <Box sx={{ borderLeft: `3px solid ${COLORS.negative}`, background: COLORS.negativeSoft, px: 1.5, py: 1 }}>
      {line(
        <ErrorOutlineRoundedIcon sx={{ fontSize: 17 }} />,
        COLORS.negative,
        <>
          <Box component="span" fontWeight={600}>
            Balances don't add up {range}.
          </Box>{" "}
          Some rows may not have been read correctly. Check the file, or download it again, before importing.
        </>
      )}
    </Box>
  );
}

// ---------------- Review (status "ready") ----------------

function Review({ batch, subtitle, onCommitted }: { batch: ImportBatch; subtitle: ReactNode; onCommitted: (finished: Finished) => void }) {
  const toast = useToast();
  const navigate = useNavigate();
  const rowsApi = useApi(() => listImportRows(batch.id), [batch.id]);
  const categoriesApi = useApi(listCategories, []);

  // Local copy of the rows, edited optimistically; refreshed whenever the server
  // list is (re)loaded.
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [synced, setSynced] = useState<ImportRow[] | undefined>(undefined);
  if (rowsApi.data !== synced) {
    setSynced(rowsApi.data);
    if (rowsApi.data) setRows(rowsApi.data);
  }
  const rowsRef = useRef<ImportRow[] | null>(rows);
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
  const [discardOpen, setDiscardOpen] = useState(false);
  const tableTop = useRef<HTMLDivElement>(null);

  const categories = useMemo(() => categoriesApi.data ?? [], [categoriesApi.data]);
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const colors = useMemo(() => categoryColors(categories), [categories]);

  // Existing transactions the duplicates match, for the badge tooltips.
  // Only the window the duplicates fall in (±3 days), paged 100 at a time.
  const duplicateDates = useMemo(() => (rowsApi.data ?? []).filter((r) => r.duplicate_of !== null).map((r) => r.date).sort(), [rowsApi.data]);
  const firstDuplicate = duplicateDates[0];
  const lastDuplicate = duplicateDates[duplicateDates.length - 1];
  const shiftDays = (key: string, days: number) => toDateKey(new Date(parseDateKey(key).getTime() + days * 86400000));
  const matchesApi = useApi(
    () =>
      firstDuplicate
        ? listAllTransactions({ account_id: batch.account_id ?? undefined, date_from: shiftDays(firstDuplicate, -3), date_to: shiftDays(lastDuplicate, 3) })
        : Promise.resolve(null),
    [batch.id, firstDuplicate, lastDuplicate]
  );
  const matches = useMemo(() => new Map((matchesApi.data ?? []).map((t) => [t.id, t])), [matchesApi.data]);

  const counts = useMemo(() => countRows(rows ?? []), [rows]);
  const skippedDuplicates = (rows ?? []).filter((r) => r.flags.includes("duplicate") && !r.include).length;
  const skippedTransfers = (rows ?? []).filter((r) => r.flags.includes("transfer") && !r.include).length;

  const filterCounts = useMemo(() => Object.fromEntries(FILTERS.map((f) => [f.key, (rows ?? []).filter(f.test).length])) as Record<Filter, number>, [rows]);
  const filtered = useMemo(() => {
    const test = FILTERS.find((f) => f.key === filter)!.test;
    const q = search.trim().toLowerCase();
    return (rows ?? []).filter((r) => test(r) && (!q || `${r.description} ${r.raw_description} ${r.amount}`.toLowerCase().includes(q)));
  }, [rows, filter, search]);
  const visible = filtered.slice(0, limit);

  const changeFilter = (next: Filter) => {
    setFilter(next);
    setLimit(PAGE);
    setSelected(new Set());
  };

  const mutate = useCallback(
    async (ids: number[], update: Omit<ImportRowsUpdate, "row_ids">) => {
      const before = rowsRef.current;
      const idSet = new Set(ids);
      const category = update.category_id !== undefined ? categoryById.get(update.category_id) : undefined;
      setRows((rs) => rs && rs.map((r) => (idSet.has(r.id) ? applyLocal(r, update, category) : r)));
      try {
        const result = await updateImportRows(batch.id, { row_ids: ids, ...update });
        const byId = new Map(result.rows.map((r) => [r.id, r]));
        setRows((rs) => rs && rs.map((r) => byId.get(r.id) ?? r));
        return result.rows;
      } catch (e) {
        setRows(before);
        toast(errorMessage(e), { tone: "error" });
        return null;
      }
    },
    [batch.id, categoryById, toast]
  );

  const makeRule = useCallback(
    async (row: ImportRow, category: Category) => {
      const pattern = row.merchant_key.toUpperCase();
      try {
        await createRule({ pattern, category_id: category.id, rename_to: row.description }, { applyToExisting: false });
        setRulesCreated((n) => n + 1);
        rowsApi.reload();
        return pattern;
      } catch (e) {
        toast(errorMessage(e), { tone: "error" });
        return null;
      }
    },
    [rowsApi, toast]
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
        if (await mutate([row.id], { description: name })) toast(`Renamed to “${name}”`);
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
    if (!target || !category || !rows) return;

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
    const previous = new Map((rows ?? []).filter((r) => selected.has(r.id)).map((r) => [r.id, r.include]));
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
      toast(`${plural(result.imported, "transaction")} imported`);
      onCommitted({ imported: result.imported, duplicates: skippedDuplicates, transfers: skippedTransfers, other: result.skipped - skippedDuplicates - skippedTransfers, rules: rulesCreated });
    } catch (e) {
      toast(errorMessage(e), { tone: "error" });
      setCommitting(false);
    }
  }

  const blocked = counts.uncategorized > 0 ? `${plural(counts.uncategorized, "row")} still ${counts.uncategorized === 1 ? "needs" : "need"} a category. Pick one for each, or skip them.` : counts.included === 0 ? "Every row is skipped. Include at least one to import." : null;

  const visibleIds = visible.map((r) => r.id);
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
            <Button variant="outlined" onClick={() => setDiscardOpen(true)} disabled={committing}>
              Discard
            </Button>
            <Tooltip title={blocked ?? ""} disableHoverListener={!blocked} disableFocusListener={!blocked} disableTouchListener={!blocked}>
              <span>
                <Button variant="contained" onClick={commit} disabled={!rows || Boolean(blocked) || committing}>
                  {committing ? "Importing…" : rows ? `Import ${plural(counts.included, "transaction")}` : "Import"}
                </Button>
              </span>
            </Tooltip>
          </>
        }
      />
      <Reveal index={0} sx={{ mb: 3 }}>
        <ImportSteps step={3} />
      </Reveal>

      {rowsApi.error && !rows && <ErrorNotice message={rowsApi.error} onRetry={rowsApi.reload} />}

      <Reveal index={1} sx={{ mb: 3 }}>
        <Panel>
          <Box sx={{ display: "grid", gap: { xs: 2.5, md: 3 }, gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", sm: "repeat(3, minmax(0, 1fr))", md: "repeat(5, minmax(0, 1fr))" } }}>
            {rows ? (
              <>
                <SummaryStat value={counts.total} label="rows read" />
                <SummaryStat value={counts.included} label="to import" />
                <SummaryStat value={counts.duplicates} label={skippedDuplicates === counts.duplicates ? "duplicates skipped" : `duplicates · ${counts.duplicates - skippedDuplicates} kept`} active={filter === "duplicates"} onClick={() => changeFilter("duplicates")} />
                <SummaryStat value={counts.transfers} label={skippedTransfers === counts.transfers ? "transfers skipped" : `transfers · ${counts.transfers - skippedTransfers} kept`} active={filter === "transfers"} onClick={() => changeFilter("transfers")} />
                <SummaryStat
                  value={counts.uncategorized}
                  label={counts.uncategorized ? "need a category" : "all categorised"}
                  tone={counts.uncategorized ? "warning" : "accent"}
                  active={filter === "needs"}
                  onClick={() => {
                    changeFilter("needs");
                    tableTop.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                />
              </>
            ) : (
              Array.from({ length: 5 }, (_, i) => (
                <Box key={i}>
                  <Skeleton variant="rounded" width={64} height={26} />
                  <Skeleton variant="rounded" width={90} height={12} sx={{ mt: 1 }} />
                </Box>
              ))
            )}
          </Box>
          <Box sx={{ mt: 2.5, pt: 2, borderTop: `1px solid ${COLORS.border}` }}>
            <Reconciliation batch={batch} />
          </Box>
        </Panel>
      </Reveal>

      <Reveal index={2}>
        <Box ref={tableTop} sx={{ scrollMarginTop: 80 }} />
        <Stack direction={{ xs: "column", md: "row" }} alignItems={{ md: "center" }} justifyContent="space-between" gap={2} mb={2}>
          <Stack direction="row" gap={2.5} role="tablist" aria-label="Show rows" sx={{ overflowX: "auto", mx: { xs: -2, md: 0 }, px: { xs: 2, md: 0 }, "&::-webkit-scrollbar": { display: "none" } }}>
            {FILTERS.map((f) => {
              const active = filter === f.key;
              return (
                <Typography
                  key={f.key}
                  component="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => changeFilter(f.key)}
                  fontSize={13.5}
                  fontWeight={600}
                  sx={{
                    flexShrink: 0,
                    background: "none",
                    border: "none",
                    fontFamily: "inherit",
                    px: 0,
                    pb: 0.5,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    color: active ? COLORS.ink : COLORS.muted,
                    borderBottom: `2px solid ${active ? COLORS.accent : "transparent"}`,
                    transition: transition("color, border-color", DURATION.instant),
                    "&:hover": { color: COLORS.ink },
                  }}
                >
                  {f.label}{" "}
                  <Box component="span" fontFamily={FONT_MONO} fontWeight={500} fontSize={12.5} color={f.key === "needs" && filterCounts.needs ? COLORS.warning : COLORS.faint}>
                    {filterCounts[f.key] ?? 0}
                  </Box>
                </Typography>
              );
            })}
          </Stack>
          <TextField
            size="small"
            placeholder="Search rows"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setLimit(PAGE);
            }}
            sx={{ width: { xs: "100%", md: 260 } }}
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
          {!rows ? (
            <SkeletonRows rows={8} />
          ) : (
            <>
              <ReviewRows
                rows={visible}
                groupKey={`${filter}:${search}`}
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
                <Stack alignItems="center" textAlign="center" py={5} gap={0.75}>
                  {filter === "needs" && !search ? (
                    <>
                      <CheckRoundedIcon sx={{ color: COLORS.accent }} />
                      <Typography fontSize={15} fontWeight={600} color={COLORS.ink}>
                        Every row you're importing has a category
                      </Typography>
                      <Typography fontSize={13.5} color={COLORS.muted}>
                        You're ready to import.
                      </Typography>
                    </>
                  ) : (
                    <Typography fontSize={14} color={COLORS.muted}>
                      {search ? `No rows match “${search.trim()}”.` : "No rows here."}
                    </Typography>
                  )}
                </Stack>
              )}
              {filtered.length > 0 && (
                <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems="center" gap={1.5} mt={2}>
                  <Typography fontSize={13} color={COLORS.muted} sx={{ fontVariantNumeric: "tabular-nums" }}>
                    Showing 1–{visibleIds.length} of {filtered.length.toLocaleString("en-IN")}
                  </Typography>
                  {filtered.length > visible.length && (
                    <Button variant="outlined" size="small" onClick={() => setLimit((l) => l + PAGE)}>
                      Show {Math.min(PAGE, filtered.length - visible.length)} more
                    </Button>
                  )}
                </Stack>
              )}
            </>
          )}
        </Panel>
        {/* Room for the bulk bar, so it never covers the last rows. */}
        <Box sx={{ height: selected.size ? 88 : 0, transition: transition("height", DURATION.base) }} />
      </Reveal>

      <Menu
        anchorEl={menu?.anchor}
        open={Boolean(menu)}
        onClose={() => setMenu(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        slotProps={{ paper: { sx: { maxHeight: 380, minWidth: 220 } } }}
      >
        {(groupedMenu ? (["expense", "income"] as TransactionType[]) : [null]).flatMap((type) => [
          ...(type ? [<ListSubheader key={`h-${type}`} sx={{ fontSize: 11.5, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: COLORS.muted, lineHeight: "32px" }}>{type === "expense" ? "Spending" : "Income"}</ListSubheader>] : []),
          ...menuCategories
            .filter((c) => !type || c.type === type)
            .map((c) => (
              <MenuItem key={c.id} selected={menu?.current === c.id} onClick={() => pickCategory(c.id)}>
                <Stack direction="row" alignItems="center" gap={1.25} flex={1}>
                  <CategoryDot color={colors.get(c.id)} size={8} />
                  {c.name}
                </Stack>
                {menu?.current === c.id && <CheckRoundedIcon sx={{ fontSize: 17, color: COLORS.accent, ml: 2 }} />}
              </MenuItem>
            )),
        ])}
      </Menu>

      <BulkBar
        count={selected.size}
        busy={busy}
        onSetCategory={(anchor) => {
          const types = [...new Set((rows ?? []).filter((r) => selected.has(r.id)).map((r) => r.type))];
          setMenu({ anchor, ids: [...selected], mode: "bulk", types, current: null });
        }}
        onSkip={() => bulkInclude(false)}
        onInclude={() => bulkInclude(true)}
        onClear={() => setSelected(new Set())}
      />
      <ApplyPrompt open={Boolean(prompt)} message={prompt?.message ?? ""} onApply={() => applyPrompt(false)} onAlways={() => applyPrompt(true)} onClose={() => setPrompt(null)} />
      <ConfirmDialog
        open={discardOpen}
        title="Discard this import?"
        confirmLabel="Discard"
        message={`Nothing has been saved yet. The ${plural(counts.total, "row")} read from ${batch.file_name} will be thrown away.`}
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

// ---------------- Done / undone ----------------

function Finished({ batch, finished, subtitle, onUndone }: { batch: ImportBatch; finished: Finished | null; subtitle: ReactNode; onUndone: () => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [undoOpen, setUndoOpen] = useState(false);
  const undone = batch.status === "undone";
  const imported = finished?.imported ?? batch.imported_count;

  const skippedParts = finished
    ? [finished.duplicates && plural(finished.duplicates, "duplicate"), finished.transfers && plural(finished.transfers, "transfer"), finished.other > 0 && plural(finished.other, "other row")].filter(Boolean)
    : [batch.counts.duplicates && plural(batch.counts.duplicates, "duplicate"), batch.counts.transfers && plural(batch.counts.transfers, "transfer")].filter(Boolean);
  const skipped = skippedParts.length ? `${skippedParts.length > 1 ? `${skippedParts.slice(0, -1).join(", ")} and ${skippedParts[skippedParts.length - 1]}` : skippedParts[0]} ${skippedParts.length === 1 && (finished ? finished.duplicates + finished.transfers + finished.other : 0) === 1 ? "was" : "were"} skipped.` : "Nothing was skipped.";
  const rules = finished?.rules ? ` ${plural(finished.rules, "rule")} created.` : "";

  return (
    <>
      <PageHeader title={undone ? "Import undone" : "Import finished"} subtitle={subtitle} />
      <Reveal index={0} sx={{ mb: 3 }}>
        <ImportSteps step={4} />
      </Reveal>
      <Reveal index={1}>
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
            title={
              <>
                <AnimatedNumber value={imported} format={(n) => Math.round(n).toLocaleString("en-IN")} /> transaction{imported === 1 ? "" : "s"} imported
              </>
            }
            body={`${finished ? "" : `Imported ${batch.committed_at ? formatDate(batch.committed_at, { year: true }) : ""}. `}${skipped}${rules}`}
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
      </Reveal>
      <ConfirmDialog
        open={undoOpen}
        title="Undo this import?"
        confirmLabel="Undo import"
        message={`${plural(imported, "transaction")} from ${batch.file_name} will be deleted. Your rules stay as they are.`}
        onConfirm={async () => {
          await undoImport(batch.id);
          toast(`Import undone. ${plural(imported, "transaction")} removed.`);
          onUndone();
        }}
        onClose={() => setUndoOpen(false)}
      />
    </>
  );
}

// ---------------- Page ----------------

export default function ImportReview() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const batchId = Number(id);
  const batch = useApi(() => getImport(batchId), [batchId]);
  const sources = useApi(listImportSources, []);
  const accounts = useApi(listAccounts, []);
  const [finished, setFinished] = useState<Finished | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);

  const b = batch.data;
  const source = sources.data?.find((s) => s.id === b?.source_id);
  const account = accounts.data?.find((a) => a.id === b?.account_id);
  const subtitle = b ? (
    <>
      {[source?.name, account?.name].filter(Boolean).join(" · ")}
      {(source || account) && " · "}
      <Box component="span" fontFamily={FONT_MONO} fontSize={12.5} sx={{ overflowWrap: "anywhere" }}>
        {b.file_name}
      </Box>
      {b.period_start && ` · ${formatPeriod(b.period_start, b.period_end)}`}
    </>
  ) : (
    <Skeleton variant="rounded" width={320} height={14} component="span" sx={{ display: "inline-block" }} />
  );

  if (!b) {
    if (batch.error)
      return (
        <>
          <PageHeader title="Review import" />
          <ErrorNotice message={batch.error} onRetry={batch.reload} />
          <Button sx={{ mt: 2 }} onClick={() => navigate("/import?tab=history")}>
            See import history
          </Button>
        </>
      );
    return (
      <>
        <PageHeader title="Review import" subtitle={subtitle} />
        <Skeleton variant="rounded" width={320} height={20} sx={{ mb: 3 }} />
        <Panel sx={{ mb: 3 }}>
          <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "repeat(2, 1fr)", md: "repeat(5, 1fr)" } }}>
            {Array.from({ length: 5 }, (_, i) => (
              <Box key={i}>
                <Skeleton variant="rounded" width={64} height={26} />
                <Skeleton variant="rounded" width={90} height={12} sx={{ mt: 1 }} />
              </Box>
            ))}
          </Box>
        </Panel>
        <Panel>
          <SkeletonRows rows={8} />
        </Panel>
      </>
    );
  }

  if (finished || b.status === "committed" || b.status === "undone") {
    return (
      <Finished
        batch={b}
        finished={b.status === "undone" ? null : finished}
        subtitle={subtitle}
        onUndone={() => {
          setFinished(null);
          batch.reload();
        }}
      />
    );
  }

  if (b.status === "needs_mapping") {
    return (
      <>
        <ColumnMapper key={b.id} batch={b} subtitle={subtitle} onDiscard={() => setDiscardOpen(true)} onMapped={batch.reload} />
        <ConfirmDialog
          open={discardOpen}
          title="Discard this import?"
          confirmLabel="Discard"
          message={`Nothing has been saved yet. ${b.file_name} will be thrown away.`}
          onConfirm={async () => {
            await undoImport(b.id);
            toast("Import discarded");
            navigate("/import");
          }}
          onClose={() => setDiscardOpen(false)}
        />
      </>
    );
  }

  return <Review key={b.id} batch={b} subtitle={subtitle} onCommitted={(f) => (setFinished(f), batch.reload())} />;
}
