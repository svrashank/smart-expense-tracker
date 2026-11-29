import { useState } from "react";
import { Box, Button, Collapse, Stack, Typography } from "@mui/material";
import CategoryDot from "../CategoryDot";
import type { UpcomingBill } from "../../api/types";
import { formatDate, formatINR } from "../../lib/format";
import { COLORS, FONT_MONO } from "../../theme";

function BillRow({ bill, color }: { bill: UpcomingBill; color?: string }) {
  return (
    <Stack direction="row" alignItems="center" gap={1.25} sx={{ py: 1, borderTop: `1px solid ${COLORS.border}` }}>
      <CategoryDot color={color} />
      <Typography fontSize={13.5} color={COLORS.ink} noWrap minWidth={0} flex={1}>
        {bill.description}
        <Box component="span" color={COLORS.muted} fontFamily={FONT_MONO} fontSize={12.5} ml={0.75}>
          · {formatDate(bill.due_date)}
        </Box>
      </Typography>
      <Typography fontFamily={FONT_MONO} fontSize={13.5} fontWeight={600} color={COLORS.ink} sx={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
        {formatINR(bill.amount)}
      </Typography>
    </Stack>
  );
}

// "Due in the next 14 days". With `limit`, the rest sit behind "+N more".
export default function UpcomingBills({
  bills,
  colors,
  limit,
}: {
  bills: UpcomingBill[];
  colors: Map<number, string>;
  limit?: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const head = limit ? bills.slice(0, limit) : bills;
  const rest = limit ? bills.slice(limit) : [];
  const colorOf = (b: UpcomingBill) => (b.category_id !== null ? colors.get(b.category_id) : undefined);
  const key = (b: UpcomingBill) => `${b.merchant_key}:${b.due_date}`;

  return (
    <Box component="section" aria-label="Due in the next 14 days" mt={2.5}>
      <Typography fontSize={12.5} fontWeight={600} color={COLORS.muted} mb={0.5}>
        Due in the next 14 days
      </Typography>
      {bills.length === 0 ? (
        <Typography fontSize={13.5} color={COLORS.muted} py={1}>
          No bills we know of are due in the next 14 days.
        </Typography>
      ) : (
        <Box>
          {head.map((b) => (
            <BillRow key={key(b)} bill={b} color={colorOf(b)} />
          ))}
          {rest.length > 0 && (
            <>
              <Collapse in={expanded}>
                {rest.map((b) => (
                  <BillRow key={key(b)} bill={b} color={colorOf(b)} />
                ))}
              </Collapse>
              <Button size="small" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded} sx={{ px: 0, minWidth: 0, minHeight: 40 }}>
                {expanded ? "Show fewer" : `+${rest.length} more`}
              </Button>
            </>
          )}
        </Box>
      )}
    </Box>
  );
}
