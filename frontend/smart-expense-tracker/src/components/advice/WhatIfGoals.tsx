import { useEffect, useRef } from "react";
import { Box, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import type { WhatIfResult } from "../../api/types";
import { tableSx } from "../styles";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { monthsBetween, parseDateKey } from "../../lib/format";
import { COLORS } from "../../theme";
import { formatMonthYear, horizonLabel } from "./WhatIfDraft";

// When each active goal gets done on today's path and with the changes.
// DESIGN.md §4.10 feature 4. The `highlightId` row (Goals → Simulate) is tinted
// and scrolled into view once.

type GoalRow = WhatIfResult["goals"][number];

function difference(goal: GoalRow, horizon: number): { text: string; color: string } {
  const { baseline_date: before, scenario_date: after } = goal;
  const within = `Not within ${horizonLabel(horizon)}`;
  if (!after) return { text: within, color: COLORS.muted };
  if (!before) return { text: `Now within ${horizonLabel(horizon)}`, color: COLORS.positive };
  const months = monthsBetween(parseDateKey(after), parseDateKey(before));
  if (months === 0) return { text: "Same month", color: COLORS.muted };
  const n = Math.abs(months);
  return months > 0
    ? { text: `${n} month${n === 1 ? "" : "s"} sooner`, color: COLORS.positive }
    : { text: `${n} month${n === 1 ? "" : "s"} later`, color: COLORS.negative };
}

function DateCell({ date, horizon, className = "num" }: { date: string | null; horizon: number; className?: string }) {
  return (
    <TableCell className={className} sx={date ? undefined : { color: COLORS.muted }}>
      {date ? formatMonthYear(date) : `Not in ${horizonLabel(horizon, true)}`}
    </TableCell>
  );
}

export default function WhatIfGoals({
  goals,
  horizon,
  highlightId,
  showScenario,
}: {
  goals: GoalRow[];
  horizon: number;
  highlightId: number | null;
  showScenario: boolean;
}) {
  const reduced = useReducedMotion();
  const highlightRef = useRef<HTMLTableRowElement | null>(null);
  const scrolled = useRef(false);
  const hasHighlight = goals.some((g) => g.goal_id === highlightId);

  useEffect(() => {
    if (!hasHighlight || scrolled.current || !highlightRef.current) return;
    scrolled.current = true;
    highlightRef.current.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
  }, [hasHighlight, reduced]);

  if (goals.length === 0) {
    return (
      <Typography fontSize={14} color={COLORS.muted}>
        No active goals yet. Add one on the Goals page to see how changes move its date.
      </Typography>
    );
  }

  return (
    <Box sx={{ overflowX: "auto", mx: { xs: -2.5, md: -3 } }}>
      <Table size="small" sx={tableSx}>
        <TableHead>
          <TableRow>
            <TableCell>Goal</TableCell>
            <TableCell className={showScenario ? "num wide" : "num"}>Today's path</TableCell>
            {showScenario && <TableCell className="num">With changes</TableCell>}
            {showScenario && <TableCell sx={{ textAlign: "right" }}>Difference</TableCell>}
          </TableRow>
        </TableHead>
        <TableBody>
          {goals.map((g) => {
            const highlighted = g.goal_id === highlightId;
            const diff = difference(g, horizon);
            return (
              <TableRow
                key={g.goal_id}
                ref={highlighted ? highlightRef : undefined}
                aria-current={highlighted ? "true" : undefined}
                sx={highlighted ? { background: COLORS.bg } : undefined}
              >
                <TableCell sx={{ color: COLORS.ink, fontWeight: highlighted ? 600 : 500 }}>{g.name}</TableCell>
                <DateCell date={g.baseline_date} horizon={horizon} className={showScenario ? "num wide" : "num"} />
                {showScenario && <DateCell date={g.scenario_date} horizon={horizon} />}
                {showScenario && (
                  <TableCell sx={{ color: diff.color, fontWeight: 600, fontSize: 13, textAlign: "right", whiteSpace: "nowrap" }}>
                    {diff.text}
                  </TableCell>
                )}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Box>
  );
}
