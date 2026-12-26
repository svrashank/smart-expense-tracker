import { useState, type ReactNode } from "react";
import { Box, Button, Collapse } from "@mui/material";
import type { SvgIconComponent } from "@mui/icons-material";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import NoteRow from "../NoteRow";
import { TransitionGroup } from "../motion";
import type { Insight, InsightSeverity } from "../../api/types";
import { COLORS } from "../../theme";

const SEVERITY: Record<InsightSeverity, { icon: SvgIconComponent; color: string; label: string }> = {
  positive: { icon: CheckCircleOutlineRoundedIcon, color: COLORS.positive, label: "Good news" },
  info: { icon: InfoOutlinedIcon, color: COLORS.muted, label: "For your information" },
  warning: { icon: WarningAmberRoundedIcon, color: COLORS.warning, label: "Worth a look" },
  critical: { icon: ErrorOutlineRoundedIcon, color: COLORS.negative, label: "Needs attention" },
};

// Insights as ruled rows. They fold away when hidden and unfold again on Undo.
// `compact` leaves out the explanation (Overview).
export default function InsightList({
  insights,
  hidden,
  onDismiss,
  empty,
  compact = false,
  limit,
}: {
  insights: Insight[];
  hidden?: ReadonlySet<string>;
  onDismiss?: (id: string) => void;
  empty?: ReactNode;
  compact?: boolean;
  limit?: number; // show this many, with a "Show more" toggle for the rest
}) {
  const [expanded, setExpanded] = useState(false);
  const visible = insights.filter((i) => !hidden?.has(i.id));
  const extra = limit ? Math.max(0, visible.length - limit) : 0;
  const shown = extra > 0 && !expanded ? visible.slice(0, limit) : visible;
  return (
    // The rows have their own padding, so the last one doesn't need the panel's too.
    <Box sx={{ mb: visible.length > 0 && extra === 0 ? -1.75 : 0 }}>
      <TransitionGroup component={null}>
        {shown.map((insight) => (
          <Collapse key={insight.id}>
            <NoteRow
              icon={SEVERITY[insight.severity].icon}
              color={SEVERITY[insight.severity].color}
              kind={SEVERITY[insight.severity].label}
              title={insight.title}
              body={compact ? undefined : insight.body}
              action={insight.action}
              onDismiss={onDismiss ? () => onDismiss(insight.id) : undefined}
            />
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
