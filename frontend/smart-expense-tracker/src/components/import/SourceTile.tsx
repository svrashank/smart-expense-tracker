import { type ReactNode } from "react";
import { Box, Typography } from "@mui/material";
import TableChartOutlinedIcon from "@mui/icons-material/TableChartOutlined";
import ShowChartOutlinedIcon from "@mui/icons-material/ShowChartOutlined";
import type { ImportSource } from "../../api/types";
import { COLORS, FONT_MONO, FONT_SERIF } from "../../theme";
import { DURATION, transition } from "../../lib/motion";
import { cardHoverSx } from "../styles";
import { SOURCE_BLURBS, formatList, monogram } from "./labels";

// Two-letter square standing in for a bank or app logo. Generic files get a table
// icon, investment imports in History a chart icon.
export function SourceMonogram({ source, size = 40, icon }: { source: Pick<ImportSource, "id" | "name" | "kind">; size?: number; icon?: "chart" }) {
  const glyph: ReactNode =
    icon === "chart" ? (
      <ShowChartOutlinedIcon sx={{ fontSize: size * 0.5 }} />
    ) : source.kind === "generic" && source.id === "generic_csv" ? (
      <TableChartOutlinedIcon sx={{ fontSize: size * 0.48 }} />
    ) : (
      monogram(source)
    );
  return (
    <Box
      aria-hidden
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: "4px",
        background: COLORS.bg,
        border: `1px solid ${COLORS.border}`,
        display: "grid",
        placeItems: "center",
        fontFamily: FONT_SERIF,
        fontWeight: 600,
        fontSize: size * 0.36,
        letterSpacing: "0.02em",
        color: COLORS.ink,
      }}
    >
      {glyph}
    </Box>
  );
}

export default function SourceTile({ source, highlighted, onClick }: { source: ImportSource; highlighted?: boolean; onClick: () => void }) {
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
        fontFamily: "inherit",
        background: highlighted ? COLORS.accentSoft : COLORS.surface,
        border: `1px solid ${highlighted ? COLORS.accent : COLORS.border}`,
        borderRadius: "6px",
        ...cardHoverSx,
        // The ?kind=investment highlight fades back over a base duration.
        transition: `${transition("border-color", DURATION.instant)}, ${transition("background-color", DURATION.slow)}`,
        ...(highlighted && { "&:hover": { borderColor: COLORS.accent } }),
      }}
    >
      <SourceMonogram source={source} />
      <Box minWidth={0}>
        <Typography fontSize={14.5} fontWeight={600} color={COLORS.ink} lineHeight={1.3}>
          {source.name}
        </Typography>
        <Typography fontFamily={FONT_MONO} fontSize={11.5} color={COLORS.muted} mt={0.25} letterSpacing="0.02em">
          {formatList(source.formats)}
        </Typography>
        {blurb && (
          <Typography fontSize={12.5} color={COLORS.muted} mt={0.5} lineHeight={1.35}>
            {blurb}
          </Typography>
        )}
      </Box>
    </Box>
  );
}
