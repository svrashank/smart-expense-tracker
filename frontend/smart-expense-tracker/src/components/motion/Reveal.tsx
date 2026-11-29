import { type ElementType, type ReactNode } from "react";
import { Box, type SxProps, type Theme } from "@mui/material";
import { staggerDelay } from "../../lib/motion";

// Fades and lifts its content in on mount. Give siblings increasing `index`
// values so they arrive in reading order (45ms apart, capped). Use it for a
// page's top-level blocks, not for every row of a list.
export default function Reveal({
  index = 0,
  component = "div",
  sx,
  children,
}: {
  index?: number;
  component?: ElementType;
  sx?: SxProps<Theme>;
  children: ReactNode;
}) {
  return (
    <Box
      component={component}
      className="cs-reveal"
      sx={[{ animationDelay: `${staggerDelay(index)}ms`, minWidth: 0 }, ...(Array.isArray(sx) ? sx : [sx])]}
    >
      {children}
    </Box>
  );
}
