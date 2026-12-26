import { type ReactNode } from "react";
import { Box, Typography } from "@mui/material";
import TableChartOutlinedIcon from "@mui/icons-material/TableChartOutlined";
import ShowChartOutlinedIcon from "@mui/icons-material/ShowChartOutlined";
import type { ImportSource } from "../../api/types";
import { COLORS } from "../../theme";
import { cardHoverSx } from "../styles";
import { SOURCE_BLURBS, formatList, monogram } from "./labels";

// Two-letter square standing in for a bank or app logo. Generic files get a table
// icon, investment imports in History a chart icon.
export function SourceMonogram({ source, size = 40, icon }: { source: Pick<ImportSource, "id" | "name" | "kind">; size?: number; icon?: "chart" }) {
  const glyph: ReactNode =
    icon === "chart" ? <ShowChartOutlinedIcon /> : source.kind === "generic" && source.id === "generic_csv" ? <TableChartOutlinedIcon /> : monogram(source);
  return (
    <Box
      aria-hidden
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: 1,
        background: COLORS.bg,
        border: `1px solid ${COLORS.border}`,
        display: "grid",
        placeItems: "center",
        fontWeight: 600,
        fontSize: size < 36 ? 12 : size < 44 ? 14 : 16,
        color: COLORS.ink,
        "& svg": { fontSize: size / 2 },
      }}
    >
      {glyph}
    </Box>
  );
}

export default function SourceTile({ source, onClick }: { source: ImportSource; onClick: () => void }) {
  const blurb = source.owner === "user" ? "Your saved template" : SOURCE_BLURBS[source.id];
  return (
    <Box
      component="button"
      type="button"
      onClick={onClick}
      sx={{
        display: "flex",
        flexDirection: { xs: "column", sm: "row" },
        alignItems: { xs: "flex-start", sm: "center" },
        gap: { xs: 1.25, sm: 1.75 },
        width: "100%",
        minHeight: { xs: 0, sm: 76 },
        p: 2,
        textAlign: "left",
        background: COLORS.surface,
        border: `1px solid ${COLORS.border}`,
        borderRadius: "6px",
        ...cardHoverSx,
      }}
    >
      <SourceMonogram source={source} />
      <Box minWidth={0}>
        <Typography fontSize={14} fontWeight={600} color={COLORS.ink} lineHeight={1.3}>
          {source.name}
        </Typography>
        <Typography fontSize={12} color={COLORS.muted} mt={0.25}>
          {formatList(source.formats)}
        </Typography>
        {blurb && (
          <Typography fontSize={13} color={COLORS.muted} mt={0.5} lineHeight={1.35}>
            {blurb}
          </Typography>
        )}
      </Box>
    </Box>
  );
}
