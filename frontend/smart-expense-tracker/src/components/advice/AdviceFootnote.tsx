import { Typography } from "@mui/material";
import { COLORS } from "../../theme";

// The guardrail line under the Next move and What if tabs (DESIGN.md §4.10).
export default function AdviceFootnote() {
  return (
    <Typography fontSize={12} color={COLORS.faint} mt={3} lineHeight={1.5}>
      Rules of thumb from your own numbers, not investment, tax or legal advice. We suggest kinds of places for money, never specific products.
    </Typography>
  );
}
