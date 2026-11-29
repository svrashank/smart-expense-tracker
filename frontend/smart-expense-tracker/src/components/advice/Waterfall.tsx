import { Box, Tooltip, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import type { MoneyMove } from "../../api/types";
import { useEntered } from "../../hooks/useEntered";
import { formatINR } from "../../lib/format";
import { DURATION, transition } from "../../lib/motion";
import { COLORS, FONT_MONO } from "../../theme";

// Steps are ordered, so they share one hue from dark (do first) to light.
const STEP_ALPHA = [1, 0.72, 0.5, 0.34, 0.22];

const stepColor = (step: number) => alpha(COLORS.accent, STEP_ALPHA[Math.min(Math.max(step, 1), STEP_ALPHA.length) - 1]);

const inr = (n: number) => formatINR(Math.round(n));

interface Segment {
  key: string;
  amount: number;
  color: string;
  step: number | null; // null = the unallocated rest
  tip: string;
}

// The surplus split into one segment per move (DESIGN.md §4.10 feature 1). Widths are
// proportional to each move's share of the surplus; whatever is left unallocated is a
// neutral segment at the end. Step numbers sit under the segments, so colour is never
// the only cue. The bar wipes in from the left on mount.
export default function Waterfall({ moves, surplus }: { moves: MoneyMove[]; surplus: number }) {
  const entered = useEntered();
  const allocated = moves.reduce((n, m) => n + Math.max(0, m.amount), 0);
  const total = Math.max(surplus, allocated);
  if (total <= 0) return null;

  const segments: Segment[] = moves
    .filter((m) => m.amount > 0)
    .map((m) => ({ key: `${m.step}-${m.kind}`, amount: m.amount, color: stepColor(m.step), step: m.step, tip: `${m.step}. ${m.title}: ${inr(m.amount)}` }));
  const rest = total - allocated;
  if (rest >= 1) segments.push({ key: "rest", amount: rest, color: COLORS.border, step: null, tip: `Not given a job yet: ${inr(rest)}` });

  const label = `How ${inr(total)} is split: ${segments.map((s) => s.tip).join("; ")}.`;

  return (
    <Box
      role="img"
      aria-label={label}
      sx={{
        display: "flex",
        gap: "2px",
        clipPath: entered ? "inset(0 0 0 0)" : "inset(0 100% 0 0)",
        transition: transition("clip-path", DURATION.slow),
      }}
    >
      {segments.map((s, i) => (
        <Tooltip key={s.key} title={s.tip} placement="top">
          <Box sx={{ flex: `${s.amount} 1 0px`, minWidth: 10, cursor: "default", transition: transition("flex-grow", DURATION.slow) }}>
            <Box
              sx={{
                height: 10,
                background: s.color,
                borderTopLeftRadius: i === 0 ? "4px" : 0,
                borderBottomLeftRadius: i === 0 ? "4px" : 0,
                borderTopRightRadius: i === segments.length - 1 ? "4px" : 0,
                borderBottomRightRadius: i === segments.length - 1 ? "4px" : 0,
              }}
            />
            <Typography aria-hidden fontFamily={FONT_MONO} fontSize={11} color={COLORS.muted} textAlign="center" mt={0.5} lineHeight={1.2}>
              {s.step ?? " "}
            </Typography>
          </Box>
        </Tooltip>
      ))}
    </Box>
  );
}
