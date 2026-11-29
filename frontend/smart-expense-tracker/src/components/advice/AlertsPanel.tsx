import { useState } from "react";
import { Box, Button, Collapse } from "@mui/material";
import Panel from "../Panel";
import AlertCard from "./AlertCard";
import { useAlertDismiss } from "./AlertDismiss";
import { TransitionGroup } from "../motion";
import { listAlerts } from "../../api";
import { useApi } from "../../hooks/useApi";

const LIMIT = 3;

// Overview "Check these charges" panel (DESIGN.md §4.10 feature 6). It renders
// nothing while it first loads, on an error, or when there are no alerts, so it is
// never an empty card. Dismissing the last card collapses the whole panel away.
export default function AlertsPanel() {
  const alerts = useApi(listAlerts, []);
  const { hidden, dismiss } = useAlertDismiss();
  const [expanded, setExpanded] = useState(false);

  if (!alerts.data || alerts.data.length === 0) return null;

  const visible = alerts.data.filter((a) => !hidden.has(a.id));
  const extra = Math.max(0, visible.length - LIMIT);
  const shown = extra > 0 && !expanded ? visible.slice(0, LIMIT) : visible;

  return (
    <Collapse in={visible.length > 0} appear={false} unmountOnExit>
      <Panel title={<span style={{ fontVariantNumeric: "tabular-nums" }}>Check these charges ({visible.length})</span>}>
        {/* Each card carries its own bottom gap, so it collapses with the card. */}
        <Box sx={{ mb: extra === 0 ? -1.25 : 0 }}>
          <TransitionGroup component={null}>
            {shown.map((alert) => (
              <Collapse key={alert.id}>
                <Box pb={1.25}>
                  <AlertCard alert={alert} onDismiss={() => dismiss(alert)} />
                </Box>
              </Collapse>
            ))}
          </TransitionGroup>
          {extra > 0 && (
            <Button size="small" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded} sx={{ px: 0, minWidth: 0, minHeight: 40 }}>
              {expanded ? "Show fewer" : `+${extra} more`}
            </Button>
          )}
        </Box>
      </Panel>
    </Collapse>
  );
}
