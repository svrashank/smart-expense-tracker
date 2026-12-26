import { type ReactNode } from "react";
import { Box, Card, Typography } from "@mui/material";
import { COLORS } from "../theme";
import { cardSx } from "./styles";

export default function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: COLORS.bg,
        px: 2,
        py: 6,
      }}
    >
      <Box className="cs-fade" sx={{ width: "100%", maxWidth: 400 }}>
        <Typography align="center" fontWeight={600} fontSize={20} color={COLORS.ink} letterSpacing="-0.01em" mb={4}>
          Centsible
        </Typography>
        <Card sx={{ ...cardSx, p: { xs: 3, sm: 4 } }}>
          <Typography component="h1" fontWeight={600} fontSize={20} color={COLORS.ink} letterSpacing="-0.01em" mb={0.5}>
            {title}
          </Typography>
          <Typography fontSize={14} color={COLORS.muted} mb={3.5}>
            {subtitle}
          </Typography>
          {children}
        </Card>
      </Box>
    </Box>
  );
}
