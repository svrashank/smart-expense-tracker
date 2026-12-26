import { Box, Skeleton, Typography } from "@mui/material";
import Panel from "../Panel";
import Load from "../Load";
import { AnimatedNumber } from "../motion";
import NotEnoughData from "./NotEnoughData";
import ProfileNudge from "./ProfileNudge";
import Waterfall from "./Waterfall";
import { MoveAction, StepNumber } from "./MoveParts";
import { getNextMove } from "../../api";
import type { NextBestMove } from "../../api/types";
import { useApi } from "../../hooks/useApi";
import { formatRupees } from "../../lib/format";
import { COLORS } from "../../theme";

// Overview's "Next move for November" panel (DESIGN.md §4.10 feature 1): how much is
// free to put to work this month, the first few steps, and the waterfall bar.

const MAX_ROWS = 4;

const columns = { display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1.6fr" }, gap: { xs: 2.5, md: 4 }, alignItems: "start" } as const;
const list = { listStyle: "none", m: 0, p: 0, minWidth: 0 } as const;
const headline = { fontSize: 28, fontWeight: 600, lineHeight: 1.2, letterSpacing: "-0.015em" } as const;

function PanelSkeleton() {
  return (
    <Box aria-busy="true" aria-label="Loading your next move">
      <Box sx={columns}>
        <Box>
          <Skeleton variant="rounded" width={150} height={34} />
          <Skeleton variant="rounded" width={170} height={14} sx={{ mt: 1 }} />
          <Skeleton variant="rounded" width="80%" height={12} sx={{ mt: 1.5 }} />
        </Box>
        <Box>
          {Array.from({ length: MAX_ROWS }, (_, i) => (
            <Box key={i} sx={{ display: "flex", alignItems: "center", gap: 1.5, height: 40 }}>
              <Skeleton variant="circular" width={22} height={22} />
              <Skeleton variant="rounded" height={14} sx={{ flex: 1, maxWidth: `${50 + ((i * 17) % 30)}%` }} />
              <Skeleton variant="rounded" width={64} height={14} sx={{ ml: "auto" }} />
            </Box>
          ))}
        </Box>
      </Box>
      <Skeleton variant="rounded" height={10} sx={{ mt: 3 }} />
    </Box>
  );
}

function Short({ data }: { data: NextBestMove }) {
  const move = data.moves[0];
  const short = data.surplus < 0 ? -data.surplus : move.amount;
  return (
    <Box sx={columns}>
      <Box minWidth={0}>
        <Typography sx={headline} color={COLORS.negative}>
          <AnimatedNumber value={short} format={formatRupees} />
        </Typography>
        <Typography fontSize={14} color={COLORS.muted} mt={0.5}>
          short this month
        </Typography>
        <Typography fontSize={13} color={COLORS.muted} mt={1}>
          {data.surplus_basis}
        </Typography>
      </Box>
      <Box minWidth={0}>
        <Typography fontSize={14} fontWeight={600} color={COLORS.ink}>
          {move.title}
        </Typography>
        <Typography fontSize={14} color={COLORS.ink} mt={0.5}>
          {move.reason}
        </Typography>
        {move.action && <MoveAction action={move.action} />}
      </Box>
    </Box>
  );
}

function Plan({ data }: { data: NextBestMove }) {
  const shown = data.moves.slice(0, MAX_ROWS);
  const more = data.moves.length - shown.length;
  return (
    <>
      <Box sx={columns}>
        <Box minWidth={0}>
          <Typography sx={headline} color={COLORS.ink}>
            <AnimatedNumber value={data.surplus} format={formatRupees} />
          </Typography>
          <Typography fontSize={14} color={COLORS.muted} mt={0.5}>
            to put to work this month
          </Typography>
          <Typography fontSize={13} color={COLORS.muted} mt={1}>
            {data.surplus_basis}
          </Typography>
        </Box>
        <Box minWidth={0}>
          <Box component="ol" sx={list} aria-label="Steps, in order">
            {shown.map((m) => (
              <Box component="li" key={`${m.step}-${m.kind}`} sx={{ display: "flex", alignItems: "center", gap: 1.5, minHeight: 40, py: 0.5 }}>
                <StepNumber step={m.step} />
                <Typography fontSize={14} color={COLORS.ink} flex={1} minWidth={0} lineHeight={1.4}>
                  {m.title}
                </Typography>
                <Typography fontSize={14} fontWeight={600} color={COLORS.ink} flexShrink={0}>
                  {formatRupees(m.amount)}
                </Typography>
              </Box>
            ))}
          </Box>
          {more > 0 && (
            <Typography fontSize={13} color={COLORS.muted} mt={0.5}>
              {more === 1 ? "1 more step in the plan." : `${more} more steps in the plan.`}
            </Typography>
          )}
        </Box>
      </Box>
      <Box mt={3}>
        <Waterfall moves={data.moves} surplus={data.surplus} />
      </Box>
    </>
  );
}

export default function NextMovePanel({ month, year }: { month: number; year: number }) {
  const next = useApi(getNextMove, [month, year]);
  const monthName = new Date(year, month - 1, 1).toLocaleDateString("en-IN", { month: "long" });

  return (
    <Panel title={`Next move for ${monthName}`} link={{ label: "See the plan", to: "/insights?tab=next-move" }}>
      <Load of={next} skeleton={<PanelSkeleton />}>
        {(d) => (
          <>
            {d.moves.length === 0 ? <NotEnoughData compact /> : d.moves.length === 1 && d.moves[0].kind === "spend_less" ? <Short data={d} /> : <Plan data={d} />}
            {!d.profile_complete && d.moves.length > 0 && (
              <Box mt={2.5}>
                <ProfileNudge />
              </Box>
            )}
          </>
        )}
      </Load>
    </Panel>
  );
}
