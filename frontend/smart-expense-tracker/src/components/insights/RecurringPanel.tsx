import { Box, Stack, Typography } from "@mui/material";
import EventRepeatOutlinedIcon from "@mui/icons-material/EventRepeatOutlined";
import Badge from "../Badge";
import Panel from "../Panel";
import EmptyState from "../EmptyState";
import Load from "../Load";
import { SkeletonRows } from "../Skeletons";
import { totalSx } from "../styles";
import type { Cadence, RecurringPayment } from "../../api/types";
import type { ApiState } from "../../hooks/useApi";
import { formatDate, formatINR, formatRupees } from "../../lib/format";
import { COLORS } from "../../theme";

const CADENCE_LABEL: Record<Cadence, string> = { weekly: "Weekly", monthly: "Monthly", quarterly: "Quarterly", yearly: "Yearly" };

function PriceChange({ payment }: { payment: RecurringPayment }) {
  if (payment.previous_amount === null || payment.previous_amount === payment.amount) return null;
  const up = payment.amount > payment.previous_amount;
  const pct = Math.round((Math.abs(payment.amount - payment.previous_amount) / payment.previous_amount) * 100);
  return (
    <Badge tone={up ? "warning" : "positive"} tip={`Went ${up ? "up" : "down"} from ${formatINR(payment.previous_amount)} to ${formatINR(payment.amount)}`}>
      {up ? "↑" : "↓"}
      {pct}%
    </Badge>
  );
}

export default function RecurringPanel({ of: payments }: { of: ApiState<RecurringPayment[]> }) {
  return (
    <Box id="recurring" sx={{ scrollMarginTop: 24 }}>
      <Panel title="Recurring payments" subtitle="Charges that repeat on a regular schedule.">
        <Load of={payments} skeleton={<SkeletonRows rows={5} />}>
          {(rows) =>
            rows.length === 0 ? (
              <EmptyState
                icon={<EventRepeatOutlinedIcon />}
                title="Nothing repeating yet"
                body="Rent, bills and subscriptions show up here once they've been charged three times."
              />
            ) : (
              <>
                {rows.map((p, i) => (
                  <Stack
                    key={p.merchant_key}
                    direction="row"
                    justifyContent="space-between"
                    alignItems="center"
                    gap={1.5}
                    // The total brings its own rule, so the last row doesn't need one.
                    sx={{ py: 1.5, borderBottom: i < rows.length - 1 ? `1px solid ${COLORS.border}` : "none" }}
                  >
                    <Box minWidth={0}>
                      <Stack direction="row" alignItems="center" gap={0.75} minWidth={0}>
                        <Typography fontSize={14} fontWeight={600} color={COLORS.ink} noWrap>
                          {p.description}
                        </Typography>
                        <PriceChange payment={p} />
                      </Stack>
                      <Typography fontSize={13} color={COLORS.muted} mt={0.25} noWrap>
                        {CADENCE_LABEL[p.cadence]} · next {formatDate(p.next_date)}
                      </Typography>
                    </Box>
                    <Box textAlign="right" flexShrink={0}>
                      <Typography fontSize={14} fontWeight={600} color={COLORS.ink}>
                        {formatINR(p.amount)}
                      </Typography>
                      <Typography fontSize={12} color={COLORS.muted}>
                        {formatRupees(p.annual_cost)}/yr
                      </Typography>
                    </Box>
                  </Stack>
                ))}
                <Box display="flex" justifyContent="space-between" alignItems="baseline" gap={1.5} mt={0.5}>
                  <Typography fontSize={13} color={COLORS.muted}>
                    {rows.length} payment{rows.length === 1 ? "" : "s"}, a year
                  </Typography>
                  <Typography fontSize={14} fontWeight={600} color={COLORS.ink} sx={totalSx}>
                    {formatRupees(rows.reduce((n, p) => n + p.annual_cost, 0))}
                  </Typography>
                </Box>
              </>
            )
          }
        </Load>
      </Panel>
    </Box>
  );
}
