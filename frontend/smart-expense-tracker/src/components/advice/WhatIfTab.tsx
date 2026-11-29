import { useEffect, useMemo, useRef, useState } from "react";
import { Box, Skeleton, Stack, Typography } from "@mui/material";
import Panel from "../Panel";
import { ErrorNotice } from "../LoadState";
import { SkeletonChart, SkeletonRows, SkeletonStat } from "../Skeletons";
import { Reveal } from "../motion";
import { refetchSx, statStripSx } from "../styles";
import AdviceFootnote from "./AdviceFootnote";
import NotEnoughData from "./NotEnoughData";
import ProfileNudge from "./ProfileNudge";
import SnapshotDetails from "./SnapshotDetails";
import WhatIfChart from "./WhatIfChart";
import WhatIfCompare from "./WhatIfCompare";
import WhatIfControls from "./WhatIfControls";
import WhatIfGoals from "./WhatIfGoals";
import { DEFAULT_HORIZON, buildChanges, emptyDraft, horizonForGoal, type WhatIfDraft } from "./WhatIfDraft";
import { listCategories, listGoals } from "../../api";
import { getFinancialProfile, getSnapshot, runWhatIf } from "../../api/advice";
import { errorMessage } from "../../api/errors";
import type { WhatIfRequest, WhatIfResult } from "../../api/types";
import { useApi } from "../../hooks/useApi";
import { categoryColors } from "../../lib/categories";
import { COLORS, FONT_SERIF } from "../../theme";

// Insights → What if (DESIGN.md §4.10 feature 4). `goalId` comes from ?goal_id=
// (Goals → Simulate): it picks the default look-ahead and highlights that goal.
export interface WhatIfTabProps {
  goalId: number | null;
}

const DEBOUNCE_MS = 300;

const sectionSx = { borderTop: `1px solid ${COLORS.border}`, mt: 3, pt: 3 } as const;

function ControlsSkeleton() {
  return (
    <Box>
      <Skeleton variant="rounded" width={160} height={40} sx={{ mb: 1.5 }} />
      {[1, 2, 3, 4, 5].map((i) => (
        <Stack key={i} direction="row" alignItems="center" gap={1.5} sx={{ minHeight: 44, borderTop: i === 1 ? `1px solid ${COLORS.border}` : "none", borderBottom: `1px solid ${COLORS.border}` }}>
          <Skeleton variant="rounded" width={18} height={18} />
          <Skeleton variant="rounded" width={`${40 + ((i * 17) % 30)}%`} height={14} />
        </Stack>
      ))}
    </Box>
  );
}

function ResultsSkeleton() {
  return (
    <Box>
      <Stack direction="row" sx={{ ...statStripSx, borderLeft: "none", pl: 0 }}>
        <SkeletonStat />
        <SkeletonStat />
        <SkeletonStat />
      </Stack>
      <Box sx={sectionSx}>
        <Skeleton variant="rounded" width={110} height={13} sx={{ mb: 2 }} />
        <SkeletonChart height={260} />
      </Box>
      <Box sx={sectionSx}>
        <Skeleton variant="rounded" width={70} height={16} sx={{ mb: 1 }} />
        <SkeletonRows rows={3} />
      </Box>
    </Box>
  );
}

export default function WhatIfTab({ goalId }: WhatIfTabProps) {
  const today = useMemo(() => new Date(), []);
  const snapshot = useApi(() => getSnapshot(today.getMonth() + 1, today.getFullYear()), [today]);
  const profile = useApi(getFinancialProfile, []);
  const categories = useApi(listCategories, []);
  const goals = useApi(listGoals, []);
  const colors = useMemo(() => categoryColors(categories.data ?? []), [categories.data]);

  const [draft, setDraft] = useState<WhatIfDraft>(emptyDraft);
  const [pickedHorizon, setPickedHorizon] = useState<number | null>(null);

  // With a goal, look ahead far enough to reach its target date, until the user picks.
  const goal = goalId === null ? undefined : goals.data?.find((g) => g.id === goalId);
  const horizon = pickedHorizon ?? (goal ? horizonForGoal(goal.target_date, today) : DEFAULT_HORIZON);

  const enoughData = snapshot.data ? snapshot.data.months_of_data >= 3 : false;
  const goalsSettled = goalId === null || goals.data !== undefined || goals.error !== null;
  const ready = enoughData && goalsSettled;

  const changes = useMemo(() => buildChanges(draft), [draft]);
  const requestKey = JSON.stringify({ changes, horizon_months: horizon } satisfies WhatIfRequest);

  // The result on screen and the request it answers. A newer request dims it until
  // its answer lands; answers that arrive out of order are dropped.
  const [shown, setShown] = useState<{ result: WhatIfResult; key: string; changed: boolean } | null>(null);
  const [runError, setRunError] = useState<{ message: string; key: string } | null>(null);
  const [retry, setRetry] = useState(0);
  const started = useRef(false);
  const sent = useRef(0);
  const applied = useRef(0);

  useEffect(() => {
    if (!ready) return;
    // The first run (no changes yet) goes straight away; every later one waits for a pause.
    const timer = setTimeout(
      () => {
        started.current = true;
        const id = ++sent.current;
        const request = JSON.parse(requestKey) as WhatIfRequest;
        runWhatIf(request).then(
          (result) => {
            if (id <= applied.current) return;
            applied.current = id;
            setShown({ result, key: requestKey, changed: request.changes.length > 0 });
            setRunError(null);
          },
          (e) => {
            if (id <= applied.current) return;
            applied.current = id;
            setRunError({ message: errorMessage(e), key: requestKey });
          }
        );
      },
      started.current ? DEBOUNCE_MS : 0
    );
    return () => clearTimeout(timer);
  }, [ready, requestKey, retry]);

  if (snapshot.error && !snapshot.data) {
    return (
      <Reveal>
        <Panel>
          <ErrorNotice message={snapshot.error} onRetry={snapshot.reload} />
        </Panel>
      </Reveal>
    );
  }

  if (snapshot.data && !enoughData) {
    return (
      <Reveal>
        <Panel>
          <NotEnoughData />
        </Panel>
      </Reveal>
    );
  }

  const stale = shown !== null && shown.key !== requestKey && runError?.key !== requestKey;
  const showScenario = shown?.changed ?? false;

  return (
    <>
      {profile.data?.updated_at === null && (
        <Reveal>
          <Box mb={3}>
            <ProfileNudge />
          </Box>
        </Reveal>
      )}

      <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: "minmax(300px, 1fr) 2fr" }, alignItems: "start" }}>
        <Reveal index={0}>
          <Panel title="Change something">
            {snapshot.data ? (
              <WhatIfControls
                draft={draft}
                onChange={setDraft}
                categories={categories.data}
                colors={colors}
                incomeMonthly={snapshot.data.income_monthly}
                horizon={horizon}
                onHorizon={setPickedHorizon}
              />
            ) : (
              <ControlsSkeleton />
            )}
          </Panel>
        </Reveal>

        <Reveal index={1}>
          <Panel>
            {runError && (
              <Box mb={shown ? 3 : 0}>
                <ErrorNotice message={runError.message} onRetry={() => setRetry((n) => n + 1)} />
              </Box>
            )}
            {shown ? (
              <Box sx={refetchSx(stale)} aria-busy={stale}>
                <WhatIfCompare result={shown.result} showScenario={showScenario} />
                <Box sx={sectionSx}>
                  <WhatIfChart series={shown.result.series} showScenario={showScenario} />
                </Box>
                <Box sx={sectionSx}>
                  <Typography component="h3" fontFamily={FONT_SERIF} fontSize={16} fontWeight={500} color={COLORS.ink} mb={1}>
                    Goals
                  </Typography>
                  <WhatIfGoals goals={shown.result.goals} horizon={shown.result.horizon_months} highlightId={goalId} showScenario={showScenario} />
                </Box>
              </Box>
            ) : (
              !runError && <ResultsSkeleton />
            )}
          </Panel>
        </Reveal>
      </Box>

      <Box mt={3}>
        <SnapshotDetails snapshot={snapshot.data ?? null} assumptions={shown?.result.assumptions ?? []} />
      </Box>
      <AdviceFootnote />
    </>
  );
}
