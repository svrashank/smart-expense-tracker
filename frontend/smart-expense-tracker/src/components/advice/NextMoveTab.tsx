import { useId, useState } from "react";
import { Box, Skeleton, Stack, Typography } from "@mui/material";
import Panel from "../Panel";
import Meter from "../Meter";
import { ErrorNotice } from "../LoadState";
import { refetchSx } from "../styles";
import { AnimatedNumber, Reveal } from "../motion";
import AdviceFootnote from "./AdviceFootnote";
import NotEnoughData from "./NotEnoughData";
import ProfileNudge from "./ProfileNudge";
import Waterfall from "./Waterfall";
import { HowWeGotThisButton, SnapshotList } from "./SnapshotDetails";
import { MoveAction, StepNumber } from "./MoveParts";
import { getNextMove, getSnapshot } from "../../api";
import type { MoneyMove } from "../../api/types";
import { useApi } from "../../hooks/useApi";
import { formatINR } from "../../lib/format";
import { COLORS, FONT_MONO, FONT_SERIF } from "../../theme";

// Insights → Next move (DESIGN.md §4.10 feature 1): the summary with the waterfall
// and "How we got this", then every step with its reason, progress and action.

const inr = (n: number) => formatINR(Math.round(n));
const headline = { fontFamily: FONT_SERIF, fontSize: { xs: 22, md: 26 }, fontWeight: 500, lineHeight: 1.25 } as const;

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
          <Typography component="h3" fontSize={15} fontWeight={600} color={COLORS.ink} lineHeight={1.4}>
            {move.title}
          </Typography>
          <Typography fontFamily={FONT_MONO} fontSize={15} fontWeight={600} color={COLORS.ink} flexShrink={0}>
            <AnimatedNumber value={move.amount} format={inr} />
          </Typography>
        </Stack>
        <Typography fontSize={13} color={COLORS.muted} mt={0.25}>
          Into: {move.destination}
        </Typography>
        <Typography fontSize={13.5} color={COLORS.ink} mt={1} lineHeight={1.55}>
          {move.reason}
        </Typography>
        {p && p.target > 0 && (
          <Stack direction="row" alignItems="center" columnGap={1.5} rowGap={0.75} flexWrap="wrap" mt={1.5} maxWidth={520}>
            <Box flex="1 1 120px" minWidth={0}>
              <Meter value={p.current / p.target} height={6} label={`${move.title}: ${inr(p.current)} of ${inr(p.target)}`} />
            </Box>
            <Typography fontFamily={FONT_MONO} fontSize={12} color={COLORS.muted} whiteSpace="nowrap" sx={{ fontVariantNumeric: "tabular-nums" }}>
              {inr(p.current)} of {inr(p.target)}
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

export default function NextMoveTab({ month, year }: { month: number; year: number }) {
  const next = useApi(() => getNextMove(month, year), [month, year]);
  const snapshot = useApi(() => getSnapshot(month, year), [month, year]);
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  const d = next.data;

  if (!d) {
    return (
      <>
        {next.error ? (
          <Panel>
            <ErrorNotice message={next.error} onRetry={next.reload} />
          </Panel>
        ) : (
          <TabSkeleton />
        )}
        <AdviceFootnote />
      </>
    );
  }

  const short = d.moves.length === 1 && d.moves[0].kind === "spend_less";
  const shortBy = short ? (d.surplus < 0 ? -d.surplus : d.moves[0].amount) : 0;
  const label = monthLabel(month, year);

  if (d.moves.length === 0) {
    return (
      <>
        <Reveal index={0}>
          <Panel>
            {next.error && <ErrorNotice message={next.error} onRetry={next.reload} />}
            <Box sx={refetchSx(next.loading)}>
              <NotEnoughData />
            </Box>
          </Panel>
        </Reveal>
        <AdviceFootnote />
      </>
    );
  }

  return (
    <>
      <Stack spacing={3} useFlexGap>
        <Reveal index={0}>
          <Panel>
            {next.error && (
              <Box mb={2}>
                <ErrorNotice message={next.error} onRetry={next.reload} />
              </Box>
            )}
            <Box sx={refetchSx(next.loading)}>
              <Stack direction="row" justifyContent="space-between" alignItems="flex-start" columnGap={3} rowGap={1} flexWrap="wrap">
                <Box minWidth={0} flex="1 1 260px">
                  <Typography component="h2" sx={headline} color={short ? COLORS.negative : COLORS.ink}>
                    <AnimatedNumber value={short ? shortBy : d.surplus} format={inr} /> {short ? `short in ${label}` : `to put to work in ${label}`}
                  </Typography>
                  <Typography fontSize={13} color={COLORS.muted} mt={0.75} lineHeight={1.5}>
                    {d.surplus_basis}
                  </Typography>
                </Box>
                <HowWeGotThisButton open={open} onClick={() => setOpen((v) => !v)} controls={detailsId} />
              </Stack>
              {!short && (
                <Box mt={3}>
                  <Waterfall moves={d.moves} surplus={d.surplus} />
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
            </Box>
          </Panel>
        </Reveal>

        {!d.profile_complete && <ProfileNudge />}

        <Reveal index={1}>
          <Panel>
            <Box component="ol" aria-label="Steps, in order" sx={{ listStyle: "none", m: 0, p: 0, ...refetchSx(next.loading) }}>
              {d.moves.map((m, i) => (
                <Reveal
                  key={`${m.step}-${m.kind}`}
                  component="li"
                  index={i + 1}
                  sx={{ py: 2.5, "&:first-of-type": { pt: 0 }, "&:last-of-type": { pb: 0 }, borderTop: i ? `1px solid ${COLORS.border}` : "none" }}
                >
                  <Step move={m} />
                </Reveal>
              ))}
            </Box>
          </Panel>
        </Reveal>
      </Stack>

      {d.assumptions.length > 0 && (
        <Box mt={3}>
          <Typography fontSize={12.5} fontWeight={600} color={COLORS.muted} mb={0.5}>
            Assumptions
          </Typography>
          <Box component="ul" sx={{ m: 0, pl: 2.25, color: COLORS.muted, fontSize: 13, lineHeight: 1.6 }}>
            {d.assumptions.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </Box>
        </Box>
      )}
      <AdviceFootnote />
    </>
  );
}
