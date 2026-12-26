import { useNavigate } from "react-router-dom";
import { Box, Button, Typography } from "@mui/material";
import { COLORS } from "../theme";

export default function NotFound() {
  const navigate = useNavigate();
  return (
    <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center", background: COLORS.bg, px: 2 }}>
      <Box className="cs-fade" sx={{ textAlign: "center" }}>
        <Typography fontSize={44} fontWeight={600} color={COLORS.muted} lineHeight={1}>
          404
        </Typography>
        <Typography component="h1" fontSize={20} fontWeight={600} color={COLORS.ink} mt={2}>
          This page doesn't exist
        </Typography>
        <Typography fontSize={14} color={COLORS.muted} mt={1} mb={3}>
          The link may be old, or the address mistyped.
        </Typography>
        <Button variant="contained" onClick={() => navigate("/home")}>
          Back to overview
        </Button>
      </Box>
    </Box>
  );
}
