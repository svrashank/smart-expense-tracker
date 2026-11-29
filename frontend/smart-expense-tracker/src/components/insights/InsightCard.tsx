import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Box, Button, Collapse, IconButton, Typography } from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { TransitionGroup } from "../motion";
import type { Insight, InsightSeverity } from "../../api/types";
import { DURATION, transition } from "../../lib/motion";
import { COLORS } from "../../theme";

const SEVERITY: Record<InsightSeverity, { stripe: string; label: string }> = {
  positive: { stripe: COLORS.accent, label: "Good news" },
  info: { stripe: COLORS.ink, label: "For your information" },
  warning: { stripe: COLORS.warning, label: "Worth a look" },
  critical: { stripe: COLORS.negative, label: "Needs attention" },
};

const hiddenText = { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" } as const;

// One insight: a 3px stripe in the severity colour, the headline, the numbers
// behind it, and a link to the data. `compact` drops the body (Overview panel).
export function InsightCard({ insight, onDismiss, compact = false }: { insight: Insight; onDismiss?: () => void; compact?: boolean }) {
  const navigate = useNavigate();
  const severity = SEVERITY[insight.severity];
  return (
    <Box
      component="article"
      sx={{
        position: "relative",
        border: `1px solid ${COLORS.border}`,
        borderLeft: `3px solid ${severity.stripe}`,
        borderRadius: "4px",
        background: COLORS.surface,
        pl: compact ? 1.5 : 2,
        pr: onDismiss ? 5 : compact ? 1.5 : 2,
        py: compact ? 1.25 : 1.75,
      }}
    >
      <Typography component="h3" fontSize={compact ? 14 : 15} fontWeight={600} color={COLORS.ink} lineHeight={1.35}>
        <span style={hiddenText}>{severity.label}: </span>
        {insight.title}
      </Typography>
      {!compact && (
        <Typography fontSize={13.5} color={COLORS.muted} mt={0.5} lineHeight={1.55}>
          {insight.body}
        </Typography>
      )}
      {insight.action && (
        <Typography
          component="button"
          onClick={() => navigate(insight.action!.to)}
          fontSize={compact ? 12.5 : 13}
          fontWeight={600}
          color={COLORS.accent}
          mt={compact ? 0.5 : 1}
          sx={{
            display: "block",
            background: "none",
            border: "none",
            p: 0,
            cursor: "pointer",
            fontFamily: "inherit",
            textAlign: "left",
            transition: transition("opacity", DURATION.instant),
            "&:hover": { opacity: 0.75 },
          }}
        >
          {insight.action.label} →
        </Typography>
      )}
      {onDismiss && (
        <IconButton
          size="small"
          aria-label={`Hide "${insight.title}"`}
          onClick={onDismiss}
          sx={{ position: "absolute", top: 6, right: 6, color: COLORS.faint, "&:hover": { color: COLORS.ink } }}
        >
          <CloseRoundedIcon sx={{ fontSize: 17 }} />
        </IconButton>
      )}
    </Box>
  );
}

// A list of cards whose items collapse away when dismissed and slide back on Undo.
export function InsightList({
  insights,
  hidden,
  onDismiss,
  empty,
  compact = false,
  limit,
}: {
  insights: Insight[];
  hidden?: ReadonlySet<string>;
  onDismiss?: (insight: Insight) => void;
  empty?: ReactNode;
  compact?: boolean;
  limit?: number; // show this many, with a "Show more" toggle for the rest
}) {
  const [expanded, setExpanded] = useState(false);
  const visible = insights.filter((i) => !hidden?.has(i.id));
  const extra = limit ? Math.max(0, visible.length - limit) : 0;
  const shown = extra > 0 && !expanded ? visible.slice(0, limit) : visible;
  // Each card carries its own bottom gap (so it collapses with the card); pull the
  // last one back so the panel's padding stays even.
  return (
    <Box sx={{ mb: visible.length > 0 && extra === 0 ? (compact ? -1 : -1.5) : 0 }}>
      <TransitionGroup component={null}>
        {shown.map((insight) => (
          <Collapse key={insight.id}>
            <Box pb={compact ? 1 : 1.5}>
              <InsightCard insight={insight} compact={compact} onDismiss={onDismiss ? () => onDismiss(insight) : undefined} />
            </Box>
          </Collapse>
        ))}
      </TransitionGroup>
      {extra > 0 && (
        <Button size="small" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded} sx={{ px: 0, minWidth: 0 }}>
          {expanded ? "Show fewer" : `Show ${extra} more`}
        </Button>
      )}
      {empty && <Collapse in={visible.length === 0}>{empty}</Collapse>}
    </Box>
  );
}
