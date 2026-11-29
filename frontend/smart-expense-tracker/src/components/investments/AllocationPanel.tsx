import { Box, Button, Stack, Typography } from "@mui/material";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import Panel from "../Panel";
import CategoryDot from "../CategoryDot";
import { SegmentBar } from "../insights/bars";
import { byAssetClass, type HoldingRow } from "./figures";
import type { AllocationTarget } from "../../api/types";
import { formatINR } from "../../lib/format";
import { COLORS, FONT_MONO } from "../../theme";

const DRIFT_LIMIT = 5; // points either way before drift is worth calling out

function driftText(drift: number) {
  const pts = Math.round(drift);
  if (pts === 0) return "On target";
  return `${pts > 0 ? "+" : "−"}${Math.abs(pts)} pt${Math.abs(pts) === 1 ? "" : "s"}`;
}

const cols = {
  display: "grid",
  alignItems: "center",
  columnGap: 2,
  gridTemplateColumns: { xs: "minmax(0, 1fr) 44px 92px 64px", sm: "minmax(0, 1fr) 56px 56px 110px 80px" },
  "& .target": { display: { xs: "none", sm: "block" } },
  "& .r": { textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" },
};

// Actual mix by asset class against the user's target, with the drift per class.
export default function AllocationPanel({
  rows,
  target,
  onEditTarget,
}: {
  rows: HoldingRow[];
  target: AllocationTarget | undefined;
  onEditTarget: () => void;
}) {
  const classes = byAssetClass(rows).filter((c) => c.value > 0 || (target?.[c.type] ?? 0) > 0);

  return (
    <Panel
      title="Asset allocation"
      subtitle="What your money behaves like, against the mix you're aiming for."
      action={
        <Button size="small" variant="outlined" startIcon={<TuneRoundedIcon />} onClick={onEditTarget} sx={{ flexShrink: 0 }}>
          Edit target
        </Button>
      }
    >
      <Box sx={{ display: "grid", gridTemplateColumns: "52px minmax(0, 1fr)", alignItems: "center", rowGap: 1.25, mb: 3 }}>
        <Typography fontSize={12} color={COLORS.muted}>
          Now
        </Typography>
        <SegmentBar
          height={14}
          segments={classes.map((c) => ({ key: c.type, share: c.pct, color: c.color, label: `${c.label}: ${Math.round(c.pct)}%` }))}
          label={`Now: ${classes.map((c) => `${c.label} ${Math.round(c.pct)}%`).join(", ")}`}
        />
        <Typography fontSize={12} color={COLORS.muted}>
          Target
        </Typography>
        {target && (
          <Box sx={{ opacity: 0.5 }}>
            <SegmentBar
              height={6}
              segments={classes.map((c) => ({ key: c.type, share: target[c.type], color: c.color, label: `${c.label} target: ${target[c.type]}%` }))}
              label={`Target: ${classes.map((c) => `${c.label} ${target[c.type]}%`).join(", ")}`}
            />
          </Box>
        )}
      </Box>

      <Box sx={{ ...cols, pb: 1, borderBottom: `1px solid ${COLORS.border}` }}>
        {["Asset class", "Now", "Target", "Value", "Drift"].map((h, i) => (
          <Typography key={h} fontSize={12.5} color={COLORS.muted} className={[i > 0 ? "r" : "", h === "Target" ? "target" : ""].join(" ")}>
            {h}
          </Typography>
        ))}
      </Box>
      {classes.map((c) => {
        const goal = target?.[c.type] ?? 0;
        const drift = c.pct - goal;
        const off = Math.abs(drift) > DRIFT_LIMIT;
        return (
          <Box key={c.type} sx={{ ...cols, py: 1.25, borderBottom: `1px solid ${COLORS.border}`, "&:last-of-type": { borderBottom: "none", pb: 0 } }}>
            <Stack direction="row" alignItems="center" gap={1.25} minWidth={0}>
              <CategoryDot color={c.color} size={8} />
              <Typography fontSize={14} fontWeight={600} color={COLORS.ink} noWrap>
                {c.label}
              </Typography>
            </Stack>
            <Typography className="r" fontFamily={FONT_MONO} fontSize={13.5} fontWeight={600} color={COLORS.ink}>
              {Math.round(c.pct)}%
            </Typography>
            <Typography className="r target" fontFamily={FONT_MONO} fontSize={13.5} color={COLORS.muted}>
              {target ? `${goal}%` : "—"}
            </Typography>
            <Typography className="r" fontFamily={FONT_MONO} fontSize={13.5} color={COLORS.ink}>
              {formatINR(Math.round(c.value))}
            </Typography>
            <Typography className="r" fontSize={13} fontWeight={off ? 600 : 400} color={off ? COLORS.warning : COLORS.muted}>
              {target ? driftText(drift) : "—"}
            </Typography>
          </Box>
        );
      })}
    </Panel>
  );
}
