import { type ReactNode } from "react";
import { Box, Card, Stack, Typography, type SxProps, type Theme } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import { cardSx } from "./styles";
import { COLORS } from "../theme";

// The standard panel. `link` puts a link to another page in the header.
export default function Panel({
  title,
  subtitle,
  action,
  link,
  children,
  sx,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  link?: { label: string; to: string };
  children: ReactNode;
  sx?: SxProps<Theme>;
}) {
  const hasHeader = title || action || link;
  return (
    <Card sx={[cardSx, { minWidth: 0 }, ...(Array.isArray(sx) ? sx : [sx])]}>
      {hasHeader && (
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={2} mb={2}>
          <Box minWidth={0}>
            {title && (
              <Typography component="h2" fontSize={16} fontWeight={600} color={COLORS.ink}>
                {title}
              </Typography>
            )}
            {subtitle && (
              <Typography fontSize={13} color={COLORS.muted}>
                {subtitle}
              </Typography>
            )}
          </Box>
          {action}
          {link && (
            <Typography
              component={RouterLink}
              to={link.to}
              fontSize={13}
              fontWeight={600}
              // A 40px-tall tap target; the negative margins keep the text where it was.
              sx={{ minHeight: 40, display: "inline-flex", alignItems: "center", px: 1, mx: -1, my: -1, whiteSpace: "nowrap" }}
            >
              {link.label}
            </Typography>
          )}
        </Stack>
      )}
      {children}
    </Card>
  );
}
