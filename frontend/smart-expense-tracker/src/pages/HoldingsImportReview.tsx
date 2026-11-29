import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Box, Button, Checkbox, Skeleton, Stack, Tooltip, Typography } from "@mui/material";
import PageHeader from "../components/PageHeader";
import Panel from "../components/Panel";
import ConfirmDialog from "../components/ConfirmDialog";
import CategoryDot from "../components/CategoryDot";
import { ErrorNotice } from "../components/LoadState";
import { SkeletonRows } from "../components/Skeletons";
import { AnimatedNumber, Reveal } from "../components/motion";
import ImportSteps from "../components/import/ImportSteps";
import DoneState from "../components/import/DoneState";
import Badge, { type BadgeTone } from "../components/import/Badge";
import { plural } from "../components/import/labels";
import { commitHoldingImport, discardHoldingImport, getHoldingImport, listImportSources, updateHoldingImportRow } from "../api";
import { errorMessage } from "../api/errors";
import type { HoldingImport, HoldingImportMatch, HoldingImportRow } from "../api/types";
import { useApi } from "../hooks/useApi";
import { useToast } from "../context/toast";
import { ASSET_CLASSES } from "../lib/categories";
import { formatDate, formatINR, formatRupees } from "../lib/format";
import { DURATION, transition } from "../lib/motion";
import { COLORS, FONT_MONO } from "../theme";

const COLUMNS = { xs: "34px minmax(0, 1fr) auto", md: "40px minmax(0, 1fr) 132px 150px 128px" };
const wide = { display: { xs: "none", md: "flex" } };
const units = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });
const classMeta = new Map(ASSET_CLASSES.map((a) => [a.type, a]));

const MATCH: Record<HoldingImportMatch, { label: string; tone: BadgeTone; tip: string }> = {
  new: { label: "New", tone: "accent", tip: "Not in Centsible yet. It will be added." },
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

function Summary({ value, label, tone }: { value: number; label: string; tone?: string }) {
  return (
    <Box>
      <Typography fontSize={{ xs: 22, md: 26 }} fontWeight={600} color={tone ?? COLORS.ink} lineHeight={1.15}>
        <AnimatedNumber value={value} />
      </Typography>
      <Typography fontSize={13} color={COLORS.muted} mt={0.25}>
        {label}
      </Typography>
    </Box>
  );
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
  const dim = { opacity: row.match === "unchanged" || (!row.include && !missing) ? 0.6 : 1, transition: transition("opacity", DURATION.fast) };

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
          <Box sx={{ width: 34, textAlign: "center", color: COLORS.faint }}>—</Box>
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
          <Typography fontSize={14.5} fontWeight={600} color={COLORS.ink} noWrap>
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
          <Typography fontSize={12.5} color={COLORS.muted} noWrap>
            {detail || "—"}
          </Typography>
        </Stack>
        <Typography fontFamily={FONT_MONO} fontSize={11.5} color={COLORS.faint} noWrap sx={{ display: { md: "none" } }}>
          {unitText}
        </Typography>
      </Box>
      <Stack role="cell" direction="row" alignItems="center" gap={0.75} sx={{ ...wide, ...dim }}>
        <CategoryDot color={meta?.color} size={8} />
        <Typography fontSize={13.5} color={COLORS.ink}>
          {meta?.label ?? "Other"}
        </Typography>
      </Stack>
      <Typography role="cell" fontFamily={FONT_MONO} fontSize={13} color={row.match === "update" ? COLORS.ink : COLORS.muted} sx={{ ...wide, ...dim, justifyContent: "flex-end", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
        {unitText}
      </Typography>
      <Box role="cell" textAlign="right" sx={dim}>
        {missing ? (
          <Typography fontSize={13.5} fontWeight={600} color={row.include ? COLORS.negative : COLORS.warning}>
            {row.include ? "Will be removed" : "Remove?"}
          </Typography>
        ) : (
          <>
            <Typography fontFamily={FONT_MONO} fontSize={14} fontWeight={600} color={COLORS.ink} sx={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
              {formatRupees(value)}
            </Typography>
            <Typography fontFamily={FONT_MONO} fontSize={11.5} color={COLORS.faint} sx={{ whiteSpace: "nowrap" }}>
              @ {formatINR(row.current_price)}
            </Typography>
          </>
        )}
      </Box>
    </Box>
  );
}

function Review({ found, sourceName, onCommitted }: { found: HoldingImport; sourceName: string; onCommitted: () => void }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [rows, setRows] = useState(found.rows);
  const [applying, setApplying] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const c = counts(rows);
  const changes = rows.filter(isChange).length;

  async function toggle(row: HoldingImportRow) {
    const include = !row.include;
    setRows((rs) => rs.map((r) => (r.id === row.id ? { ...r, include } : r)));
    try {
      await updateHoldingImportRow(found.id, row.id, include);
      toast(row.match === "missing" ? (include ? `${row.name} will be removed` : `${row.name} stays`) : include ? `${row.name} will be applied` : `${row.name} skipped`);
    } catch (e) {
      setRows((rs) => rs.map((r) => (r.id === row.id ? { ...r, include: !include } : r)));
      toast(errorMessage(e), { tone: "error" });
    }
  }

  async function apply() {
    setApplying(true);
    try {
      const result = await commitHoldingImport(found.id);
      toast(`Portfolio updated. ${plural(result.created + result.updated + result.removed, "change")} applied.`);
      onCommitted();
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
            <Box component="span" fontFamily={FONT_MONO} fontSize={12.5} sx={{ overflowWrap: "anywhere" }}>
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
      <Reveal index={0} sx={{ mb: 3 }}>
        <ImportSteps step={3} />
      </Reveal>
      <Reveal index={1} sx={{ mb: 3 }}>
        <Panel>
          <Box sx={{ display: "grid", gap: { xs: 2.5, md: 3 }, gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "repeat(4, minmax(0, 1fr))" } }}>
            <Summary value={c.new} label="new" tone={c.new ? COLORS.accent : undefined} />
            <Summary value={c.update} label="updated" />
            <Summary value={c.unchanged} label="unchanged" />
            <Summary value={c.missing} label="no longer in statement" tone={c.missing ? COLORS.warning : undefined} />
          </Box>
          <Typography fontSize={13.5} color={COLORS.muted} mt={2.5} pt={2} sx={{ borderTop: `1px solid ${COLORS.border}` }}>
            Matched to your holdings by ISIN, then by name. Prices are as of the statement date. Holdings you added by hand stay as they are unless they appear here.
          </Typography>
        </Panel>
      </Reveal>
      <Reveal index={2}>
        <Panel title="Holdings in this statement" subtitle="Untick anything you don't want to change.">
          <Box role="table" aria-label="Holdings in this statement" sx={{ mx: { xs: -2.5, md: -3 }, mb: { xs: -2.5, md: -3 } }}>
            <Box
              role="row"
              sx={{ display: { xs: "none", md: "grid" }, gridTemplateColumns: COLUMNS.md, columnGap: 2, alignItems: "center", pl: 2.25, pr: 3, pb: 1.25, borderBottom: `1px solid ${COLORS.border}`, color: COLORS.muted, fontSize: 12.5, fontWeight: 500 }}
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
      </Reveal>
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

export default function HoldingsImportReview() {
  const { id } = useParams();
  const navigate = useNavigate();
  const found = useApi(() => getHoldingImport(Number(id)), [id]);
  const sources = useApi(listImportSources, []);
  const sourceName = useMemo(() => sources.data?.find((s) => s.id === found.data?.source_id)?.name ?? "Investment statement", [sources.data, found.data]);

  if (!found.data) {
    if (found.error)
      return (
        <>
          <PageHeader title="Review investment statement" />
          <ErrorNotice message={found.error} onRetry={found.reload} />
        </>
      );
    return (
      <>
        <PageHeader title="Review investment statement" subtitle={<Skeleton variant="rounded" width={300} height={14} component="span" sx={{ display: "inline-block" }} />} />
        <Skeleton variant="rounded" width={320} height={20} sx={{ mb: 3 }} />
        <Panel sx={{ mb: 3 }}>
          <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "repeat(2, 1fr)", md: "repeat(4, 1fr)" } }}>
            {Array.from({ length: 4 }, (_, i) => (
              <Box key={i}>
                <Skeleton variant="rounded" width={48} height={26} />
                <Skeleton variant="rounded" width={90} height={12} sx={{ mt: 1 }} />
              </Box>
            ))}
          </Box>
        </Panel>
        <Panel title="Holdings in this statement">
          <SkeletonRows rows={6} />
        </Panel>
      </>
    );
  }

  const data = found.data;
  if (data.status === "committed") {
    const c = counts(data.rows);
    const parts = [c.created && `${plural(c.created, "holding")} added`, c.updated && `${c.updated} updated`, c.removed && `${c.removed} removed`].filter(Boolean) as string[];
    const sentence = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}.` : parts.length ? `${parts[0]}.` : "Nothing needed changing.";
    return (
      <>
        <PageHeader title="Portfolio updated" subtitle={`${sourceName} · ${data.file_name}`} />
        <Reveal index={0} sx={{ mb: 3 }}>
          <ImportSteps step={4} />
        </Reveal>
        <Reveal index={1}>
          <DoneState
            title="Your portfolio is up to date"
            body={`${sentence} Prices are as of ${data.statement_date ? formatDate(data.statement_date, { year: true }) : "the statement date"}.`}
            actions={
              <>
                <Button variant="contained" onClick={() => navigate("/investments?tab=holdings")}>
                  View investments
                </Button>
                <Button onClick={() => navigate("/import?kind=investment")}>Import another</Button>
              </>
            }
          />
        </Reveal>
      </>
    );
  }

  return <Review key={data.id} found={data} sourceName={sourceName} onCommitted={found.reload} />;
}
