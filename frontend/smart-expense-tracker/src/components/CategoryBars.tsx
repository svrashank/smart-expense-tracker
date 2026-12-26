import { useMemo } from "react";
import { Box, Stack, Typography } from "@mui/material";
import CategoryDot from "./CategoryDot";
import Meter from "./Meter";
import type { Category, CategorySpend } from "../api/types";
import { categoryColors } from "../lib/categories";
import { formatRupees } from "../lib/format";
import { COLORS, OTHER_COLOR } from "../theme";

// Spending by category as labelled bars, biggest first. Past `top` the rest folds into
// "Other" rather than taking new colours. `share` adds each one's part of the total.
export default function CategoryBars({ spend, categories, top, share = false }: { spend: CategorySpend[]; categories: Category[]; top: number; share?: boolean }) {
  const rows = useMemo(() => {
    const colors = categoryColors(categories);
    const names = new Map(categories.map((c) => [c.id, c.name]));
    const shown = spend.slice(0, top).map((s) => ({
      key: String(s.category_id),
      name: names.get(s.category_id) ?? "Unknown",
      amount: s.amount,
      color: colors.get(s.category_id) ?? OTHER_COLOR,
    }));
    const rest = spend.slice(top).reduce((n, s) => n + s.amount, 0);
    if (rest > 0) shown.push({ key: "other", name: "Other", amount: rest, color: OTHER_COLOR });
    return shown;
  }, [spend, categories, top]);

  const largest = Math.max(1, ...rows.map((r) => r.amount));
  const total = Math.max(1, rows.reduce((n, r) => n + r.amount, 0));

  return (
    <Stack spacing={2.25}>
      {rows.map((r) => (
        <Box key={r.key}>
          <Stack direction="row" alignItems="center" gap={1} mb={0.75}>
            <CategoryDot color={r.color} />
            <Typography fontSize={14} fontWeight={500} color={COLORS.ink} flex={1} noWrap>
              {r.name}
            </Typography>
            {share && (
              <Typography fontSize={13} color={COLORS.muted}>
                {Math.round((r.amount / total) * 100)}%
              </Typography>
            )}
            <Typography fontSize={14} fontWeight={600} color={COLORS.ink} sx={{ minWidth: share ? 76 : undefined, textAlign: "right" }}>
              {formatRupees(r.amount)}
            </Typography>
          </Stack>
          <Meter value={r.amount / largest} color={r.color} label={`${r.name} spending`} />
        </Box>
      ))}
    </Stack>
  );
}
