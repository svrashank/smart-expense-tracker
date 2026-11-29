import { Box, Stack, Tooltip, Typography } from "@mui/material";
import EventRepeatOutlinedIcon from "@mui/icons-material/EventRepeatOutlined";
import Panel from "../Panel";
import EmptyState from "../EmptyState";
import { ErrorNotice } from "../LoadState";
import { SkeletonRows } from "../Skeletons";
import { refetchSx } from "../styles";
import type { Cadence, RecurringPayment } from "../../api/types";
import { formatDate, formatINR } from "../../lib/format";
import { COLORS, FONT_MONO } from "../../theme";

const CADENCE_LABEL: Record<Cadence, string> = { weekly: "Weekly", monthly: "Monthly", quarterly: "Quarterly", yearly: "Yearly" };

function PriceChange({ payment }: { payment: RecurringPayment }) {
  if (payment.previous_amount === null || payment.previous_amount === payment.amount) return null;
  const up = payment.amount > payment.previous_amount;
  const pct = Math.round((Math.abs(payment.amount - payment.previous_amount) / payment.previous_amount) * 100);
  return (
    <Tooltip title={`Went ${up ? "up" : "down"} from ${formatINR(payment.previous_amount)} to ${formatINR(payment.amount)}`}>
      <Box
        component="span"
        tabIndex={0}
        sx={{
          fontFamily: FONT_MONO,
          fontSize: 11.5,
          fontWeight: 600,
          lineHeight: "18px",
          px: 0.625,
          borderRadius: "3px",
          flexShrink: 0,
          color: up ? COLORS.warning : COLORS.accent,
          background: up ? COLORS.warningSoft : COLORS.accentSoft,
        }}
      >
        {up ? "↑" : "↓"}
        {pct}%
      </Box>
    </Tooltip>
  );
}

export default function RecurringPanel({
  data,
  loading,
  error,
  onRetry,
}: {
  data: RecurringPayment[] | undefined;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  const annual = (data ?? []).reduce((n, p) => n + p.annual_cost, 0);
  return (
    <Box id="recurring" sx={{ scrollMarginTop: 24 }}>
      <Panel title="Recurring payments" subtitle="Charges that repeat on a regular schedule.">
        {error && <ErrorNotice message={error} onRetry={onRetry} />}
        {!data && loading && <SkeletonRows rows={5} />}
        {data?.length === 0 && (
          <EmptyState
            icon={<EventRepeatOutlinedIcon />}
            title="Nothing repeating yet"
            body="Rent, bills and subscriptions show up here once they've been charged three times."
          />
        )}
        {data && data.length > 0 && (
          <Box sx={refetchSx(loading)}>
            {data.map((p) => (
              <Stack
                key={p.merchant_key}
                direction="row"
                justifyContent="space-between"
                alignItems="center"
                gap={1.5}
                sx={{ py: 1.5, borderBottom: `1px solid ${COLORS.border}` }}
              >
                <Box minWidth={0}>
                  <Stack direction="row" alignItems="center" gap={0.75} minWidth={0}>
                    <Typography fontSize={14.5} fontWeight={600} color={COLORS.ink} noWrap>
                      {p.description}
                    </Typography>
                    <PriceChange payment={p} />
                  </Stack>
                  <Typography fontSize={12.5} color={COLORS.muted} mt={0.25} noWrap>
                    {CADENCE_LABEL[p.cadence]} · next {formatDate(p.next_date)}
                  </Typography>
                </Box>
                <Box textAlign="right" flexShrink={0}>
                  <Typography fontFamily={FONT_MONO} fontSize={14} fontWeight={600} color={COLORS.ink} sx={{ fontVariantNumeric: "tabular-nums" }}>
                    {formatINR(p.amount)}
                  </Typography>
                  <Typography fontFamily={FONT_MONO} fontSize={12} color={COLORS.muted} sx={{ fontVariantNumeric: "tabular-nums" }}>
                    {formatINR(Math.round(p.annual_cost))}/yr
                  </Typography>
                </Box>
              </Stack>
            ))}
            <Typography fontSize={13} color={COLORS.muted} pt={1.75}>
              {data.length} recurring payment{data.length === 1 ? "" : "s"} ·{" "}
              <Box component="span" fontFamily={FONT_MONO} fontWeight={600} color={COLORS.ink}>
                {formatINR(Math.round(annual))}
              </Box>{" "}
              a year
            </Typography>
          </Box>
        )}
      </Panel>
    </Box>
  );
}
