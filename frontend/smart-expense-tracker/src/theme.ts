import { Fade } from "@mui/material";
import { createTheme } from "@mui/material/styles";
import { DURATION, EASE, GRACE } from "./lib/motion";

// ---------------- Colour tokens (light + dark) ----------------
// Each scheme has its own values. Components never see them directly: COLORS,
// CATEGORY_PALETTE and OTHER_COLOR hold `var(--cs-…)` references, so the whole
// app switches when MUI sets <html data-color-scheme="dark">. The variables
// themselves are declared once, by `colorSchemeStyles` below (applied in main.tsx).
//
// Every colour has one job (docs/DESIGN.md §1):
//   accent    you can act on this, or you are here (links, selection, focus)
//   positive  money coming in, a gain, a check that passed
//   negative  trouble: over budget, a loss, an error. Not ordinary spending
//   warning   worth a look
//   ink       everything else, ordinary spending included
// theme.test.ts checks every pair the UI uses (4.5:1 for text, 3:1 for marks).

const LIGHT = {
  bg: "#F2F4F1", // ledger paper
  surface: "#FFFFFF",
  border: "#DDE1DC",
  fillSubtle: "#EAEDEA", // quiet areas: skeletons, meter tracks, the forecast range
  ink: "#182033", // blue-black
  muted: "#5A6475",
  faint: "#9FA8B5",
  accent: "#2B409F",
  accentSoft: "#E9ECF8",
  positive: "#1D7A4E",
  positiveSoft: "#E6F2EB",
  negative: "#B3392D",
  negativeSoft: "#F9EAE8",
  warning: "#8F5C0C",
  warningSoft: "#F8EFDC",
  shadow: "#182033", // used through tint(), e.g. tint(COLORS.shadow, 0.12)
};

type ColorToken = keyof typeof LIGHT;

// Ink-dark, not inverted: the same hues, stepped for a dark surface.
const DARK: Record<ColorToken, string> = {
  bg: "#11151C",
  surface: "#191E27",
  border: "#2B323F",
  fillSubtle: "#242B37",
  ink: "#E7EAF0",
  muted: "#9BA5B6",
  faint: "#667085",
  accent: "#9DB0FF",
  accentSoft: "#232B49",
  positive: "#74C69A",
  positiveSoft: "#18302A",
  negative: "#F0907F",
  negativeSoft: "#3A2226",
  warning: "#E2B15A",
  warningSoft: "#35291A",
  shadow: "#000000",
};

// Categorical hues for expense categories and asset types, assigned in this
// fixed order and never cycled. Both columns were validated with the dataviz
// palette validator (lightness band, chroma, colour-blind and normal-vision
// separation, contrast on the card surface): light on #FFFFFF, dark on #191E27.
// Dark is the same hue per slot, lighter, keeping the slots' relative lightness.
// Re-run the validator before changing or reordering any of these.
const CATEGORIES_LIGHT = ["#2F72B8", "#B87A0C", "#0F8C7E", "#5B52C8", "#A3488A", "#6E9020", "#D6507E", "#9A6A2A"];
const CATEGORIES_DARK = ["#3287DE", "#CB810F", "#059F8A", "#5F5FE4", "#C14E9A", "#7E9D11", "#F15D91", "#B07205"];

// Anything past the 8th slot folds into this neutral instead of a new hue.
const OTHER_LIGHT = "#949CA8";
const OTHER_DARK = "#7F8898";

const varName = (token: string) => `--cs-${token.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;

export const COLORS = Object.fromEntries((Object.keys(LIGHT) as ColorToken[]).map((t) => [t, `var(${varName(t)})`])) as Record<ColorToken, string>;
export const CATEGORY_PALETTE = CATEGORIES_LIGHT.map((_, i) => `var(--cs-cat-${i + 1})`);
export const OTHER_COLOR = "var(--cs-other)";

// The literal values per scheme. Components use COLORS; this is for theme.test.ts,
// which checks every contrast pair in both schemes so a token edit can't quietly
// break readability.
export const SCHEMES = {
  light: { tokens: LIGHT, categories: CATEGORIES_LIGHT, other: OTHER_LIGHT },
  dark: { tokens: DARK, categories: CATEGORIES_DARK, other: OTHER_DARK },
} as const;

// A token at partial opacity, e.g. tint(COLORS.accent, 0.5). Works on the CSS
// variables above (MUI's alpha() needs a literal colour, so don't use it on them).
export const tint = (color: string, amount: number) => `color-mix(in srgb, ${color} ${Math.round(amount * 100)}%, transparent)`;

function schemeVars(tokens: Record<ColorToken, string>, categories: string[], other: string) {
  return {
    ...Object.fromEntries(Object.entries(tokens).map(([t, value]) => [varName(t), value])),
    ...Object.fromEntries(categories.map((value, i) => [`--cs-cat-${i + 1}`, value])),
    "--cs-other": other,
  };
}

// Declares every --cs-* variable per scheme. `color-scheme` makes native bits
// (scrollbars, date pickers, autofill) match.
export const colorSchemeStyles = {
  ':root, [data-color-scheme="light"]': { ...schemeVars(LIGHT, CATEGORIES_LIGHT, OTHER_LIGHT), colorScheme: "light" },
  '[data-color-scheme="dark"]': { ...schemeVars(DARK, CATEGORIES_DARK, OTHER_DARK), colorScheme: "dark" },
};

// MUI computes hover/disabled shades from these, so they need literal colours.
const muiPalette = (t: Record<ColorToken, string>) => ({
  primary: { main: t.accent, contrastText: t.surface },
  secondary: { main: t.ink, contrastText: t.bg },
  error: { main: t.negative },
  warning: { main: t.warning },
  success: { main: t.positive },
  text: { primary: t.ink, secondary: t.muted },
  divider: t.border,
  background: { default: t.bg, paper: t.surface },
});

// One family for words and money (loaded in fonts.css). All its digits have the
// same width, so amounts line up in columns and don't wobble while they change.
const FONT = "'IBM Plex Sans Variable', system-ui, sans-serif";

// The only text sizes in the app. design.test.ts fails on any other.
//   12 captions and axes · 13 labels · 14 body · 16 panel titles
//   20 figures in a panel, dialog titles · 28 page titles · 44 the one hero number
export const TYPE_SCALE = [12, 13, 14, 16, 20, 28, 44] as const;

// And the only icon sizes:
//   14 beside small text · 16 beside body text · 18 row actions
//   20 the sidebar and status marks · 24 the one big mark on an empty or done page
export const ICON_SCALE = [14, 16, 18, 20, 24] as const;

// The user's choice (system / light / dark) is stored under MODE_STORAGE_KEY by
// MUI's ThemeProvider. index.html reads the same key before the first paint.
export const MODE_STORAGE_KEY = "cs-mode";

const focusRing = { outline: `2px solid ${COLORS.accent}`, outlineOffset: 2 };

export const muiTheme = createTheme({
  cssVariables: { colorSchemeSelector: "data-color-scheme" },
  colorSchemes: {
    light: { palette: muiPalette(LIGHT) },
    dark: { palette: muiPalette(DARK) },
  },
  typography: {
    fontFamily: FONT,
    button: { textTransform: "none", fontWeight: 600 },
  },
  shape: { borderRadius: 4 },
  // MUI's own animations (Collapse, Fade, tabs, switches) at the app's three
  // speeds and one curve, so they move like everything else.
  transitions: {
    duration: {
      shortest: DURATION.quick,
      shorter: DURATION.quick,
      short: DURATION.move,
      standard: DURATION.move,
      complex: DURATION.move,
      enteringScreen: DURATION.move,
      leavingScreen: DURATION.quick,
    },
    easing: { easeOut: EASE, easeInOut: EASE, easeIn: EASE, sharp: EASE },
  },
  components: {
    // No Material ripple: a press changes colour, like hover. Without the ripple MUI
    // draws no keyboard focus either, so the ring is set here for every button.
    MuiButtonBase: {
      defaultProps: { disableRipple: true },
      styleOverrides: { root: { "&.Mui-focusVisible": focusRing } },
    },
    MuiSkeleton: {
      // Still, and late: a quick load never flashes grey boxes.
      defaultProps: { animation: false },
      styleOverrides: {
        root: { backgroundColor: COLORS.fillSubtle, animation: `cs-fade ${DURATION.move}ms ${EASE} ${GRACE}ms both` },
        rounded: { borderRadius: 4 },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 4, fontSize: 14 },
        containedPrimary: {
          background: COLORS.ink,
          color: COLORS.bg,
          "&:hover": { background: `color-mix(in srgb, ${COLORS.ink} 84%, ${COLORS.bg})` },
        },
        outlined: {
          borderColor: COLORS.border,
          color: COLORS.ink,
          "&:hover": { borderColor: COLORS.faint, background: "transparent" },
        },
        text: { color: COLORS.accent },
      },
    },
    MuiPaper: {
      styleOverrides: { root: { backgroundImage: "none" } },
    },
    MuiDialog: {
      styleOverrides: {
        // The paper settles into place (cs-lift in index.css) while the Fade runs.
        // Full-screen dialogs on phones slide up instead (FormDialog), so no lift.
        paper: {
          borderRadius: 6,
          border: `1px solid ${COLORS.border}`,
          boxShadow: `0 12px 40px ${tint(COLORS.shadow, 0.14)}`,
          animation: `cs-lift ${DURATION.move}ms ${EASE} both`,
        },
        paperFullScreen: { borderRadius: 0, border: "none", animation: "none" },
      },
    },
    MuiTableRow: {
      styleOverrides: {
        // Clickable rows get the paper tint on hover (DESIGN.md §2).
        root: {
          transition: `background-color ${DURATION.quick}ms ${EASE}`,
          "&.MuiTableRow-hover:hover": { backgroundColor: COLORS.bg },
        },
      },
    },
    MuiDialogTitle: {
      styleOverrides: { root: { fontWeight: 600, fontSize: 20, paddingBottom: 4 } },
    },
    // Menus and tooltips fade. MUI's default grows them out of a corner.
    MuiMenu: {
      defaultProps: { slots: { transition: Fade }, transitionDuration: { enter: DURATION.move, exit: DURATION.quick } },
      styleOverrides: {
        paper: { border: `1px solid ${COLORS.border}`, boxShadow: `0 6px 20px ${tint(COLORS.shadow, 0.1)}` },
      },
    },
    // The same paper tint on hover as every other row; the chosen one is accent.
    MuiMenuItem: {
      styleOverrides: {
        root: {
          fontSize: 14,
          "&:hover, &.Mui-focusVisible": { backgroundColor: COLORS.bg },
          "&.Mui-selected, &.Mui-selected:hover, &.Mui-selected.Mui-focusVisible": { backgroundColor: COLORS.accentSoft },
          "&.Mui-focusVisible": { outlineOffset: -2 },
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          background: COLORS.surface,
          // fontSize: the outline leaves a gap for the label, measured from this size.
          "& .MuiOutlinedInput-notchedOutline": { borderColor: COLORS.border, fontSize: 16 },
          "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: COLORS.faint },
          // A field you can't edit is quieter than one you can, but still readable.
          "&.Mui-disabled": { background: COLORS.bg },
          "&.Mui-disabled .MuiOutlinedInput-notchedOutline": { borderColor: COLORS.border },
          "& .MuiInputBase-input.Mui-disabled": { WebkitTextFillColor: COLORS.muted },
        },
        // Small fields (filters) match the buttons and segments beside them: 14px, 36px
        // tall. Phones keep 16px, because iOS zooms in on anything smaller.
        sizeSmall: { fontSize: 14, "@media (pointer: coarse)": { fontSize: 16 } },
        inputSizeSmall: { paddingTop: 8, paddingBottom: 8 },
      },
    },
    MuiInputLabel: {
      styleOverrides: { root: { color: COLORS.muted, "&.Mui-disabled": { color: COLORS.muted } } },
    },
    MuiFormHelperText: {
      styleOverrides: { root: { "&.Mui-disabled": { color: COLORS.muted } } },
    },
    // In-page tabs: compact, with MUI's indicator as the sliding marker.
    MuiTab: {
      styleOverrides: {
        root: {
          textTransform: "none",
          fontWeight: 600,
          fontSize: 14,
          minWidth: 0,
          minHeight: 0,
          padding: "10px 4px",
          marginRight: 24,
          transition: `color ${DURATION.quick}ms ${EASE}`,
        },
      },
    },
    MuiTabs: {
      styleOverrides: { root: { minHeight: 0 }, indicator: { height: 2 } },
    },
    MuiTooltip: {
      defaultProps: { slots: { transition: Fade } },
      styleOverrides: {
        tooltip: { background: COLORS.ink, color: COLORS.bg, fontSize: 12, fontWeight: 500, padding: "6px 10px" },
      },
    },
    MuiChip: {
      styleOverrides: { root: { borderRadius: 4, fontWeight: 600 } },
    },
  },
});
