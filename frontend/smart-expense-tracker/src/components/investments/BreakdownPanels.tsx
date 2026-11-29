import { Box, Stack, Typography } from "@mui/material";
import Panel from "../Panel";
import { SegmentBar } from "../insights/bars";
import { CAP_BUCKETS, capBucket, classColor, classLabel, type HoldingRow } from "./figures";
import { ASSET_CLASSES } from "../../lib/categories";
import { formatINR } from "../../lib/format";
import { COLORS, FONT_MONO } from "../../theme";

interface BarRow {
  key: string;
  label: string;
  value: number;
  pct: number; // share of the panel's total
  segments: { key: string; value: number; color: string; label: string }[];
}

function BarList({ rows, empty }: { rows: BarRow[]; empty: string }) {
  if (rows.length === 0) {
    return (
      <Typography fontSize={13.5} color={COLORS.muted} py={1}>
        {empty}
      </Typography>
    );
  }
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <Stack spacing={2.25}>
      {rows.map((r) => (
        <Box key={r.key}>
          <Stack direction="row" justifyContent="space-between" alignItems="baseline" mb={0.75} gap={1}>
            <Typography variant="body2" color={COLORS.ink} fontWeight={500} noWrap>
              {r.label}
            </Typography>
            <Stack direction="row" alignItems="baseline" gap={1.25} flexShrink={0} sx={{ fontVariantNumeric: "tabular-nums" }}>
              <Typography fontSize={12.5} fontFamily={FONT_MONO} color={COLORS.muted}>
                {Math.round(r.pct)}%
              </Typography>
              <Typography variant="body2" fontFamily={FONT_MONO} color={COLORS.ink} fontWeight={600}>
                {formatINR(Math.round(r.value))}
              </Typography>
            </Stack>
          </Stack>
          <SegmentBar
            height={5}
            segments={r.segments.map((s) => ({ key: s.key, share: (s.value / max) * 100, color: s.color, label: s.label }))}
            label={`${r.label}: ${formatINR(Math.round(r.value))}`}
          />
        </Box>
      ))}
    </Stack>
  );
}

export function MarketCapPanel({ rows }: { rows: HoldingRow[] }) {
  const equity = rows.filter((r) => r.asset_class === "equity");
  const total = equity.reduce((n, r) => n + r.value, 0);
  const color = classColor("equity");
  const bars = CAP_BUCKETS.map((bucket) => {
    const value = equity.filter((r) => capBucket(r) === bucket).reduce((n, r) => n + r.value, 0);
    return { key: bucket, label: bucket, value, pct: total ? (value / total) * 100 : 0, segments: [{ key: bucket, value, color, label: bucket }] };
  }).filter((b) => b.value > 0);
  return (
    <Panel title="Equity by market cap" subtitle="Flexi and multi-cap funds hold a mix">
      <BarList rows={bars} empty="No equity holdings yet." />
    </Panel>
  );
}

export function FundCategoryPanel({ rows }: { rows: HoldingRow[] }) {
  const funds = rows.filter((r) => r.asset_type === "mutual_fund");
  const total = funds.reduce((n, r) => n + r.value, 0);
  const groups = new Map<string, HoldingRow[]>();
  funds.forEach((f) => {
    const key = f.sub_category ?? "Category not set";
    groups.set(key, [...(groups.get(key) ?? []), f]);
  });
  const bars = [...groups]
    .map(([label, items]) => {
      const value = items.reduce((n, r) => n + r.value, 0);
      const cls = items[0].asset_class;
      return { key: label, label, value, pct: total ? (value / total) * 100 : 0, segments: [{ key: label, value, color: classColor(cls), label: `${label} (${classLabel(cls).toLowerCase()})` }] };
    })
    .sort((a, b) => b.value - a.value);
  return (
    <Panel title="Mutual funds by category" subtitle="SEBI scheme categories">
      <BarList rows={bars} empty="No mutual funds yet." />
    </Panel>
  );
}

export function PlatformPanel({ rows }: { rows: HoldingRow[] }) {
  const total = rows.reduce((n, r) => n + r.value, 0);
  const groups = new Map<string, HoldingRow[]>();
  rows.forEach((r) => {
    const key = r.platform ?? "Platform not set";
    groups.set(key, [...(groups.get(key) ?? []), r]);
  });
  const bars = [...groups]
    .map(([label, items]) => {
      const value = items.reduce((n, r) => n + r.value, 0);
      // Split each platform's bar by asset class, in the fixed class order.
      const segments = ASSET_CLASSES.map((a) => ({
        key: a.type,
        value: items.filter((r) => r.asset_class === a.type).reduce((n, r) => n + r.value, 0),
        color: a.color,
        label: `${a.label} on ${label}`,
      })).filter((s) => s.value > 0);
      return { key: label, label, value, pct: total ? (value / total) * 100 : 0, segments };
    })
    .sort((a, b) => b.value - a.value);
  return (
    <Panel title="By platform" subtitle="Bars split by asset class">
      <BarList rows={bars} empty="No holdings yet." />
    </Panel>
  );
}
