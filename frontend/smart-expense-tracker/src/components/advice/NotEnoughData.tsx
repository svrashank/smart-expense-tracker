import { useNavigate } from "react-router-dom";
import { Button, Stack, Typography } from "@mui/material";
import InsightsOutlinedIcon from "@mui/icons-material/InsightsOutlined";
import FileUploadOutlinedIcon from "@mui/icons-material/FileUploadOutlined";
import EmptyState from "../EmptyState";
import { COLORS } from "../../theme";

// Shown instead of advice when there are fewer than 3 months of data (DESIGN.md §4.10).
export default function NotEnoughData({ compact = false }: { compact?: boolean }) {
  const navigate = useNavigate();
  const action = (
    <Button variant="outlined" size="small" startIcon={<FileUploadOutlinedIcon />} onClick={() => navigate("/import")}>
      Import a statement
    </Button>
  );
  if (compact) {
    return (
      <Stack direction={{ xs: "column", sm: "row" }} alignItems={{ sm: "center" }} justifyContent="space-between" gap={1.5}>
        <Typography fontSize={13.5} color={COLORS.muted}>
          Import at least 3 months of transactions to see this.
        </Typography>
        {action}
      </Stack>
    );
  }
  return (
    <EmptyState
      icon={<InsightsOutlinedIcon />}
      title="Not enough data yet"
      body="Import at least 3 months of transactions to see this. Advice built on less would be a guess."
      action={action}
    />
  );
}
