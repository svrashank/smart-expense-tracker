import { ListSubheader, MenuItem, Stack } from "@mui/material";
import CategoryDot from "../CategoryDot";
import type { Category } from "../../api/types";
import { COLORS } from "../../theme";

// <MenuItem>s for a category select, grouped into spending and income, each with
// its colour dot. Use as the children of a TextField select.
export function categoryOptions(categories: Category[], colors: Map<number, string>) {
  const groups: [string, Category[]][] = [
    ["Spending", categories.filter((c) => c.type === "expense")],
    ["Income", categories.filter((c) => c.type === "income")],
  ];
  return groups.flatMap(([label, items]) => [
    <ListSubheader key={label} sx={{ fontSize: 11.5, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: COLORS.muted, lineHeight: "32px" }}>
      {label}
    </ListSubheader>,
    ...items.map((c) => (
      <MenuItem key={c.id} value={c.id}>
        <Stack direction="row" alignItems="center" gap={1.25}>
          <CategoryDot color={colors.get(c.id)} />
          {c.name}
        </Stack>
      </MenuItem>
    )),
  ]);
}
