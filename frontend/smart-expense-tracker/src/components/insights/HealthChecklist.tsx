import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Box, Collapse, Skeleton, Stack, Typography } from "@mui/material";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import { SegmentBar, TargetMeter } from "./bars";
import { SPLIT_COLORS, STATUS, checkValue, targetText } from "./checks";
import type { HealthCheck, HealthCheckKey } from "../../api/types";
import { DURATION, transition } from "../../lib/motion";
import { toDateKey } from "../../lib/format";
import { COLORS, FONT_MONO } from "../../theme";

const goalColor = (pctOfPace: number) => (pctOfPace >= 100 ? COLORS.accent : pctOfPace >= 80 ? COLORS.warning : COLORS.negative);

// The small graphic in each row. "Higher is better" checks use a meter scaled to
// twice the target, so the target tick sits in the middle.
function Visual({ check }: { check: HealthCheck }): ReactNode {
  if (check.status === "unknown" || check.value === null) return null;
  const color = STATUS[check.status].color;
  switch (check.key) {
    case "savings_rate":
      return <TargetMeter value={check.value / 40} color={color} ticks={[{ at: 0.5, label: "Target: 20%" }]} label="Savings rate" />;
    case "emergency_fund": {
      // The target comes from the financial profile (6 by default), so the scale is twice it.
      const target = check.target ?? 6;
      return <TargetMeter value={check.value / (target * 2)} color={color} ticks={[{ at: 0.5, label: `Target: ${target} months` }]} label="Months covered" />;
    }
    case "investing_rate":
      return <TargetMeter value={check.value / 30} color={color} ticks={[{ at: 0.5, label: "Target: 15%" }]} label="Investing rate" />;
    case "needs_wants_savings": {
      const parts = check.breakdown ?? [];
      return (
        <SegmentBar
          height={8}
          segments={parts.map((p, i) => ({ key: p.label, share: p.value, color: SPLIT_COLORS[i], label: `${p.label}: ${p.value}%` }))}
          ticks={[
            { at: 0.5, label: "Target: needs up to 50%" },
            { at: 0.8, label: "Target: wants up to 30%" },
          ]}
          label={parts.map((p) => `${p.label} ${p.value}%`).join(", ")}
        />
      );
    }
    case "goal_pace":
      return (
        <Stack direction="row" gap="3px" aria-hidden>
          {(check.breakdown ?? []).map((g) => (
            <Box key={g.label} title={g.label} sx={{ flex: 1, height: 6, borderRadius: 6, background: goalColor(g.value) }} />
          ))}
        </Stack>
      );
    default:
      return null;
  }
}

function dataLink(c: HealthCheck, month: number, year: number): { label: string; to: string } {
  if (c.status === "unknown") return { label: "Import a statement", to: "/import" };
  const range = `date_from=${toDateKey(new Date(year, month - 1, 1))}&date_to=${toDateKey(new Date(year, month, 0))}`;
  switch (c.key) {
    case "savings_rate":
      return { label: "See the month's transactions", to: `/transactions?${range}` };
    case "emergency_fund":
      return { label: "See accounts", to: "/accounts" };
    case "needs_wants_savings":
      return { label: "See spending by category", to: `/budgets?month=${year}-${String(month).padStart(2, "0")}` };
    case "credit_cards":
      return { label: "See accounts", to: "/accounts" };
    case "investing_rate":
      return { label: "See investments", to: "/investments" };
    case "goal_pace":
      return { label: "See goals", to: "/goals" };
  }
}

function Label({ children }: { children: ReactNode }) {
  return (
    <Typography fontSize={12} fontWeight={600} color={COLORS.muted} mb={0.5}>
      {children}
    </Typography>
  );
}

function Breakdown({ check }: { check: HealthCheck }) {
  if (!check.breakdown || check.status === "unknown") return null;
  if (check.key === "needs_wants_savings") {
    return (
      <Stack direction="row" gap={2.5} flexWrap="wrap" mt={2}>
        {check.breakdown.map((b, i) => (
          <Stack key={b.label} direction="row" alignItems="center" gap={0.75}>
            <Box sx={{ width: 8, height: 8, borderRadius: "2px", background: SPLIT_COLORS[i] }} />
            <Typography fontSize={13} color={COLORS.ink}>
              {b.label}{" "}
              <Box component="span" fontFamily={FONT_MONO} fontWeight={600}>
                {b.value}%
              </Box>
              <Box component="span" color={COLORS.muted}>
                {" "}
                · target {b.target}%
              </Box>
            </Typography>
          </Stack>
        ))}
      </Stack>
    );
  }
  if (check.key === "goal_pace") {
    return (
      <Stack spacing={0.75} mt={2}>
        {check.breakdown.map((g) => (
          <Stack key={g.label} direction="row" alignItems="center" gap={1}>
            <Box sx={{ width: 7, height: 7, borderRadius: "50%", background: goalColor(g.value), flexShrink: 0 }} />
            <Typography fontSize={13} color={COLORS.ink} flex={1} minWidth={0} noWrap>
              {g.label}
            </Typography>
            <Typography fontSize={13} color={COLORS.muted}>
              {g.value >= 100 ? "On pace" : g.value >= 80 ? "Close" : "Behind"}
              <Box component="span" fontFamily={FONT_MONO} ml={1}>
                {g.value}%
              </Box>
            </Typography>
          </Stack>
        ))}
        <Typography fontSize={12} color={COLORS.muted}>
          % of where an even pace would put each goal today.
        </Typography>
      </Stack>
    );
  }
  return null;
}

function CheckRow({ check, open, onToggle, month, year }: { check: HealthCheck; open: boolean; onToggle: () => void; month: number; year: number }) {
  const navigate = useNavigate();
  const status = STATUS[check.status];
  const visual = <Visual check={check} />;
  const hasVisual = check.status !== "unknown" && check.key !== "credit_cards";
  const link = dataLink(check, month, year);
  const panelId = `check-${check.key}`;

  return (
    <Box role="listitem" sx={{ borderBottom: `1px solid ${COLORS.border}`, "&:last-of-type": { borderBottom: "none" } }}>
      <Box
        component="button"
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
        sx={{
          width: "calc(100% + 24px)",
          mx: -1.5,
          px: 1.5,
          py: 1.75,
          border: "none",
          borderRadius: "4px",
          background: "none",
          fontFamily: "inherit",
          textAlign: "left",
          cursor: "pointer",
          display: "grid",
          alignItems: "center",
          columnGap: 2,
          rowGap: 0.75,
          gridTemplateColumns: {
            xs: "minmax(0, 1fr) auto 20px",
            md: "minmax(180px, 1.2fr) minmax(140px, 1fr) minmax(110px, 0.8fr) minmax(130px, 1.1fr) 128px 20px",
          },
          gridTemplateAreas: {
            xs: hasVisual ? `"label value chev" "meta meta meta" "visual visual visual"` : `"label value chev" "meta meta meta"`,
            md: `"label value target visual status chev"`,
          },
          transition: transition("background-color", DURATION.instant),
          "&:hover": { background: COLORS.bg },
          "&:focus-visible": { outline: `2px solid ${COLORS.accent}`, outlineOffset: -2 },
        }}
      >
        <Stack direction="row" alignItems="center" gap={1.5} sx={{ gridArea: "label", minWidth: 0 }}>
          <Box sx={{ width: 8, height: 8, borderRadius: "50%", background: status.color, flexShrink: 0 }} />
          <Typography fontSize={14.5} fontWeight={600} color={COLORS.ink} noWrap>
            {check.label}
          </Typography>
        </Stack>
        <Typography
          fontSize={14.5}
          fontWeight={600}
          color={check.status === "unknown" ? COLORS.faint : COLORS.ink}
          sx={{ gridArea: "value", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", textAlign: { xs: "right", md: "left" } }}
        >
          {checkValue(check)}
        </Typography>
        <Typography fontSize={13} color={COLORS.muted} noWrap sx={{ gridArea: "target", display: { xs: "none", md: "block" } }}>
          {targetText(check)}
        </Typography>
        {hasVisual && <Box sx={{ gridArea: "visual", minWidth: 0, pl: { xs: 2.5, md: 0 } }}>{visual}</Box>}
        <Typography
          fontSize={13}
          fontWeight={600}
          color={check.status === "unknown" ? COLORS.muted : status.color}
          sx={{ gridArea: "status", display: { xs: "none", md: "block" }, textAlign: "right", whiteSpace: "nowrap" }}
        >
          {status.label}
        </Typography>
        <Typography fontSize={12.5} sx={{ gridArea: "meta", display: { xs: "block", md: "none" }, pl: 2.5 }}>
          <Box component="span" fontWeight={600} color={check.status === "unknown" ? COLORS.muted : status.color}>
            {status.label}
          </Box>
          <Box component="span" color={COLORS.muted}>
            {" · "}
            {targetText(check)}
          </Box>
        </Typography>
        <ExpandMoreRoundedIcon
          sx={{
            gridArea: "chev",
            fontSize: 20,
            color: COLORS.muted,
            transform: open ? "rotate(180deg)" : "none",
            transition: transition("transform", DURATION.base),
          }}
        />
      </Box>

      <Collapse in={open} id={panelId}>
        <Box sx={{ pl: 2.5, pr: { md: 5 }, pb: 2.5, pt: 0.25 }}>
          <Typography fontSize={14} color={COLORS.ink} lineHeight={1.55} maxWidth={760}>
            {check.summary}
          </Typography>
          <Breakdown check={check} />
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, gap: { xs: 2, md: 4 }, mt: 2 }}>
            <Box>
              <Label>Why it matters</Label>
              <Typography fontSize={13.5} color={COLORS.muted} lineHeight={1.55}>
                {check.why}
              </Typography>
            </Box>
            <Box>
              <Label>How we work it out</Label>
              <Typography fontSize={13.5} color={COLORS.muted} lineHeight={1.55}>
                {check.how}
              </Typography>
            </Box>
          </Box>
          <Typography
            component="button"
            type="button"
            onClick={() => navigate(link.to)}
            fontSize={13}
            fontWeight={600}
            color={COLORS.accent}
            mt={2}
            sx={{ display: "block", background: "none", border: "none", p: 0, cursor: "pointer", fontFamily: "inherit", "&:hover": { opacity: 0.75 } }}
          >
            {link.label} →
          </Typography>
        </Box>
      </Collapse>
    </Box>
  );
}

export default function HealthChecklist({ checks, month, year }: { checks: HealthCheck[]; month: number; year: number }) {
  const [open, setOpen] = useState<HealthCheckKey | null>(null);
  return (
    <Box role="list" aria-label="Health check">
      {checks.map((c) => (
        <CheckRow key={c.key} check={c} month={month} year={year} open={open === c.key} onToggle={() => setOpen(open === c.key ? null : c.key)} />
      ))}
    </Box>
  );
}

export function ChecklistSkeleton() {
  return (
    <Box aria-busy="true">
      {Array.from({ length: 6 }, (_, i) => (
        <Stack
          key={i}
          direction="row"
          alignItems="center"
          gap={2}
          sx={{ py: 2, borderBottom: i < 5 ? `1px solid ${COLORS.border}` : "none" }}
        >
          <Skeleton variant="circular" width={8} height={8} />
          <Skeleton variant="rounded" width={`${18 + ((i * 7) % 10)}%`} height={14} />
          <Box flex={1} />
          <Skeleton variant="rounded" width={70} height={14} />
          <Skeleton variant="rounded" width="22%" height={6} sx={{ display: { xs: "none", md: "block" } }} />
        </Stack>
      ))}
    </Box>
  );
}
