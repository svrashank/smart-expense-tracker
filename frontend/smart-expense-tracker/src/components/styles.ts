import { COLORS, FONT_MONO } from "../theme";
import { DURATION, transition } from "../lib/motion";

export const cardSx = {
  background: COLORS.surface,
  border: `1px solid ${COLORS.border}`,
  borderRadius: "6px",
  p: { xs: 2.5, md: 3 },
  boxShadow: "none",
};

// Dims stale content while a refetch is in flight instead of swapping in a spinner.
export const refetchSx = (loading: boolean) => ({
  opacity: loading ? 0.55 : 1,
  transition: transition("opacity", DURATION.fast),
});

// The secondary stats beside a hero number (Budgets, Goals, Accounts, Home): a rule
// on their left on desktop; on phones they wrap two to a row with a tighter row gap.
export const statStripSx = {
  display: "flex",
  flexWrap: "wrap",
  columnGap: 5,
  rowGap: 2.5,
  borderLeft: { md: `1px solid ${COLORS.border}` },
  pl: { md: 5 },
} as const;

// A clickable list row: a paper tint on hover that reaches 8px past the text on
// both sides (the spread shadow is a flat tint, not elevation). DESIGN.md §2 rule 5.
export const rowHoverSx = {
  cursor: "pointer",
  transition: transition("background-color, box-shadow", DURATION.instant),
  "&:hover": { background: COLORS.bg, boxShadow: `-8px 0 0 ${COLORS.bg}, 8px 0 0 ${COLORS.bg}` },
  "&:focus-visible": { outline: `2px solid ${COLORS.accent}`, outlineOffset: -2 },
};

// A clickable card: the border darkens to `faint` on hover. No lift, no shadow.
export const cardHoverSx = {
  cursor: "pointer",
  transition: transition("border-color", DURATION.instant),
  "&:hover": { borderColor: COLORS.faint },
  "&:focus-visible": { outline: `2px solid ${COLORS.accent}`, outlineOffset: 2 },
};

// Tabs inside a page (keep the tab in ?tab=): muted labels, ink when selected,
// MUI's sliding 2px accent indicator, a bottom rule.
export const tabsSx = {
  mb: 3,
  borderBottom: `1px solid ${COLORS.border}`,
  "& .MuiTab-root": { color: COLORS.muted, transition: transition("color", DURATION.instant) },
  "& .MuiTab-root:hover": { color: COLORS.ink },
  "& .MuiTab-root.Mui-selected": { color: COLORS.ink },
};

// Tables, as in the Investments holdings table. Put it on a <Table size="small">
// inside `<Box sx={{ overflowX: "auto", mx: { xs: -2.5, md: -3 } }}>` so the table
// runs edge to edge in its Panel. Numeric cells get className="num", columns to
// hide on phones className="wide".
export const tableSx = {
  "& th": { color: COLORS.muted, fontSize: 12.5, fontWeight: 500, borderColor: COLORS.border, whiteSpace: "nowrap" },
  "& td": { borderColor: COLORS.border, fontSize: 14, py: 1.5 },
  "& th:first-of-type, & td:first-of-type": { pl: { xs: 2.5, md: 3 } },
  "& th:last-of-type, & td:last-of-type": { pr: { xs: 1.5, md: 2 } },
  "& .num": { textAlign: "right", whiteSpace: "nowrap" },
  "& td.num": { fontFamily: FONT_MONO, fontVariantNumeric: "tabular-nums" },
  "& .wide": { display: { xs: "none", md: "table-cell" } },
  "& tbody tr:last-of-type td": { borderBottom: "none" },
};

export const authFieldSx = {
  "& .MuiInputLabel-root": { color: COLORS.muted, fontSize: 14.5 },
  "& .MuiInputLabel-root.Mui-focused": { color: COLORS.accent },
  "& .MuiInput-root": { color: COLORS.ink, fontFamily: "inherit" },
  "& .MuiInput-root:before": { borderBottomColor: COLORS.border },
  "& .MuiInput-root:hover:not(.Mui-disabled):before": { borderBottomColor: COLORS.ink },
  "& .MuiInput-root:after": { borderBottomColor: COLORS.accent },
  "& .MuiSvgIcon-root": { color: COLORS.muted, fontSize: 20 },
};

export const authButtonSx = {
  borderRadius: "4px",
  height: 48,
  fontSize: 15,
  fontWeight: 600,
  textTransform: "none",
  boxShadow: "none",
  background: COLORS.ink,
  color: COLORS.bg,
  "&:hover": { background: COLORS.accent, boxShadow: "none" },
  "&.Mui-disabled": { background: COLORS.border, color: COLORS.faint },
};
