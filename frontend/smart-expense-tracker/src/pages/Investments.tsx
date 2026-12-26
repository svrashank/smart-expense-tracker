import { useNavigate, useSearchParams } from "react-router-dom";
import { Box, Button, Skeleton, Stack, Tooltip, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import FileUploadOutlinedIcon from "@mui/icons-material/FileUploadOutlined";
import ShowChartOutlinedIcon from "@mui/icons-material/ShowChartOutlined";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import PageHeader from "../components/PageHeader";
import Panel from "../components/Panel";
import Load from "../components/Load";
import Stat, { Delta } from "../components/Stat";
import EmptyState from "../components/EmptyState";
import ConfirmDialog from "../components/ConfirmDialog";
import { SkeletonBars, SkeletonRows, SkeletonStat } from "../components/Skeletons";
import { Sheet } from "../components/motion";
import PageTabs from "../components/PageTabs";
import InsightList from "../components/insights/InsightList";
import AllocationPanel from "../components/investments/AllocationPanel";
import TargetDialog from "../components/investments/TargetDialog";
import HoldingDialog from "../components/investments/HoldingDialog";
import HoldingsTable from "../components/investments/HoldingsTable";
import { FundCategoryPanel, MarketCapPanel, PlatformPanel } from "../components/investments/BreakdownPanels";
import { sumFigures, weightedXirr, withFigures, type HoldingRow } from "../components/investments/figures";
import { deleteHolding, dismissInsight, getAllocationTarget, getInsights, listHoldings, restoreInsight } from "../api";
import type { AllocationTarget, Holding } from "../api/types";
import { combine, useApi } from "../hooks/useApi";
import { useDialog } from "../hooks/useDialog";
import { useDismiss } from "../hooks/useDismiss";
import { useLanded } from "../hooks/useLanded";
import { useToast } from "../context/toast";
import { formatPct, formatRupees, formatRupeesSigned } from "../lib/format";
import { COLORS } from "../theme";

type TabKey = "overview" | "holdings";

const TABS: { key: TabKey; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "holdings", label: "Holdings" },
];

const mastheadSx = { display: "flex", flexDirection: { xs: "column", md: "row" }, gap: { xs: 3, md: 6 }, alignItems: { md: "flex-end" } } as const;

// Four stats, so on phones they pair up in two columns.
const statGridSx = {
  display: "grid",
  gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(4, auto)" },
  justifyContent: "start",
  columnGap: { xs: 3, sm: 5 },
  rowGap: 3,
  borderLeft: { md: `1px solid ${COLORS.border}` },
  pl: { md: 5 },
} as const;

// Allocation and platform on the left with the checks beside them; on phones the
// checks follow the allocation. Market cap and fund categories pair up underneath.
const areasSx = {
  display: "grid",
  gap: 3,
  alignItems: "start",
  mb: 3,
  gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 2fr) minmax(0, 1fr)" },
  gridTemplateRows: { lg: "auto 1fr" },
  gridTemplateAreas: { xs: '"alloc" "checks" "platform"', lg: '"alloc checks" "platform checks"' },
} as const;

const gainColor = (n: number) => (n >= 0 ? COLORS.positive : COLORS.negative);

function PageSkeleton() {
  return (
    <>
      <Panel sx={{ mb: 3 }}>
        <Box sx={mastheadSx}>
          <SkeletonStat hero />
          <Box sx={statGridSx}>
            {[1, 2, 3, 4].map((i) => (
              <SkeletonStat key={i} />
            ))}
          </Box>
        </Box>
      </Panel>
      <Box sx={areasSx}>
        <Panel title="Asset allocation" sx={{ gridArea: "alloc" }}>
          <Skeleton variant="rounded" height={14} sx={{ mb: 3 }} />
          <SkeletonRows rows={4} />
        </Panel>
        <Panel title="By platform" sx={{ gridArea: "platform" }}>
          <SkeletonBars rows={4} />
        </Panel>
        <Panel title="Checks" sx={{ gridArea: "checks" }}>
          <SkeletonRows rows={3} />
        </Panel>
      </Box>
    </>
  );
}

function PortfolioSummary({ rows }: { rows: HoldingRow[] }) {
  const totals = sumFigures(rows);
  const { xirr, count } = weightedXirr(rows);
  return (
    <Panel sx={{ mb: 3 }}>
      <Box sx={mastheadSx}>
        <Stat size="hero" label="Current value" value={totals.value} format={formatRupees} />
        <Box sx={statGridSx}>
          <Stat label="Invested" value={totals.invested} format={formatRupees} />
          <Stat
            label="Returns"
            value={totals.gain}
            format={formatRupeesSigned}
            valueColor={gainColor(totals.gain)}
            delta={<Delta value={Math.round(totals.gainPct * 10) / 10} />}
          />
          <Stat
            label={
              <Tooltip title="Your yearly return, allowing for when each rupee went in. Only holdings imported with their purchase history have one, so this averages those, weighted by value.">
                <Stack component="span" direction="row" alignItems="center" gap={0.5} tabIndex={0} sx={{ cursor: "help", width: "fit-content" }}>
                  XIRR
                  <InfoOutlinedIcon sx={{ fontSize: 14, color: COLORS.faint }} />
                </Stack>
              </Tooltip>
            }
            value={xirr ?? "—"}
            format={(n) => formatPct(n, { sign: true })}
            valueColor={xirr === null ? COLORS.muted : gainColor(xirr)}
            caption={count > 0 ? `Across ${count} of ${rows.length} holdings` : "Import a CAS to see it"}
          />
          <Stat label="Holdings" value={rows.length} />
        </Box>
      </Box>
    </Panel>
  );
}

function OverviewTab({ rows, target, onEditTarget }: { rows: HoldingRow[]; target: AllocationTarget; onEditTarget: () => void }) {
  const today = new Date();
  // Portfolio checks come from the same insights report as the Insights page.
  const insights = useApi(getInsights, [today.getMonth() + 1, today.getFullYear()]);
  const { hidden, dismiss } = useDismiss(dismissInsight, restoreInsight);
  return (
    <>
      <Box sx={areasSx}>
        <Box sx={{ gridArea: "alloc", minWidth: 0 }}>
          <AllocationPanel rows={rows} target={target} onEditTarget={onEditTarget} />
        </Box>
        <Box sx={{ gridArea: "platform", minWidth: 0 }}>
          <PlatformPanel rows={rows} />
        </Box>
        <Panel title="Checks" subtitle="Costs and risks worth knowing about." sx={{ gridArea: "checks" }}>
          <Load of={insights} skeleton={<SkeletonRows rows={3} />}>
            {(report) => (
              <InsightList
                insights={report.insights.filter((i) => i.area === "investing")}
                hidden={hidden}
                onDismiss={dismiss}
                empty={
                  <Typography fontSize={14} color={COLORS.muted} py={1}>
                    Nothing to flag. Your funds are on direct plans, no single stock is over 10% of your equity, and your mix is within 5
                    points of target.
                  </Typography>
                }
              />
            )}
          </Load>
        </Panel>
      </Box>
      <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, alignItems: "start" }}>
        <MarketCapPanel rows={rows} />
        <FundCategoryPanel rows={rows} />
      </Box>
    </>
  );
}

export default function Investments() {
  const navigate = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const tab: TabKey = params.get("tab") === "holdings" ? "holdings" : "overview";

  const page = combine({ holdings: useApi(listHoldings, []), target: useApi(getAllocationTarget, []) });
  const editor = useDialog<Holding>();
  const remover = useDialog<Holding>();
  const targetEditor = useDialog<null>();
  const landed = useLanded();

  const importStatement = () => navigate("/import?kind=investment");
  const platforms = [...new Set((page.data?.holdings ?? []).map((h) => h.platform ?? ""))].filter(Boolean);

  return (
    <>
      <PageHeader
        title="Investments"
        subtitle="Your portfolio by what it behaves like, and how it's doing."
        actions={
          <>
            <Button variant="outlined" startIcon={<FileUploadOutlinedIcon />} onClick={importStatement}>
              Import statement
            </Button>
            <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => editor.show(null)}>
              Add holding
            </Button>
          </>
        }
      />

      <Load of={page} skeleton={<PageSkeleton />}>
        {({ holdings, target }) => {
          if (holdings.length === 0) {
            return (
              <Panel>
                <EmptyState
                  icon={<ShowChartOutlinedIcon />}
                  title="No holdings yet"
                  body="Import a CAS statement to bring in every mutual fund at once, or add stocks, gold and deposits by hand."
                  action={
                    <Stack direction="row" gap={1.5} justifyContent="center" flexWrap="wrap">
                      <Button variant="contained" startIcon={<FileUploadOutlinedIcon />} onClick={importStatement}>
                        Import statement
                      </Button>
                      <Button variant="outlined" startIcon={<AddRoundedIcon />} onClick={() => editor.show(null)}>
                        Add by hand
                      </Button>
                    </Stack>
                  }
                />
              </Panel>
            );
          }

          const rows = holdings.map(withFigures).sort((a, b) => b.value - a.value);
          return (
            <>
              <PortfolioSummary rows={rows} />
              <PageTabs value={tab} tabs={TABS} onChange={(t) => setParams(t === "overview" ? {} : { tab: t }, { replace: true })} />
              <Sheet at={TABS.findIndex((t) => t.key === tab)} name={`investments:${tab}`}>
                {tab === "overview" ? (
                  <OverviewTab rows={rows} target={target} onEditTarget={() => targetEditor.show()} />
                ) : (
                  <Panel title="Holdings" subtitle="Grouped by asset class. Select a holding to edit it.">
                    <HoldingsTable rows={rows} classFor={landed.classFor} onEdit={editor.show} onDelete={remover.show} />
                  </Panel>
                )}
              </Sheet>
            </>
          );
        }}
      </Load>

      <HoldingDialog
        key={editor.key}
        open={editor.open}
        holding={editor.value}
        platforms={platforms}
        onClose={editor.close}
        onSaved={(saved, action) => {
          landed.mark(saved.id);
          toast(action === "created" ? "Holding added" : "Holding updated");
        }}
      />
      <TargetDialog
        key={`target-${targetEditor.key}`}
        open={targetEditor.open}
        target={page.data?.target}
        onClose={targetEditor.close}
        onSaved={() => toast("Target saved")}
      />
      <ConfirmDialog
        open={remover.open}
        title="Delete holding?"
        message={remover.value && `${remover.value.name} will be removed from your portfolio. This can't be undone.`}
        onConfirm={async () => {
          await deleteHolding(remover.value!.id);
          toast(`${remover.value!.name} deleted`);
        }}
        onClose={remover.close}
      />
    </>
  );
}
