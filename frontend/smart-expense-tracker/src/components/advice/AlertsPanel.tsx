import { useState } from "react";
import { Box, Button, Collapse } from "@mui/material";
import Panel from "../Panel";
import NoteRow from "../NoteRow";
import { ALERT_KINDS } from "./alertKinds";
import { TransitionGroup } from "../motion";
import { dismissAlert, listAlerts, restoreAlert } from "../../api";
import { useApi } from "../../hooks/useApi";
import { useDismiss } from "../../hooks/useDismiss";
import { COLORS } from "../../theme";

const LIMIT = 3;

// Overview's "Check these charges" (DESIGN.md §4.10 feature 6). It renders nothing
// while it first loads, on an error, or when there are no alerts, so it is never an
// empty card. Dismissing the last one folds the whole panel away.
export default function AlertsPanel() {
  const alerts = useApi(listAlerts, []);
  const { hidden, dismiss } = useDismiss(dismissAlert, restoreAlert);
  const [expanded, setExpanded] = useState(false);

  if (!alerts.data) return null;

  const visible = alerts.data.filter((a) => !hidden.has(a.id));
  const extra = Math.max(0, visible.length - LIMIT);
  const shown = extra > 0 && !expanded ? visible.slice(0, LIMIT) : visible;

  return (
    <Collapse in={visible.length > 0} appear={false} unmountOnExit>
      <Panel title={`Check these charges (${visible.length})`}>
        {/* The rows have their own padding, so the last one doesn't need the panel's too. */}
        <Box sx={{ mb: extra === 0 ? -1.75 : 0 }}>
          <TransitionGroup component={null}>
            {shown.map((alert) => (
              <Collapse key={alert.id}>
                <NoteRow
                  icon={ALERT_KINDS[alert.kind].icon}
                  color={COLORS.warning}
                  kind={ALERT_KINDS[alert.kind].label}
                  title={alert.title}
                  body={alert.body}
                  action={alert.action}
                  onDismiss={() => dismiss(alert.id)}
                />
              </Collapse>
            ))}
          </TransitionGroup>
          {extra > 0 && (
            <Button size="small" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded} sx={{ px: 0, minWidth: 0 }}>
              {expanded ? "Show fewer" : `Show ${extra} more`}
            </Button>
          )}
        </Box>
      </Panel>
    </Collapse>
  );
}
