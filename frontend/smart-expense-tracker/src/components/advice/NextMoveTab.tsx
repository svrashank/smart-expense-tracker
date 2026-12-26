import { useId, useState } from "react";
import { Box, Skeleton, Stack, Typography } from "@mui/material";
import Panel from "../Panel";
import Meter from "../Meter";
import Load from "../Load";
import { AnimatedNumber, Sheet } from "../motion";
import AdviceFootnote from "./AdviceFootnote";
import NotEnoughData from "./NotEnoughData";
import ProfileNudge from "./ProfileNudge";
import Waterfall from "./Waterfall";
import { HowWeGotThisButton, SnapshotList } from "./SnapshotDetails";
import { MoveAction, StepNumber } from "./MoveParts";
import { getNextMove, getSnapshot } from "../../api";
import type { FinancialSnapshot, MoneyMove, NextBestMove } from "../../api/types";
import { useApi, type ApiState } from "../../hooks/useApi";
import { formatRupees } from "../../lib/format";
import { COLORS } from "../../theme";

// Insights → Next move (DESIGN.md §4.10 feature 1): the summary with the waterfall
// and "How we got this", then every step with its reason, progress and action.

function monthLabel(month: number, year: number) {
  const d = new Date(year, month - 1, 1);
  return d.toLocaleDateString("en-IN", { month: "long", year: year === new Date().getFullYear() ? undefined : "numeric" });
}

function Step({ move }: { move: MoneyMove }) {
  const p = move.progress;
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: "22px minmax(0, 1fr)", columnGap: 1.75 }}>
      <Box pt="1px">
        <StepNumber step={move.step} />
      </Box>
      <Box minWidth={0}>
        <Stack direction="row" justifyContent="space-between" alignItems="baseline" gap={2}>
          <Typography component="h3" fontSize={14} fontWeight={600} color={COLORS.ink}>
            {move.title}
          </Typography>
          <Typography fontSize={14} fontWeight={600} color={COLORS.ink} flexShrink={0}>
            <AnimatedNumber value={move.amount} format={formatRupees} />
          </Typography>
        </Stack>
        <Typography fontSize={13} color={COLORS.muted} mt={0.25}>
          Into: {move.destination}
        </Typography>
        <Typography fontSize={14} color={COLORS.ink} mt={1}>
          {move.reason}
        </Typography>
        {p && p.target > 0 && (
          <Stack direction="row" alignItems="center" columnGap={1.5} rowGap={0.75} flexWrap="wrap" mt={1.5} maxWidth={520}>
            <Box flex="1 1 120px" minWidth={0}>
              <Meter value={p.current / p.target} height={6} label={`${move.title}: ${formatRupees(p.current)} of ${formatRupees(p.target)}`} />
            </Box>
            <Typography fontSize={12} color={COLORS.muted} whiteSpace="nowrap">
              {formatRupees(p.current)} of {formatRupees(p.target)}
            </Typography>
          </Stack>
        )}
        {move.action && (
          <Box mt={0.5} mb={-1}>
            <MoveAction action={move.action} />
          </Box>
        )}
      </Box>
    </Box>
  );
}

function TabSkeleton() {
  return (
    <Stack spacing={3} aria-busy="true" aria-label="Loading your next move">
      <Panel>
        <Skeleton variant="rounded" width="min(360px, 80%)" height={28} />
        <Skeleton variant="rounded" width="min(300px, 70%)" height={13} sx={{ mt: 1.25 }} />
        <Skeleton variant="rounded" height={10} sx={{ mt: 3 }} />
      </Panel>
      <Panel>
        {[0, 1, 2].map((i) => (
          <Box key={i} sx={{ display: "flex", gap: 1.75, py: 2.5, pt: i === 0 ? 0 : 2.5, borderTop: i ? `1px solid ${COLORS.border}` : "none" }}>
            <Skeleton variant="circular" width={22} height={22} sx={{ flexShrink: 0 }} />
            <Box flex={1}>
              <Stack direction="row" justifyContent="space-between" gap={2}>
                <Skeleton variant="rounded" height={15} width={`${45 + i * 10}%`} />
                <Skeleton variant="rounded" height={15} width={72} />
              </Stack>
              <Skeleton variant="rounded" height={12} width="35%" sx={{ mt: 1 }} />
              <Skeleton variant="rounded" height={12} width="85%" sx={{ mt: 1.25 }} />
            </Box>
          </Box>
        ))}
      </Panel>
    </Stack>
  );
}

function Moves({ data, snapshot, month, year }: { data: NextBestMove; snapshot: ApiState<FinancialSnapshot>; month: number; year: number }) {
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  if (data.moves.length === 0) {
    return (
      <Panel>
        <NotEnoughData />
      </Panel>
    );
  }
  const short = data.moves.length === 1 && data.moves[0].kind === "spend_less";
  const headline = !short ? data.surplus : data.surplus < 0 ? -data.surplus : data.moves[0].amount;
  const label = monthLabel(month, year);

  return (
    <>
      <Stack spacing={3} useFlexGap>
        <Panel>
          <Stack direction="row" justifyContent="space-between" alignItems="flex-start" columnGap={3} rowGap={1} flexWrap="wrap">
            <Box minWidth={0} flex="1 1 260px">
              <Typography component="h2" fontSize={28} fontWeight={600} lineHeight={1.25} letterSpacing="-0.015em" color={short ? COLORS.negative : COLORS.ink}>
                <AnimatedNumber value={headline} format={formatRupees} />{" "}
                <Box component="span" fontSize={16} fontWeight={400} letterSpacing={0} color={COLORS.muted}>
                  {short ? `short in ${label}` : `to put to work in ${label}`}
                </Box>
              </Typography>
              <Typography fontSize={13} color={COLORS.muted} mt={0.75}>
                {data.surplus_basis}
              </Typography>
            </Box>
            <HowWeGotThisButton open={open} onClick={() => setOpen((v) => !v)} controls={detailsId} />
          </Stack>
          {!short && (
            <Box mt={3}>
              <Waterfall moves={data.moves} surplus={data.surplus} />
            </Box>
          )}
          <SnapshotList
            open={open}
            id={detailsId}
            snapshot={snapshot.data ?? null}
            assumptions={[] /* listed in full below the steps */}
            error={snapshot.error}
            onRetry={snapshot.reload}
          />
        </Panel>

        {!data.profile_complete && <ProfileNudge />}

        <Panel>
          <Box component="ol" aria-label="Steps, in order" sx={{ listStyle: "none", m: 0, p: 0 }}>
            {data.moves.map((m, i) => (
              <Box
                key={`${m.step}-${m.kind}`}
                component="li"
                sx={{ py: 2.5, "&:first-of-type": { pt: 0 }, "&:last-of-type": { pb: 0 }, borderTop: i ? `1px solid ${COLORS.border}` : "none" }}
              >
                <Step move={m} />
              </Box>
            ))}
          </Box>
        </Panel>
      </Stack>

      {data.assumptions.length > 0 && (
        <Box mt={3}>
          <Typography fontSize={13} fontWeight={600} color={COLORS.muted} mb={0.5}>
            Assumptions
          </Typography>
          <Box component="ul" sx={{ m: 0, pl: 2.25, color: COLORS.muted, fontSize: 13, lineHeight: 1.6 }}>
            {data.assumptions.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </Box>
        </Box>
      )}
    </>
  );
}

export default function NextMoveTab({ month, year }: { month: number; year: number }) {
  const next = useApi(getNextMove, [month, year]);
  const snapshot = useApi(getSnapshot, [month, year]);
  const [shownMonth, shownYear] = next.shown;
  return (
    <>
      <Sheet at={shownYear * 12 + shownMonth}>
        <Load of={next} skeleton={<TabSkeleton />}>
          {(data) => <Moves data={data} snapshot={snapshot} month={shownMonth} year={shownYear} />}
        </Load>
      </Sheet>
      <AdviceFootnote />
    </>
  );
}
