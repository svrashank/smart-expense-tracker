import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Box, Button, Collapse, Skeleton, Stack, Typography } from "@mui/material";
import FileUploadOutlinedIcon from "@mui/icons-material/FileUploadOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import UndoRoundedIcon from "@mui/icons-material/UndoRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import PlayArrowOutlinedIcon from "@mui/icons-material/PlayArrowOutlined";
import ShowChartOutlinedIcon from "@mui/icons-material/ShowChartOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import Panel from "../Panel";
import EmptyState from "../EmptyState";
import RowMenu, { type RowMenuItem } from "../RowMenu";
import ConfirmDialog from "../ConfirmDialog";
import { ErrorNotice } from "../LoadState";
import { refetchSx, rowHoverSx } from "../styles";
import { Reveal, TransitionGroup } from "../motion";
import Badge, { type BadgeTone } from "./Badge";
import { SourceMonogram } from "./SourceTile";
import { discardHoldingImport, listAccounts, listHoldingImports, listImportSources, listImports, undoImport } from "../../api";
import type { HoldingImport, ImportBatch, ImportSource } from "../../api/types";
import { useApi } from "../../hooks/useApi";
import { useDialog } from "../../hooks/useDialog";
import { useToast } from "../../context/toast";
import { formatDate } from "../../lib/format";
import { COLORS, FONT_MONO } from "../../theme";
import { STATUS_LABELS, formatPeriod, plural } from "./labels";

interface HistoryRow {
  key: string;
  to: string;
  source: Pick<ImportSource, "id" | "name" | "kind">;
  investment: boolean;
  account: string;
  file: string;
  period: string;
  imported: number | null;
  when: string;
  status: string;
  tone: BadgeTone;
  batch?: ImportBatch;
  holdings?: HoldingImport;
}

const COLUMNS = { xs: "minmax(0, 1fr) 36px", md: "minmax(0, 2.2fr) minmax(0, 1fr) minmax(0, 1.4fr) 72px 76px 148px 40px" };
const wide = { display: { xs: "none", md: "block" } };

function toneFor(status: ImportBatch["status"]): BadgeTone {
  if (status === "committed") return "accent";
  if (status === "undone") return "muted";
  return "warning";
}

const whenLabel = (iso: string) => formatDate(iso, { year: new Date(iso).getFullYear() !== new Date().getFullYear() });

export default function HistoryTab({ onNew }: { onNew: () => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const batches = useApi(listImports, []);
  const holdingImports = useApi(listHoldingImports, []);
  const sources = useApi(listImportSources, []);
  const accounts = useApi(listAccounts, []);
  const undoer = useDialog<HistoryRow>();

  const rows = useMemo<HistoryRow[] | undefined>(() => {
    if (!batches.data || !holdingImports.data || !sources.data || !accounts.data) return undefined;
    const sourceOf = (id: string) => sources.data!.find((s) => s.id === id) ?? { id, name: "Statement", kind: "generic" as const };
    const statementRows = batches.data.map((b) => ({
      key: `s${b.id}`,
      to: `/import/${b.id}`,
      source: sourceOf(b.source_id),
      investment: false,
      account: accounts.data!.find((a) => a.id === b.account_id)?.name ?? "—",
      file: b.file_name,
      period: formatPeriod(b.period_start, b.period_end),
      imported: b.status === "committed" ? b.imported_count : null,
      when: b.committed_at ?? b.created_at,
      status: STATUS_LABELS[b.status],
      tone: toneFor(b.status),
      batch: b,
    }));
    const holdingRows = holdingImports.data.map((h) => ({
      key: `h${h.id}`,
      to: `/import/holdings/${h.id}`,
      source: sourceOf(h.source_id),
      investment: true,
      account: "Investments",
      file: h.file_name,
      period: h.statement_date ? `As of ${formatDate(h.statement_date, { year: true })}` : "—",
      imported: h.status === "committed" ? h.rows.filter((r) => r.include && r.match !== "unchanged").length : null,
      when: h.committed_at ?? h.created_at,
      status: h.status === "committed" ? "Imported" : "Waiting for review",
      tone: (h.status === "committed" ? "accent" : "warning") as BadgeTone,
      holdings: h,
    }));
    return [...statementRows, ...holdingRows].sort((a, b) => b.when.localeCompare(a.when));
  }, [batches.data, holdingImports.data, sources.data, accounts.data]);

  const loading = batches.loading || holdingImports.loading;
  const error = batches.error ?? holdingImports.error ?? sources.error ?? accounts.error;
  const reload = () => {
    batches.reload();
    holdingImports.reload();
  };

  function menuFor(row: HistoryRow): RowMenuItem[] {
    const items: RowMenuItem[] = [];
    const waiting = row.batch ? row.batch.status === "ready" || row.batch.status === "needs_mapping" : row.holdings?.status === "ready";
    if (waiting) {
      items.push({ label: "Continue review", icon: <PlayArrowOutlinedIcon />, onClick: () => navigate(row.to) });
      items.push({ label: "Discard", icon: <DeleteOutlineRoundedIcon />, onClick: () => undoer.show(row), danger: true });
      return items;
    }
    if (row.batch?.status === "committed") {
      items.push({ label: "View transactions", icon: <ReceiptLongOutlinedIcon />, onClick: () => navigate(`/transactions?import_id=${row.batch!.id}`) });
      items.push({ label: "Summary", icon: <VisibilityOutlinedIcon />, onClick: () => navigate(row.to) });
      items.push({ label: "Undo import", icon: <UndoRoundedIcon />, onClick: () => undoer.show(row), danger: true });
      return items;
    }
    if (row.holdings) items.push({ label: "View investments", icon: <ShowChartOutlinedIcon />, onClick: () => navigate("/investments?tab=holdings") });
    items.push({ label: "Summary", icon: <VisibilityOutlinedIcon />, onClick: () => navigate(row.to) });
    return items;
  }

  const target = undoer.value;
  const isUndo = target?.batch?.status === "committed";

  return (
    <Reveal index={1}>
      <Panel title="Past imports" subtitle="Every statement you've read, newest first. Undo one to remove exactly its transactions.">
        {error && (
          <Box mb={2}>
            <ErrorNotice message={error} onRetry={reload} />
          </Box>
        )}
        {!rows && !error && (
          <Stack spacing={0}>
            {Array.from({ length: 4 }, (_, i) => (
              <Stack key={i} direction="row" alignItems="center" gap={1.5} sx={{ py: 1.75, borderTop: `1px solid ${COLORS.border}` }}>
                <Skeleton variant="rounded" width={36} height={36} />
                <Box flex={1}>
                  <Skeleton variant="rounded" width={`${40 + ((i * 13) % 25)}%`} height={13} />
                  <Skeleton variant="rounded" width={`${25 + ((i * 7) % 15)}%`} height={11} sx={{ mt: 0.75 }} />
                </Box>
                <Skeleton variant="rounded" width={120} height={20} />
              </Stack>
            ))}
          </Stack>
        )}
        {rows && rows.length === 0 && (
          <EmptyState
            icon={<FileUploadOutlinedIcon />}
            title="Nothing imported yet"
            body="Statements you import show up here, with a way to undo each one."
            action={
              <Button variant="contained" onClick={onNew}>
                Import a statement
              </Button>
            }
          />
        )}
        {rows && rows.length > 0 && (
          <Box role="table" aria-label="Past imports" sx={{ mx: { xs: -2.5, md: -3 }, mb: { xs: -1, md: -1.5 }, ...refetchSx(loading) }}>
            <Box
              role="row"
              sx={{
                display: { xs: "none", md: "grid" },
                gridTemplateColumns: COLUMNS.md,
                gap: 2,
                px: 3,
                pb: 1.25,
                borderBottom: `1px solid ${COLORS.border}`,
                color: COLORS.muted,
                fontSize: 12.5,
                fontWeight: 500,
              }}
            >
              <span role="columnheader">Source</span>
              <span role="columnheader">Account</span>
              <span role="columnheader">Period</span>
              <span role="columnheader" style={{ textAlign: "right" }}>
                Imported
              </span>
              <span role="columnheader">When</span>
              <span role="columnheader">Status</span>
              <span />
            </Box>
            <TransitionGroup component={null}>
              {rows.map((row) => (
                <Collapse key={row.key}>
                  <Box
                    role="row"
                    tabIndex={0}
                    onClick={() => navigate(row.to)}
                    onKeyDown={(e) => e.key === "Enter" && navigate(row.to)}
                    sx={{
                      display: "grid",
                      gridTemplateColumns: COLUMNS,
                      gap: { xs: 1.5, md: 2 },
                      alignItems: "center",
                      px: { xs: 2.5, md: 3 },
                      py: 1.5,
                      minHeight: 64,
                      borderBottom: `1px solid ${COLORS.border}`,
                      ...rowHoverSx,
                    }}
                  >
                    <Stack role="cell" direction="row" alignItems="center" gap={1.5} minWidth={0}>
                      <SourceMonogram source={row.source} size={36} icon={row.investment ? "chart" : undefined} />
                      <Box minWidth={0}>
                        <Typography fontSize={14.5} fontWeight={600} color={COLORS.ink} noWrap>
                          {row.source.name}
                        </Typography>
                        <Typography fontFamily={FONT_MONO} fontSize={11.5} color={COLORS.muted} noWrap title={row.file}>
                          {row.file}
                        </Typography>
                        <Typography fontSize={12} color={COLORS.muted} noWrap sx={{ display: { md: "none" } }}>
                          {row.account} · {whenLabel(row.when)}
                          {row.imported !== null && ` · ${plural(row.imported, row.investment ? "change" : "transaction")}`}
                        </Typography>
                        <Box sx={{ display: { md: "none" }, mt: 0.5 }}>
                          <Badge tone={row.tone} caps={false}>
                            {row.status}
                          </Badge>
                        </Box>
                      </Box>
                    </Stack>
                    <Typography role="cell" fontSize={13.5} color={COLORS.ink} noWrap sx={wide}>
                      {row.account}
                    </Typography>
                    <Typography role="cell" fontSize={13} color={COLORS.muted} noWrap sx={wide}>
                      {row.period}
                    </Typography>
                    <Typography role="cell" fontFamily={FONT_MONO} fontSize={13.5} color={row.imported === null ? COLORS.faint : COLORS.ink} textAlign="right" sx={{ ...wide, fontVariantNumeric: "tabular-nums", textDecoration: row.batch?.status === "undone" ? "line-through" : "none" }}>
                      {row.imported === null ? (row.batch?.status === "undone" ? row.batch.imported_count : "—") : row.imported.toLocaleString("en-IN")}
                    </Typography>
                    <Typography role="cell" fontSize={13} color={COLORS.muted} noWrap sx={wide}>
                      {whenLabel(row.when)}
                    </Typography>
                    <Box role="cell" sx={wide}>
                      <Badge tone={row.tone} caps={false}>
                        {row.status}
                      </Badge>
                    </Box>
                    <Box role="cell" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                      <RowMenu label={`Actions for ${row.file}`} items={menuFor(row)} />
                    </Box>
                  </Box>
                </Collapse>
              ))}
            </TransitionGroup>
          </Box>
        )}
      </Panel>

      <ConfirmDialog
        open={undoer.open}
        title={isUndo ? "Undo this import?" : "Discard this import?"}
        confirmLabel={isUndo ? "Undo import" : "Discard"}
        message={
          target &&
          (isUndo
            ? `${plural(target.batch!.imported_count, "transaction")} from ${target.file} will be deleted. Your rules stay as they are.`
            : `Nothing from ${target.file} has been saved yet. The rows read from it will be thrown away.`)
        }
        onConfirm={async () => {
          if (target!.holdings) await discardHoldingImport(target!.holdings.id);
          else await undoImport(target!.batch!.id);
          toast(isUndo ? `Import undone. ${plural(target!.batch!.imported_count, "transaction")} removed.` : "Import discarded");
          reload();
        }}
        onClose={undoer.close}
      />
    </Reveal>
  );
}
