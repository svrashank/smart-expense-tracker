import { useId, useMemo, useState } from "react";
import { Box, Skeleton, Stack, Typography } from "@mui/material";
import Load from "../Load";
import Panel from "../Panel";
import { SkeletonChart, SkeletonRows, SkeletonStat } from "../Skeletons";
import AdviceFootnote from "./AdviceFootnote";
import NotEnoughData from "./NotEnoughData";
import ProfileNudge from "./ProfileNudge";
import { HowWeGotThisButton, SnapshotList } from "./SnapshotDetails";
import WhatIfChart from "./WhatIfChart";
import WhatIfCompare from "./WhatIfCompare";
import WhatIfControls from "./WhatIfControls";
import WhatIfGoals from "./WhatIfGoals";
import { DEFAULT_HORIZON, buildChanges, emptyDraft, horizonForGoal } from "./WhatIfDraft";
import { getFinancialProfile, getSnapshot, listCategories, listGoals, runWhatIf } from "../../api";
import type { Category, FinancialSnapshot, Goal, WhatIfRequest } from "../../api/types";
import { combine, useApi } from "../../hooks/useApi";
import { useDebounced } from "../../hooks/useDebounced";
import { categoryColors } from "../../lib/categories";
import { COLORS } from "../../theme";

// Insights → What if (DESIGN.md §4.10 feature 4).

const columns = { display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: "minmax(300px, 1fr) 2fr" }, alignItems: "start" } as const;
const stripSx = { display: "flex", flexWrap: "wrap", columnGap: 5, rowGap: 2.5 } as const;
const sectionSx = { borderTop: `1px solid ${COLORS.border}`, mt: 3, pt: 3 } as const;

function ResultsSkeleton() {
  return (
    <Box>
      <Box sx={stripSx}>
        <SkeletonStat />
        <SkeletonStat />
        <SkeletonStat />
      </Box>
      <Box sx={sectionSx}>
        <SkeletonChart height={260} />
      </Box>
      <Box sx={sectionSx}>
        <SkeletonRows rows={3} />
      </Box>
    </Box>
  );
}

function TabSkeleton() {
  return (
    <Box sx={columns}>
      <Panel title="Change something">
        <Skeleton variant="rounded" width={160} height={40} sx={{ mb: 1.5 }} />
        {[1, 2, 3, 4, 5].map((i) => (
          <Stack key={i} direction="row" alignItems="center" gap={1.5} sx={{ minHeight: 44, borderTop: `1px solid ${COLORS.border}` }}>
            <Skeleton variant="rounded" width={18} height={18} />
            <Skeleton variant="rounded" width={`${40 + ((i * 17) % 30)}%`} height={14} />
          </Stack>
        ))}
      </Panel>
      <Panel>
        <ResultsSkeleton />
      </Panel>
    </Box>
  );
}

function Playground({ snapshot, categories, goals, goalId }: { snapshot: FinancialSnapshot; categories: Category[]; goals: Goal[]; goalId: number | null }) {
  const colors = useMemo(() => categoryColors(categories), [categories]);
  const [draft, setDraft] = useState(emptyDraft);
  // With a goal, look far enough ahead to reach its date.
  const [horizon, setHorizon] = useState(() => {
    const goal = goals.find((g) => g.id === goalId);
    return goal ? horizonForGoal(goal.target_date) : DEFAULT_HORIZON;
  });
  const request = useMemo<WhatIfRequest>(() => ({ changes: buildChanges(draft), horizon_months: horizon }), [draft, horizon]);
  const run = useApi(runWhatIf, [useDebounced(request, 300)]);
  const showScenario = run.shown[0].changes.length > 0;
  const [open, setOpen] = useState(false);
  const detailsId = useId();

  return (
    <Box sx={columns}>
      <Panel title="Change something">
        <WhatIfControls
          draft={draft}
          onChange={setDraft}
          categories={categories}
          colors={colors}
          incomeMonthly={snapshot.income_monthly}
          horizon={horizon}
          onHorizon={setHorizon}
        />
      </Panel>

      <Panel>
        <Load of={run} skeleton={<ResultsSkeleton />}>
          {(result) => (
            <>
              <Box sx={stripSx}>
                <WhatIfCompare result={result} showScenario={showScenario} />
              </Box>
              <Box sx={sectionSx}>
                <WhatIfChart series={result.series} showScenario={showScenario} />
              </Box>
              <Box sx={sectionSx}>
                <Typography component="h3" fontSize={16} fontWeight={600} color={COLORS.ink} mb={1}>
                  Goals
                </Typography>
                <WhatIfGoals goals={result.goals} horizon={result.horizon_months} highlightId={goalId} showScenario={showScenario} />
              </Box>
              <Box sx={{ ...sectionSx, pt: 1, mb: -1 }}>
                <HowWeGotThisButton open={open} onClick={() => setOpen((v) => !v)} controls={detailsId} />
                <SnapshotList open={open} id={detailsId} snapshot={snapshot} assumptions={result.assumptions} />
              </Box>
            </>
          )}
        </Load>
      </Panel>
    </Box>
  );
}

// `goalId` comes from ?goal_id= (Goals → Simulate): it sets how far to look ahead and
// highlights that goal.
export default function WhatIfTab({ goalId }: { goalId: number | null }) {
  const today = new Date();
  const setup = combine({
    snapshot: useApi(getSnapshot, [today.getMonth() + 1, today.getFullYear()]),
    profile: useApi(getFinancialProfile, []),
    categories: useApi(listCategories, []),
    goals: useApi(listGoals, []),
  });

  return (
    <>
      <Load of={setup} skeleton={<TabSkeleton />}>
        {({ snapshot, profile, categories, goals }) =>
          snapshot.months_of_data < 3 ? (
            <Panel>
              <NotEnoughData />
            </Panel>
          ) : (
            <Stack spacing={3} useFlexGap>
              {profile.updated_at === null && <ProfileNudge />}
              <Playground snapshot={snapshot} categories={categories} goals={goals} goalId={goalId} />
            </Stack>
          )
        }
      </Load>
      <AdviceFootnote />
    </>
  );
}
