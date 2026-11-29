import { Box, Tooltip, Typography } from "@mui/material";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import type { TransactionAlert } from "../../api/types";
import { COLORS } from "../../theme";

// The small warning icon after a flagged transaction's description. The tooltip
// says why it was flagged; "Looks fine" in the row menu clears it.
export default function AlertMarker({ alert }: { alert: TransactionAlert }) {
  return (
    <Tooltip
      enterTouchDelay={0}
      title={
        <Box py={0.25}>
          <Typography fontSize={12.5} fontWeight={600} lineHeight={1.4}>
            {alert.title}
          </Typography>
          <Typography fontSize={12} lineHeight={1.45} mt={0.25} sx={{ opacity: 0.85 }}>
            {alert.body}
          </Typography>
        </Box>
      }
    >
      <ErrorOutlineRoundedIcon
        role="img"
        aria-label={`Flagged: ${alert.title}`}
        sx={{ fontSize: 16, color: COLORS.warning, flexShrink: 0 }}
      />
    </Tooltip>
  );
}
