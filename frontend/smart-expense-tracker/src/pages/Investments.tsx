import { useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Box, Button, Skeleton, Stack, Tooltip, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import FileUploadOutlinedIcon from "@mui/icons-material/FileUploadOutlined";
import ShowChartOutlinedIcon from "@mui/icons-material/ShowChartOutlined";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import PageHeader from "../components/PageHeader";
import Panel from "../components/Panel";
import Stat, { Delta } from "../components/Stat";
import EmptyState from "../components/EmptyState";
import ConfirmDialog from "../components/ConfirmDialog";
import { ErrorNotice } from "../components/LoadState";
import { SkeletonBars, SkeletonRows, SkeletonStat } from "../components/Skeletons";
import { refetchSx } from "../components/styles";
import { AnimatedNumber, Reveal } from "../components/motion";
import PageTabs from "../components/insights/PageTabs";
import { InsightList } from "../components/insights/InsightCard";
import { useInsightDismiss } from "../components/insights/useInsightDismiss";
import AllocationPanel from "../components/investments/AllocationPanel";
import TargetDialog from "../components/investments/TargetDialog";
import HoldingDialog from "../components/investments/HoldingDialog";
import HoldingsTable from "../components/investments/HoldingsTable";
import { FundCategoryPanel, MarketCapPanel, PlatformPanel } from "../components/investments/BreakdownPanels";
import { sumFigures, weightedXirr, withFigures } from "../components/investments/figures";
import { deleteHolding, getAllocationTarget, getInsights, listHoldings } from "../api";
import type { Holding } from "../api/types";
import { useApi } from "../hooks/useApi";
import { useDialog } from "../hooks/useDialog";
import { useToast } from "../context/toast";
import { formatINR, formatPct } from "../lib/format";
import { COLORS } from "../theme";

type TabKey = "overview" | "holdings";

const TABS: { key: TabKey; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "holdings", label: "Holdings" },
];

const statGrid = {
  display: "grid",
  gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(4, auto)" },
  justifyContent: "start",
  columnGap: { xs: 3, sm: 5 },
  rowGap: 3,
  borderLeft: { md: `1px solid ${COLORS.border}` },
  pl: { md: 5 },
};

function SummarySkeleton() {
  return (
    <Stack direction={{ xs: "column", md: "row" }} gap={{ xs: 3, md: 6 }} alignItems={{ md: "flex-end" }}>
      <SkeletonStat hero />
      <Box sx={statGrid}>
        {[0, 1, 2, 3].map((i) => (
          <SkeletonStat key={i} />
        ))}
      </Box>
    </Stack>
  );
}

export default function Investments() {
  const navigate = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const tab: TabKey = params.get("tab") === "holdings" ? "holdings" : "overview";
  const today = new Date();

  const holdings = useApi(listHoldings, []);
  const target = useApi(getAllocationTarget, []);
  // Portfolio checks come from the same insights report as the Insights page.
  const insights = useApi(() => getInsights(today.getMonth() + 1, today.getFullYear()), []);
  const { hidden, dismiss } = useInsightDismiss(insights.reload);

  const editor = useDialog<Holding>();
  const remover = useDialog<Holding>();
  const targetEditor = useDialog<null>();

  const rows = useMemo(() => (holdings.data ?? []).map(withFigures).sort((a, b) => b.value - a.value), [holdings.data]);
  const platforms = useMemo(() => [...new Set(rows.map((r) => r.platform ?? ""))].filter(Boolean), [rows]);
  const totals = sumFigures(rows);
  const xirr = weightedXirr(rows);
  const checks = (insights.data?.insights ?? []).filter((i) => i.area === "investing");

  const afterChange = () => {
    holdings.reload();
    insights.reload();
  };

  const firstLoad = !holdings.data && holdings.loading;
  const empty = holdings.data && rows.length === 0;

  return (
    <>
      <PageHeader
        title="Investments"
        subtitle="Your portfolio by what it behaves like, and how it's doing."
        actions={
          <>
            <Button variant="outlined" startIcon={<FileUploadOutlinedIcon />} onClick={() => navigate("/import?kind=investment")}>
              Import statement
            </Button>
            <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => editor.show(null)}>
              Add holding
            </Button>
          </>
        }
      />

      {holdings.error && (
        <Box mb={3}>
          <ErrorNotice message={holdings.error} onRetry={holdings.reload} />
        </Box>
      )}

      {empty && (
        <Reveal>
          <Panel>
            <EmptyState
              icon={<ShowChartOutlinedIcon />}
              title="No holdings yet"
              body="Import a CAS statement to bring in every mutual fund at once, or add stocks, gold and deposits by hand."
              action={
                <Stack direction="row" gap={1.5} justifyContent="center" flexWrap="wrap">
                  <Button variant="contained" startIcon={<FileUploadOutlinedIcon />} onClick={() => navigate("/import?kind=investment")}>
                    Import statement
                  </Button>
                  <Button variant="outlined" startIcon={<AddRoundedIcon />} onClick={() => editor.show(null)}>
                    Add by hand
                  </Button>
                </Stack>
              }
            />
          </Panel>
        </Reveal>
      )}

      {(firstLoad || rows.length > 0) && (
        <>
          {/* ---------- Portfolio summary ---------- */}
          <Reveal index={0}>
            <Panel sx={{ mb: 3 }}>
              {firstLoad ? (
                <SummarySkeleton />
              ) : (
                <Stack direction={{ xs: "column", md: "row" }} gap={{ xs: 3, md: 6 }} alignItems={{ md: "flex-end" }} sx={refetchSx(holdings.loading)}>
                  <Stat size="hero" label="Current value" value={<AnimatedNumber value={totals.value} format={(n) => formatINR(Math.round(n))} />} />
                  <Box sx={statGrid}>
                    <Stat label="Invested" value={<AnimatedNumber value={totals.invested} format={(n) => formatINR(Math.round(n))} />} />
                    <Stat
                      label="Returns"
                      value={<AnimatedNumber value={totals.gain} format={(n) => formatINR(Math.round(n), { sign: true })} />}
                      valueColor={totals.gain >= 0 ? COLORS.accent : COLORS.negative}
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
                      value={xirr.xirr === null ? "—" : <AnimatedNumber value={xirr.xirr} format={(n) => formatPct(n, { sign: true })} />}
                      valueColor={xirr.xirr === null ? COLORS.faint : xirr.xirr >= 0 ? COLORS.accent : COLORS.negative}
                      caption={xirr.count > 0 ? `Across ${xirr.count} of ${rows.length} holdings` : "Import a CAS to see it"}
                    />
                    <Stat label="Holdings" value={rows.length} />
                  </Box>
                </Stack>
              )}
            </Panel>
          </Reveal>

          <PageTabs value={tab} tabs={TABS} onChange={(t) => setParams(t === "overview" ? {} : { tab: t }, { replace: true })} />

          {tab === "overview" && (
            <Box sx={refetchSx(holdings.loading && !firstLoad)}>
              {/* Allocation and platform on the left with the checks beside them; on
                  phones the checks follow the allocation. Market cap and fund
                  categories pair up underneath. */}
              <Box
                sx={{
                  display: "grid",
                  gap: 3,
                  alignItems: "start",
                  mb: 3,
                  gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 2fr) minmax(0, 1fr)" },
                  gridTemplateRows: { lg: "auto 1fr" },
                  gridTemplateAreas: { xs: '"alloc" "checks" "platform"', lg: '"alloc checks" "platform checks"' },
                }}
              >
                <Reveal sx={{ gridArea: "alloc" }} index={1}>
                  {firstLoad ? (
                    <Panel title="Asset allocation">
                      <Skeleton variant="rounded" height={14} sx={{ mb: 3 }} />
                      <SkeletonRows rows={4} />
                    </Panel>
                  ) : (
                    <AllocationPanel rows={rows} target={target.data} onEditTarget={() => targetEditor.show(null)} />
                  )}
                </Reveal>
                <Reveal sx={{ gridArea: "platform" }} index={3}>
                  {firstLoad ? (
                    <Panel title="By platform">
                      <SkeletonBars rows={4} />
                    </Panel>
                  ) : (
                    <PlatformPanel rows={rows} />
                  )}
                </Reveal>
                <Reveal sx={{ gridArea: "checks" }} index={2}>
                  <Panel title="Checks" subtitle="Costs and risks worth knowing about.">
                    {insights.error && !insights.data && <ErrorNotice message={insights.error} onRetry={insights.reload} />}
                    {!insights.data && insights.loading && (
                      <Stack spacing={1.5}>
                        {[0, 1, 2].map((i) => (
                          <Skeleton key={i} variant="rounded" height={84} />
                        ))}
                      </Stack>
                    )}
                    {insights.data && (
                      <Box sx={refetchSx(insights.loading)}>
                        <InsightList
                          insights={checks}
                          hidden={hidden}
                          onDismiss={dismiss}
                          empty={
                            <Typography fontSize={13.5} color={COLORS.muted} py={1}>
                              Nothing to flag. Your funds are on direct plans, no single stock is over 10% of your equity, and your mix is
                              within 5 points of target.
                            </Typography>
                          }
                        />
                      </Box>
                    )}
                  </Panel>
                </Reveal>
              </Box>

              <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, alignItems: "start" }}>
                {firstLoad ? (
                  ["Equity by market cap", "Mutual funds by category"].map((title, i) => (
                    <Reveal key={title} index={4 + i}>
                      <Panel title={title}>
                        <SkeletonBars rows={4} />
                      </Panel>
                    </Reveal>
                  ))
                ) : (
                  <>
                    <Reveal index={4}>
                      <MarketCapPanel rows={rows} />
                    </Reveal>
                    <Reveal index={5}>
                      <FundCategoryPanel rows={rows} />
                    </Reveal>
                  </>
                )}
              </Box>
            </Box>
          )}

          {tab === "holdings" && (
            <Reveal index={1}>
              <Panel title="Holdings" subtitle="Grouped by asset class. Tap a holding to edit it.">
                {firstLoad ? (
                  <SkeletonRows rows={8} />
                ) : (
                  <Box sx={refetchSx(holdings.loading)}>
                    <HoldingsTable rows={rows} onEdit={(h) => editor.show(h)} onDelete={(h) => remover.show(h)} />
                  </Box>
                )}
              </Panel>
            </Reveal>
          )}
        </>
      )}

      <HoldingDialog
        key={editor.key}
        open={editor.open}
        holding={editor.value}
        platforms={platforms}
        onClose={editor.close}
        onSaved={(action) => {
          afterChange();
          toast(action === "created" ? "Holding added" : "Holding updated");
        }}
      />
      <TargetDialog
        key={`target-${targetEditor.key}`}
        open={targetEditor.open}
        target={target.data}
        onClose={targetEditor.close}
        onSaved={() => {
          target.reload();
          insights.reload();
          toast("Target saved");
        }}
      />
      <ConfirmDialog
        open={remover.open}
        title="Delete holding?"
        message={remover.value && `${remover.value.name} will be removed from your portfolio. This can't be undone.`}
        onConfirm={async () => {
          const name = remover.value!.name;
          await deleteHolding(remover.value!.id);
          afterChange();
          toast(`${name} deleted`);
        }}
        onClose={remover.close}
      />
    </>
  );
}
