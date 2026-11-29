import { useNavigate } from "react-router-dom";
import { Box, IconButton, Stack, Typography } from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import type { TransactionAlert } from "../../api/types";
import { ALERT_KINDS } from "./alertKinds";
import { DURATION, transition } from "../../lib/motion";
import { COLORS } from "../../theme";

const hiddenText = { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" } as const;

// One unusual-charge alert, styled like InsightCard: a 3px warning stripe, an icon
// for its kind, the title, the numbers behind it, and a link to the rows.
export default function AlertCard({ alert, onDismiss }: { alert: TransactionAlert; onDismiss?: () => void }) {
  const navigate = useNavigate();
  const kind = ALERT_KINDS[alert.kind];
  const Icon = kind.icon;
  return (
    <Box
      component="article"
      sx={{
        position: "relative",
        border: `1px solid ${COLORS.border}`,
        borderLeft: `3px solid ${COLORS.warning}`,
        borderRadius: "4px",
        background: COLORS.surface,
        pl: 1.75,
        pr: onDismiss ? 5.5 : 1.75,
        py: 1.5,
      }}
    >
      <Stack direction="row" gap={1.25} alignItems="flex-start">
        <Icon aria-hidden sx={{ fontSize: 17, color: COLORS.muted, mt: "2px", flexShrink: 0 }} />
        <Box minWidth={0}>
          <Typography component="h3" fontSize={14.5} fontWeight={600} color={COLORS.ink} lineHeight={1.35}>
            <span style={hiddenText}>{kind.label}: </span>
            {alert.title}
          </Typography>
          <Typography fontSize={13.5} color={COLORS.muted} mt={0.5} lineHeight={1.55}>
            {alert.body}
          </Typography>
          {alert.action && (
            <Typography
              component="button"
              onClick={() => navigate(alert.action!.to)}
              fontSize={13}
              fontWeight={600}
              color={COLORS.accent}
              mt={0.75}
              sx={{
                display: "block",
                background: "none",
                border: "none",
                p: 0,
                minHeight: 28,
                cursor: "pointer",
                fontFamily: "inherit",
                textAlign: "left",
                transition: transition("opacity", DURATION.instant),
                "&:hover": { opacity: 0.75 },
                "&:focus-visible": { outline: `2px solid ${COLORS.accent}`, outlineOffset: 2 },
              }}
            >
              {alert.action.label} →
            </Typography>
          )}
        </Box>
      </Stack>
      {onDismiss && (
        <IconButton
          aria-label={`Dismiss "${alert.title}"`}
          onClick={onDismiss}
          sx={{ position: "absolute", top: 2, right: 2, width: 40, height: 40, color: COLORS.faint, "&:hover": { color: COLORS.ink } }}
        >
          <CloseRoundedIcon sx={{ fontSize: 17 }} />
        </IconButton>
      )}
    </Box>
  );
}
