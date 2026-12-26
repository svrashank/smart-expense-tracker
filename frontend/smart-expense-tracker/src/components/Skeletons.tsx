import { Box, Skeleton, Stack } from "@mui/material";
import { COLORS } from "../theme";
import { cardSx } from "./styles";

// First-load placeholders shaped like the real content, so nothing jumps when the
// data arrives. Put them inside the real <Panel> (title and all); only the body is a
// skeleton. They're still, and only appear if the wait is longer than a blink
// (MuiSkeleton in theme.ts). Pages seen before never show them.

// A headline number with its label, like <Stat>.
export function SkeletonStat({ hero = false }: { hero?: boolean }) {
  return (
    <Box>
      <Skeleton variant="rounded" width={90} height={12} />
      <Skeleton variant="rounded" width={hero ? 220 : 120} height={hero ? 48 : 22} sx={{ mt: 1 }} />
    </Box>
  );
}

// Rows of a list: a title + caption on the left, an amount on the right.
export function SkeletonRows({ rows = 5, divided = true }: { rows?: number; divided?: boolean }) {
  return (
    <Stack>
      {Array.from({ length: rows }, (_, i) => (
        <Stack
          key={i}
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          gap={2}
          sx={{ py: 1.75, borderBottom: divided && i < rows - 1 ? `1px solid ${COLORS.border}` : "none" }}
        >
          <Box flex={1} minWidth={0}>
            <Skeleton variant="rounded" width={`${45 + ((i * 17) % 30)}%`} height={14} />
            <Skeleton variant="rounded" width={`${25 + ((i * 11) % 15)}%`} height={11} sx={{ mt: 0.75 }} />
          </Box>
          <Skeleton variant="rounded" width={72} height={14} />
        </Stack>
      ))}
    </Stack>
  );
}

// Labelled horizontal bars, like the spend-by-category list.
export function SkeletonBars({ rows = 5 }: { rows?: number }) {
  return (
    <Stack spacing={2.25}>
      {Array.from({ length: rows }, (_, i) => (
        <Box key={i}>
          <Stack direction="row" justifyContent="space-between" mb={0.75}>
            <Skeleton variant="rounded" width={`${30 + ((i * 13) % 25)}%`} height={12} />
            <Skeleton variant="rounded" width={56} height={12} />
          </Stack>
          <Skeleton variant="rounded" height={6} />
        </Box>
      ))}
    </Stack>
  );
}

// A chart area.
export function SkeletonChart({ height = 260 }: { height?: number }) {
  return <Skeleton variant="rounded" height={height} />;
}

// The page-level fallback while a lazy route's code loads (DashboardLayout's
// Suspense): a PageHeader-sized title block, a stat panel and a list panel. It
// fades in late, so a fast load never flashes it.
export function SkeletonPage() {
  return (
    <Box className="cs-fade-late" aria-busy="true" aria-label="Loading page">
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={2} mb={4}>
        <Box flex={1}>
          <Skeleton variant="rounded" width={180} height={30} />
          <Skeleton variant="rounded" width="min(340px, 80%)" height={14} sx={{ mt: 1.25 }} />
        </Box>
        <Skeleton variant="circular" width={38} height={38} />
      </Stack>
      <Box sx={{ ...cardSx, mb: 3 }}>
        <Stack direction={{ xs: "column", md: "row" }} gap={{ xs: 3, md: 6 }} alignItems={{ md: "flex-end" }}>
          <SkeletonStat hero />
          <Stack direction="row" gap={5}>
            <SkeletonStat />
            <SkeletonStat />
          </Stack>
        </Stack>
      </Box>
      <Box sx={cardSx}>
        <Skeleton variant="rounded" width={140} height={16} sx={{ mb: 2.5 }} />
        <SkeletonRows rows={5} />
      </Box>
    </Box>
  );
}
