import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Box, Button, Checkbox, Skeleton, Stack, Tooltip, Typography } from "@mui/material";
import PageHeader from "../components/PageHeader";
import Panel from "../components/Panel";
import Stat from "../components/Stat";
import ConfirmDialog from "../components/ConfirmDialog";
import CategoryDot from "../components/CategoryDot";
import { ErrorNotice } from "../components/LoadState";
import { SkeletonRows, SkeletonStat } from "../components/Skeletons";
import { Sheet } from "../components/motion";
import ImportSteps from "../components/import/ImportSteps";
import DoneState from "../components/import/DoneState";
import Badge, { type BadgeTone } from "../components/Badge";
import { listOf, plural } from "../components/import/labels";
import { commitHoldingImport, discardHoldingImport, getHoldingImport, listImportSources, updateHoldingImportRow } from "../api";
import { errorMessage } from "../api/errors";
import type { HoldingImport, HoldingImportMatch, HoldingImportRow } from "../api/types";
import { combine, useApi } from "../hooks/useApi";
import { useToast } from "../context/toast";
import { ASSET_CLASSES } from "../lib/categories";
import { formatDate, formatINR, formatRupees } from "../lib/format";
import { transition } from "../lib/motion";
import { refreshData } from "../lib/queryClient";
import { COLORS } from "../theme";

const COLUMNS = { xs: "34px minmax(0, 1fr) auto", md: "40px minmax(0, 1fr) 132px 150px 128px" };
const wide = { display: { xs: "none", md: "flex" } };
const units = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });
const classMeta = new Map(ASSET_CLASSES.map((a) => [a.type, a]));
const statsGrid = { display: "grid", gap: { xs: 2.5, md: 3 }, gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "repeat(4, minmax(0, 1fr))" } } as const;
const formatCount = (n: number) => String(Math.round(n));

const MATCH: Record<HoldingImportMatch, { label: string; tone: BadgeTone; tip: string }> = {
  new: { label: "New", tone: "neutral", tip: "Not in Centsible yet. It will be added." },
  update: { label: "Updated", tone: "neutral", tip: "Already in Centsible. Units or price changed since you last updated it." },
  unchanged: { label: "Unchanged", tone: "muted", tip: "Same units and price as in Centsible. Nothing to do." },
  missing: { label: "Not in file", tone: "warning", tip: "Came from an earlier statement but isn't in this one, so it may have been sold. Tick it to remove it." },
};

const isChange = (r: HoldingImportRow) => r.include && r.match !== "unchanged";

function counts(rows: HoldingImportRow[]) {
  const by = (m: HoldingImportMatch) => rows.filter((r) => r.match === m);
  return {
    new: by("new").length,
    update: by("update").length,
    unchanged: by("unchanged").length,
    missing: by("missing").length,
    created: by("new").filter((r) => r.include).length,
    updated: by("update").filter((r) => r.include).length,
    removed: by("missing").filter((r) => r.include).length,
  };
}

function HoldingRow({ row, onToggle }: { row: HoldingImportRow; onToggle: (row: HoldingImportRow) => void }) {
  const meta = classMeta.get(row.asset_class);
  const match = MATCH[row.match];
  const missing = row.match === "missing";
  const value = row.units * row.current_price;
  const detail = [row.sub_category, row.plan && (row.plan === "direct" ? "Direct" : "Regular"), row.platform, row.symbol].filter(Boolean).join(" · ");
  const unitText =
    row.match === "update" && row.previous_units !== null && row.previous_units !== row.units
      ? `${units.format(row.previous_units)} → ${units.format(row.units)}`
      : missing
        ? `${units.format(row.previous_units ?? 0)} → 0`
        : `${units.format(row.units)} u`;
  const dim = { opacity: row.match === "unchanged" || (!row.include && !missing) ? 0.6 : 1, transition: transition("opacity") };

  return (
    <Box
      role="row"
      sx={{
        display: "grid",
        gridTemplateColumns: COLUMNS,
        columnGap: { xs: 1, md: 2 },
        alignItems: "center",
        pl: { xs: 1.25, md: 2.25 },
        pr: { xs: 2.5, md: 3 },
        py: 1.5,
        minHeight: 64,
        borderBottom: `1px solid ${COLORS.border}`,
        "&:last-of-type": { borderBottom: "none" },
      }}
    >
      <Box role="cell">
        {row.match === "unchanged" ? (
          <Box sx={{ width: 34, textAlign: "center", color: COLORS.muted }}>—</Box>
        ) : (
          <Checkbox
            size="small"
            checked={row.include}
            onChange={() => onToggle(row)}
            slotProps={{ input: { "aria-label": `${missing ? "Remove" : "Apply"} ${row.name}` } }}
            sx={{ p: 0.75, color: COLORS.faint }}
          />
        )}
      </Box>
      <Box role="cell" minWidth={0} sx={dim}>
        <Stack direction="row" alignItems="center" gap={1} minWidth={0}>
          <Typography fontSize={14} fontWeight={600} color={COLORS.ink} noWrap>
            {row.name}
          </Typography>
          <Badge tone={match.tone} tip={match.tip}>
            {match.label}
          </Badge>
        </Stack>
        <Stack direction="row" alignItems="center" gap={0.75} mt={0.25} minWidth={0}>
          <Box sx={{ display: { md: "none" }, flexShrink: 0 }}>
            <CategoryDot color={meta?.color} />
          </Box>
          <Typography fontSize={13} color={COLORS.muted} noWrap>
            {detail || "—"}
          </Typography>
        </Stack>
        <Typography fontSize={12} color={COLORS.muted} noWrap sx={{ display: { md: "none" } }}>
          {unitText}
        </Typography>
      </Box>
      <Stack role="cell" direction="row" alignItems="center" gap={0.75} sx={{ ...wide, ...dim }}>
        <CategoryDot color={meta?.color} size={8} />
        <Typography fontSize={14} color={COLORS.ink}>
          {meta?.label ?? "Other"}
        </Typography>
      </Stack>
      <Typography role="cell" fontSize={13} color={row.match === "update" ? COLORS.ink : COLORS.muted} sx={{ ...wide, ...dim, justifyContent: "flex-end", whiteSpace: "nowrap" }}>
        {unitText}
      </Typography>
      <Box role="cell" textAlign="right" sx={dim}>
        {missing ? (
          <Typography fontSize={14} fontWeight={600} color={row.include ? COLORS.negative : COLORS.warning}>
            {row.include ? "Will be removed" : "Remove?"}
          </Typography>
        ) : (
          <>
            <Typography fontSize={14} fontWeight={600} color={COLORS.ink} sx={{ whiteSpace: "nowrap" }}>
              {formatRupees(value)}
            </Typography>
            <Typography fontSize={12} color={COLORS.muted} sx={{ whiteSpace: "nowrap" }}>
              @ {formatINR(row.current_price)}
            </Typography>
          </>
        )}
      </Box>
    </Box>
  );
}

function Review({
  found,
  sourceName,
  editRow,
}: {
  found: HoldingImport;
  sourceName: string;
  editRow: (id: number, change: Partial<HoldingImportRow>) => void;
}) {
  const toast = useToast();
  const navigate = useNavigate();
  const { rows } = found;
  const [applying, setApplying] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const c = counts(rows);
  const changes = rows.filter(isChange).length;

  async function toggle(row: HoldingImportRow) {
    const include = !row.include;
    editRow(row.id, { include });
    try {
      await updateHoldingImportRow(found.id, row.id, include);
    } catch (e) {
      editRow(row.id, { include: !include });
      toast(errorMessage(e), { tone: "error" });
    }
  }

  async function apply() {
    setApplying(true);
    try {
      await commitHoldingImport(found.id);
      refreshData();
    } catch (e) {
      toast(errorMessage(e), { tone: "error" });
      setApplying(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Review investment statement"
        subtitle={
          <>
            {sourceName} ·{" "}
            <Box component="span" sx={{ overflowWrap: "anywhere" }}>
              {found.file_name}
            </Box>
            {found.statement_date && ` · as of ${formatDate(found.statement_date, { year: true })}`}
          </>
        }
        actions={
          <>
            <Button variant="outlined" onClick={() => setDiscardOpen(true)} disabled={applying}>
              Discard
            </Button>
            <Tooltip title={changes ? "" : "Tick at least one holding to apply."}>
              <span>
                <Button variant="contained" onClick={apply} disabled={applying || changes === 0}>
                  {applying ? "Applying…" : `Apply ${plural(changes, "change")}`}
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
          <Stat label="New" value={c.new} format={formatCount} />
          <Stat label="Updated" value={c.update} format={formatCount} />
          <Stat label="Unchanged" value={c.unchanged} format={formatCount} />
          <Stat label="No longer in the statement" value={c.missing} format={formatCount} valueColor={c.missing ? COLORS.warning : COLORS.ink} />
        </Box>
        <Typography fontSize={14} color={COLORS.muted} mt={2.5} pt={2} sx={{ borderTop: `1px solid ${COLORS.border}` }}>
          Matched to your holdings by ISIN, then by name. Prices are as of the statement date. Holdings you added by hand stay as they are unless they appear here.
        </Typography>
      </Panel>
      <Panel title="Holdings in this statement" subtitle="Untick anything you don't want to change.">
        <Box role="table" aria-label="Holdings in this statement" sx={{ mx: { xs: -2.5, md: -3 }, mb: { xs: -2.5, md: -3 } }}>
          <Box
            role="row"
            sx={{ display: { xs: "none", md: "grid" }, gridTemplateColumns: COLUMNS.md, columnGap: 2, alignItems: "center", pl: 2.25, pr: 3, pb: 1.25, borderBottom: `1px solid ${COLORS.border}`, color: COLORS.muted, fontSize: 13, fontWeight: 500 }}
          >
            <span />
            <span role="columnheader">Holding</span>
            <span role="columnheader">Asset class</span>
            <span role="columnheader" style={{ textAlign: "right" }}>
              Units
            </span>
            <span role="columnheader" style={{ textAlign: "right" }}>
              Value
            </span>
          </Box>
          {rows.map((row) => (
            <HoldingRow key={row.id} row={row} onToggle={toggle} />
          ))}
        </Box>
      </Panel>
      <ConfirmDialog
        open={discardOpen}
        title="Discard this statement?"
        confirmLabel="Discard"
        message={`Nothing has been changed yet. The ${plural(rows.length, "holding")} read from ${found.file_name} will be thrown away.`}
        onConfirm={async () => {
          await discardHoldingImport(found.id);
          toast("Statement discarded");
          navigate("/import?kind=investment");
        }}
        onClose={() => setDiscardOpen(false)}
      />
    </>
  );
}

function Done({ found, sourceName }: { found: HoldingImport; sourceName: string }) {
  const navigate = useNavigate();
  const c = counts(found.rows);
  const parts = [c.created > 0 && `${plural(c.created, "holding")} added`, c.updated > 0 && `${c.updated} updated`, c.removed > 0 && `${c.removed} removed`].filter((p) => p !== false);
  return (
    <>
      <PageHeader title="Portfolio updated" subtitle={`${sourceName} · ${found.file_name}`} />
      <Box sx={{ mb: 3 }}>
        <ImportSteps step={4} />
      </Box>
      <DoneState
        title="Your portfolio is up to date"
        body={`${parts.length ? listOf(parts) : "Nothing needed changing"}. Prices are as of ${found.statement_date ? formatDate(found.statement_date, { year: true }) : "the statement date"}.`}
        actions={
          <>
            <Button variant="contained" onClick={() => navigate("/investments?tab=holdings")}>
              View investments
            </Button>
            <Button onClick={() => navigate("/import?kind=investment")}>Import another</Button>
          </>
        }
      />
    </>
  );
}

function ReviewSkeleton() {
  return (
    <>
      <PageHeader title="Review investment statement" subtitle={<Skeleton variant="rounded" width={300} height={14} component="span" sx={{ display: "inline-block" }} />} />
      <Box sx={{ mb: 3 }}>
        <ImportSteps step={3} />
      </Box>
      <Panel sx={{ mb: 3 }}>
        <Box sx={statsGrid}>
          {Array.from({ length: 4 }, (_, i) => (
            <SkeletonStat key={i} />
          ))}
        </Box>
      </Panel>
      <Panel title="Holdings in this statement">
        <SkeletonRows rows={6} />
      </Panel>
    </>
  );
}

export default function HoldingsImportReview() {
  const { id } = useParams();
  const statement = useApi(getHoldingImport, [Number(id)]);
  const page = combine({ found: statement, sources: useApi(listImportSources, []) });

  if (!page.data) {
    if (!page.error) return <ReviewSkeleton />;
    return (
      <>
        <PageHeader title="Review investment statement" />
        <ErrorNotice message={page.error} onRetry={page.reload} />
      </>
    );
  }

  const { found, sources } = page.data;
  const sourceName = sources.find((s) => s.id === found.source_id)?.name ?? "Investment statement";
  const done = found.status === "committed";

  return (
    <Sheet at={done ? 1 : 0}>
      {done ? (
        <Done found={found} sourceName={sourceName} />
      ) : (
        <Review
          found={found}
          sourceName={sourceName}
          editRow={(rowId, change) => statement.edit((f) => ({ ...f, rows: f.rows.map((r) => (r.id === rowId ? { ...r, ...change } : r)) }))}
        />
      )}
    </Sheet>
  );
}
