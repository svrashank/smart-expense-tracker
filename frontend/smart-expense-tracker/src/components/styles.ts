import { COLORS, tint } from "../theme";
import { DURATION, GRACE, transition } from "../lib/motion";

export const cardSx = {
  background: COLORS.surface,
  border: `1px solid ${COLORS.border}`,
  borderRadius: "6px",
  p: { xs: 2.5, md: 3 },
  boxShadow: "none",
};

// Dims content that belongs to the previous month or filter while the new one loads.
// It waits a moment first, so a quick answer never flickers.
export const staleSx = (stale: boolean) => ({
  opacity: stale ? 0.5 : 1,
  transition: transition("opacity"),
  transitionDelay: stale ? `${GRACE}ms` : "0ms",
});

// The secondary stats beside a hero number (Budgets, Goals, Accounts, Home): a rule
// on their left on desktop; on phones they sit two to a row with a tighter row gap.
export const statStripSx = {
  display: { xs: "grid", sm: "flex" },
  gridTemplateColumns: "1fr 1fr",
  flexWrap: "wrap",
  columnGap: { xs: 3, sm: 5 },
  rowGap: 2.5,
  borderLeft: { md: `1px solid ${COLORS.border}` },
  pl: { md: 5 },
} as const;

// The accountant's mark for a final total: a rule above, a double rule below. Put it
// on the amount, and only on the one figure a list or page adds up to.
export const totalSx = {
  display: "inline-block",
  borderTop: `1px solid ${COLORS.ink}`,
  borderBottom: `3px double ${COLORS.ink}`,
  pl: 2,
  py: 0.25,
} as const;

// A clickable list row: a paper tint on hover that reaches 8px past the text on both
// sides (the spread shadow is a flat tint, not elevation).
export const rowHoverSx = {
  cursor: "pointer",
  transition: transition("background-color, box-shadow"),
  "&:hover": { background: COLORS.bg, boxShadow: `-8px 0 0 ${COLORS.bg}, 8px 0 0 ${COLORS.bg}` },
  "&:focus-visible": { outline: `2px solid ${COLORS.accent}`, outlineOffset: -2 },
};

// A clickable card: the border darkens to `faint` on hover. No lift, no shadow.
export const cardHoverSx = {
  cursor: "pointer",
  transition: transition("border-color"),
  "&:hover": { borderColor: COLORS.faint },
};

// A button that reads as a link: same colour, weight and underline as <a> (index.css).
export const linkButtonSx = {
  background: "none",
  border: "none",
  p: 0,
  fontSize: 13,
  fontWeight: 600,
  color: COLORS.accent,
  cursor: "pointer",
  textAlign: "left",
  "&:hover": { textDecoration: "underline", textUnderlineOffset: "3px" },
} as const;

// Tables, as in the Investments holdings table. Put it on a <Table size="small">
// inside `<Box sx={{ overflowX: "auto", mx: { xs: -2.5, md: -3 } }}>` so the table
// runs edge to edge in its Panel. Numeric cells get className="num", columns to
// hide on phones className="wide".
export const tableSx = {
  "& th": { color: COLORS.muted, fontSize: 13, fontWeight: 500, borderColor: COLORS.border, whiteSpace: "nowrap" },
  "& td": { borderColor: COLORS.border, fontSize: 14, py: 1.5 },
  "& th:first-of-type, & td:first-of-type": { pl: { xs: 2.5, md: 3 } },
  "& th:last-of-type, & td:last-of-type": { pr: { xs: 2.5, md: 3 } },
  // A row menu brings its own padding, so its dots line up with the panel's edge.
  "& th.MuiTableCell-paddingNone:last-of-type, & td.MuiTableCell-paddingNone:last-of-type": { pr: { xs: 1.5, md: 2 } },
  "& .num": { textAlign: "right", whiteSpace: "nowrap" },
  "& .wide": { display: { xs: "none", md: "table-cell" } },
  "& tbody tr:last-of-type td": { borderBottom: "none" },
};

// A heading inside a menu or a select ("Spending", "Income").
export const menuHeadingSx = { fontSize: 12, fontWeight: 600, color: COLORS.muted, lineHeight: "32px" } as const;

// The dark bar at the bottom of the window: a toast, or the actions for selected rows.
// Give it className="cs-lift" and MUI's Fade, so it settles into place like a dialog.
export const floatingBarSx = {
  background: COLORS.ink,
  color: COLORS.surface,
  borderRadius: 1,
  boxShadow: `0 6px 20px ${tint(COLORS.shadow, 0.18)}`,
  fontSize: 14,
  fontWeight: 500,
} as const;

// A toast's button: the bar is already dark, so it's an underline, not a colour.
export const barActionSx = { color: "inherit", minWidth: 0, textDecoration: "underline", textUnderlineOffset: "3px" } as const;

// Text for screen readers only.
export const visuallyHidden = {
  position: "absolute",
  width: 1,
  height: 1,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
} as const;

// The one big button under the login and signup forms.
export const authButtonSx = { height: 48, fontSize: 16 } as const;

// How long MUI's Collapse, Fade and Slide take where they need a number per direction.
export const inOut = { enter: DURATION.move, exit: DURATION.quick } as const;
