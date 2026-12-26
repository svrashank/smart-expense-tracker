import { type ReactNode } from "react";
import { Box, Stack, Typography } from "@mui/material";
import ArrowUpwardRoundedIcon from "@mui/icons-material/ArrowUpwardRounded";
import ArrowDownwardRoundedIcon from "@mui/icons-material/ArrowDownwardRounded";
import { COLORS } from "../theme";
import { formatPct } from "../lib/format";
import AnimatedNumber from "./motion/AnimatedNumber";

// Signed % change. Colour comes from whether the move is good, not its direction:
// expenses going up is bad, income going up is good.
export function Delta({ value, goodWhen = "up", period }: { value: number | null; goodWhen?: "up" | "down"; period?: string }) {
  if (value === null) return null;
  const up = value >= 0;
  const good = up === (goodWhen === "up");
  const color = value === 0 ? COLORS.muted : good ? COLORS.positive : COLORS.negative;
  const Icon = up ? ArrowUpwardRoundedIcon : ArrowDownwardRoundedIcon;
  return (
    <Stack direction="row" alignItems="center" gap={0.25} sx={{ color }} title={period ? `vs ${period}` : undefined}>
      <Icon sx={{ fontSize: 14 }} />
      <Typography fontSize={13} fontWeight={600}>
        {formatPct(Math.abs(value))}
      </Typography>
      {period && (
        <Typography fontSize={13} color={COLORS.muted} ml={0.5}>
          vs {period}
        </Typography>
      )}
    </Stack>
  );
}

// A labelled headline number. Pass a number plus `format` and it rolls to its new
// value when it changes:
//   <Stat label="Spent" value={total} format={formatRupees} />
// `hero` is the one figure a page adds up to, so it gets the ledger's double rule.
export default function Stat({
  label,
  value,
  format,
  delta,
  caption,
  size = "md",
  valueColor = COLORS.ink,
}: {
  label: ReactNode;
  value: ReactNode;
  format?: (n: number) => string;
  delta?: ReactNode;
  caption?: ReactNode;
  size?: "hero" | "md";
  valueColor?: string;
}) {
  const hero = size === "hero";
  return (
    <Box minWidth={0}>
      <Typography fontSize={13} fontWeight={500} color={COLORS.muted}>
        {label}
      </Typography>
      <Stack direction={{ xs: "column", sm: "row" }} alignItems={{ xs: "flex-start", sm: "baseline" }} columnGap={1.5} rowGap={0.5} mt={0.5} flexWrap="wrap">
        <Typography
          component="div"
          fontWeight={600}
          fontSize={hero ? 44 : 20}
          lineHeight={hero ? 1.15 : 1.2}
          color={valueColor}
          sx={{ letterSpacing: hero ? "-0.02em" : "-0.01em", ...(hero && { borderBottom: `4px double ${COLORS.ink}`, pb: 0.5, pr: 0.5 }) }}
        >
          {format && typeof value === "number" ? <AnimatedNumber value={value} format={format} /> : value}
        </Typography>
        {delta}
      </Stack>
      {caption && (
        <Typography component="div" fontSize={13} color={COLORS.muted} mt={hero ? 1.25 : 0.5}>
          {caption}
        </Typography>
      )}
    </Box>
  );
}
