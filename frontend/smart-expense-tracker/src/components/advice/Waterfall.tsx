import { Box, Tooltip, Typography } from "@mui/material";
import type { MoneyMove } from "../../api/types";
import { useDrawIn } from "../../hooks/useDrawIn";
import { useEntered } from "../../hooks/useEntered";
import { formatRupees } from "../../lib/format";
import { DURATION, transition } from "../../lib/motion";
import { COLORS, tint } from "../../theme";

// Steps are ordered, so they share one colour from dark (do first) to light.
const STEP_AMOUNT = [1, 0.72, 0.5, 0.34, 0.22];

const stepColor = (step: number) => tint(COLORS.ink, STEP_AMOUNT[Math.min(Math.max(step, 1), STEP_AMOUNT.length) - 1]);

interface Segment {
  key: string;
  amount: number;
  color: string | null; // null = the part without a job, drawn as an outline
  step: number | null;
  tip: string;
}

// The surplus split into one segment per move (DESIGN.md §4.10 feature 1). Widths are
// each move's share of the surplus; whatever has no job yet is an outline at the end.
// Step numbers sit under the segments, so colour is never the only cue. It wipes in
// from the left the first time its page is opened.
export default function Waterfall({ moves, surplus }: { moves: MoneyMove[]; surplus: number }) {
  const entered = useEntered(useDrawIn());
  const allocated = moves.reduce((n, m) => n + Math.max(0, m.amount), 0);
  const total = Math.max(surplus, allocated);
  if (total <= 0) return null;

  const segments: Segment[] = moves
    .filter((m) => m.amount > 0)
    .map((m) => ({ key: `${m.step}-${m.kind}`, amount: m.amount, color: stepColor(m.step), step: m.step, tip: `${m.step}. ${m.title}: ${formatRupees(m.amount)}` }));
  const rest = total - allocated;
  if (rest >= 1) segments.push({ key: "rest", amount: rest, color: null, step: null, tip: `Not given a job yet: ${formatRupees(rest)}` });

  const label = `How ${formatRupees(total)} is split: ${segments.map((s) => s.tip).join("; ")}.`;
  const last = segments.length - 1;

  return (
    <Box
      role="img"
      aria-label={label}
      sx={{
        display: "flex",
        gap: "2px",
        clipPath: entered ? "inset(0 0 0 0)" : "inset(0 100% 0 0)",
        transition: transition("clip-path", DURATION.settle),
      }}
    >
      {segments.map((s, i) => (
        <Tooltip key={s.key} title={s.tip} placement="top">
          <Box sx={{ flex: `${s.amount} 1 0px`, minWidth: 10, cursor: "default", transition: transition("flex-grow", DURATION.settle) }}>
            <Box
              sx={{
                height: 10,
                background: s.color ?? "transparent",
                boxShadow: s.color ? "none" : `inset 0 0 0 1px ${COLORS.faint}`,
                borderRadius: `${i === 0 ? 4 : 0}px ${i === last ? 4 : 0}px ${i === last ? 4 : 0}px ${i === 0 ? 4 : 0}px`,
              }}
            />
            <Typography aria-hidden fontSize={12} color={COLORS.muted} textAlign="center" mt={0.5} lineHeight={1.2}>
              {s.step ?? " "}
            </Typography>
          </Box>
        </Tooltip>
      ))}
    </Box>
  );
}
