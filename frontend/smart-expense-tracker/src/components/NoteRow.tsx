import { type ReactNode } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Box, IconButton, Typography } from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import type { SvgIconComponent } from "@mui/icons-material";
import { COLORS } from "../theme";
import { visuallyHidden } from "./styles";

// One thing worth knowing: what it is, the numbers behind it, and where to look. Used
// for insights and unusual charges. Each row has a rule above it, so a list stays
// evenly ruled when one folds away.
export default function NoteRow({
  icon: Icon,
  color,
  kind,
  title,
  body,
  action,
  onDismiss,
}: {
  icon: SvgIconComponent;
  color: string;
  kind: string; // what the icon says, for screen readers
  title: string;
  body?: ReactNode;
  action?: { label: string; to: string } | null;
  onDismiss?: () => void;
}) {
  return (
    <Box
      component="article"
      sx={{ display: "flex", alignItems: "flex-start", gap: 1.25, borderTop: `1px solid ${COLORS.border}`, py: 1.75 }}
    >
      <Icon aria-hidden sx={{ fontSize: 18, color, mt: "1.5px", flexShrink: 0 }} />
      <Box minWidth={0} flex={1}>
        <Typography component="h3" fontSize={14} fontWeight={600} color={COLORS.ink}>
          <span style={visuallyHidden}>{kind}: </span>
          {title}
        </Typography>
        {body && (
          <Typography fontSize={14} color={COLORS.muted} mt={0.25}>
            {body}
          </Typography>
        )}
        {action && (
          <Typography component={RouterLink} to={action.to} fontSize={13} fontWeight={600} sx={{ display: "inline-block", mt: 0.5, py: 0.25 }}>
            {action.label}
          </Typography>
        )}
      </Box>
      {onDismiss && (
        <IconButton
          size="small"
          aria-label={`Hide "${title}"`}
          onClick={onDismiss}
          sx={{ color: COLORS.muted, mt: -0.5, mr: -0.75, "&:hover": { color: COLORS.ink } }}
        >
          <CloseRoundedIcon sx={{ fontSize: 18 }} />
        </IconButton>
      )}
    </Box>
  );
}
