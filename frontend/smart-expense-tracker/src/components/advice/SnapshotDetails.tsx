import { useId, useState, type ReactNode } from "react";
import { Box, Button, Collapse, Skeleton, Typography } from "@mui/material";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import { ErrorNotice } from "../LoadState";
import type { FinancialSnapshot } from "../../api/types";
import { formatINR, formatPct } from "../../lib/format";
import { DURATION, transition } from "../../lib/motion";
import { COLORS, FONT_MONO } from "../../theme";

// The "How we got this" toggle (DESIGN.md §4.10 shared rules): the snapshot numbers
// the advice used, in plain words, then its assumptions. Closed by default.
//   <SnapshotDetails snapshot={snapshot.data ?? null} assumptions={result.assumptions} />
// To put the button and the list in different places (button in a header, list at
// the bottom of the panel), use <HowWeGotThisButton> and <SnapshotList> directly.

export interface SnapshotDetailsProps {
  snapshot: FinancialSnapshot | null; // null while loading
  assumptions: string[];
  error?: string | null; // the snapshot failed to load
  onRetry?: () => void;
}

const inr = (n: number) => formatINR(Math.round(n));

const INCOME_BASIS: Record<FinancialSnapshot["income_basis"], string> = {
  salary_detected: "Your salary credits, averaged over 3 months",
  average: "Everything that came in, averaged over 3 months",
  profile: "The take-home pay in your financial profile",
};

function months(n: number) {
  const rounded = Math.round(n * 10) / 10;
  return `${rounded} ${rounded === 1 ? "month" : "months"}`;
}

function rows(s: FinancialSnapshot): { label: string; value: string; note: string; color?: string }[] {
  return [
    { label: "Income per month", value: inr(s.income_monthly), note: INCOME_BASIS[s.income_basis] },
    { label: "Spending per month", value: inr(s.expenses_monthly), note: "Average of the last 3 months" },
    { label: "Essentials", value: inr(s.essential_monthly), note: "The part of spending you can't skip, like rent, groceries and bills" },
    {
      label: "Left each month (surplus)",
      value: formatINR(Math.round(s.surplus_monthly), { sign: s.surplus_monthly < 0 }),
      note: "Income minus spending",
      color: s.surplus_monthly < 0 ? COLORS.negative : undefined,
    },
    { label: "Savings rate", value: s.savings_rate === null ? "Not known yet" : formatPct(s.savings_rate), note: "Surplus as a share of income" },
    { label: "Money in the bank", value: inr(s.liquid_balance), note: "Bank accounts, cash, wallets and liquid funds" },
    { label: "Card dues", value: inr(s.card_dues), note: "Owed on credit cards right now" },
    {
      label: "Emergency fund",
      value: s.emergency_months === null ? "Not known yet" : months(s.emergency_months),
      note: "How long money in the bank would cover your essentials",
    },
    {
      label: "Months of data",
      value: String(s.months_of_data),
      note: s.months_of_data < 3 ? "Advice needs at least 3" : "Months of transactions this is built from",
    },
  ];
}

const grid = { display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, columnGap: 4, rowGap: 2 } as const;

function Item({ label, value, note, color = COLORS.ink }: { label: string; value: ReactNode; note: string; color?: string }) {
  return (
    <Box component="div" role="listitem" minWidth={0}>
      <Box display="flex" justifyContent="space-between" alignItems="baseline" gap={2}>
        <Typography fontSize={13.5} fontWeight={500} color={COLORS.ink}>
          {label}
        </Typography>
        <Typography fontFamily={FONT_MONO} fontSize={13.5} fontWeight={600} color={color} sx={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
          {value}
        </Typography>
      </Box>
      <Typography fontSize={12.5} color={COLORS.muted} mt={0.25} lineHeight={1.45}>
        {note}
      </Typography>
    </Box>
  );
}

// The text button with a chevron that turns when the list is open.
export function HowWeGotThisButton({ open, onClick, controls }: { open: boolean; onClick: () => void; controls: string }) {
  return (
    <Button
      onClick={onClick}
      aria-expanded={open}
      aria-controls={controls}
      endIcon={
        <ExpandMoreRoundedIcon
          sx={{ transform: open ? "rotate(180deg)" : "none", transition: transition("transform", DURATION.fast) }}
        />
      }
      sx={{ minHeight: 40, px: 1, mx: -1, flexShrink: 0, whiteSpace: "nowrap", color: COLORS.accent, fontWeight: 600, fontSize: 13 }}
    >
      How we got this
    </Button>
  );
}

// The collapsible list itself.
export function SnapshotList({ open, id, snapshot, assumptions, error, onRetry }: SnapshotDetailsProps & { open: boolean; id: string }) {
  return (
    <Collapse in={open} id={id}>
      <Box sx={{ mt: 1.5, p: { xs: 2, md: 2.5 }, background: COLORS.bg, borderRadius: "4px" }}>
        {error && !snapshot && <ErrorNotice message={error} onRetry={onRetry} />}
        {!snapshot && !error && (
          <Box sx={grid} aria-busy="true" aria-label="Loading the numbers">
            {Array.from({ length: 6 }, (_, i) => (
              <Box key={i}>
                <Skeleton variant="rounded" height={13} width={`${55 + ((i * 13) % 30)}%`} />
                <Skeleton variant="rounded" height={10} width="70%" sx={{ mt: 0.75 }} />
              </Box>
            ))}
          </Box>
        )}
        {snapshot && (
          <Box sx={grid} role="list" aria-label="The numbers we used">
            {rows(snapshot).map((r) => (
              <Item key={r.label} {...r} />
            ))}
          </Box>
        )}
        {assumptions.length > 0 && (
          <Box mt={2.5}>
            <Typography fontSize={12.5} fontWeight={600} color={COLORS.muted} mb={0.5}>
              What we assumed
            </Typography>
            <Box component="ul" sx={{ m: 0, pl: 2.25, color: COLORS.muted, fontSize: 12.5, lineHeight: 1.6 }}>
              {assumptions.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </Box>
          </Box>
        )}
      </Box>
    </Collapse>
  );
}

export default function SnapshotDetails(props: SnapshotDetailsProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <Box>
      <HowWeGotThisButton open={open} onClick={() => setOpen((v) => !v)} controls={id} />
      <SnapshotList {...props} open={open} id={id} />
    </Box>
  );
}
