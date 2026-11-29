import { createTheme } from "@mui/material/styles";
import { DURATION, EASE } from "./lib/motion";

// ---------------- Colour tokens (light + dark) ----------------
// Each scheme has its own values. Components never see them directly: COLORS,
// CATEGORY_PALETTE and OTHER_COLOR hold `var(--cs-…)` references, so the whole
// app switches when MUI sets <html data-color-scheme="dark">. The variables
// themselves are declared once, by `colorSchemeStyles` below (applied in main.tsx).
// Every pair was contrast-checked (text 4.5:1, marks 3:1); see docs/DESIGN.md §1.

const LIGHT = {
  bg: "#FAF7F2",
  surface: "#FFFFFF",
  border: "#E7E0D4",
  fillSubtle: "#F1ECE5", // quiet areas like the forecast range (= border at 60% on white)
  ink: "#2B2620",
  muted: "#787064", // nudged from #7A7266 so it clears 4.5:1 on bg too
  faint: "#B3AA9C",
  accent: "#3F6C51",
  accentSoft: "#EBF0EC",
  negative: "#A6432D",
  negativeSoft: "#F6E9E5",
  warning: "#B7791F",
  warningSoft: "#F7EEDD",
  shadow: "#2B2620", // used through tint(), e.g. tint(COLORS.shadow, 0.12)
};

type ColorToken = keyof typeof LIGHT;

// Warm charcoal, not inverted: the same hues, stepped for a dark surface.
const DARK: Record<ColorToken, string> = {
  bg: "#1A1816",
  surface: "#24211D",
  border: "#3A352E",
  fillSubtle: "#3D3830",
  ink: "#EEE8DE",
  muted: "#A9A093",
  faint: "#7C7468",
  accent: "#7DB892",
  accentSoft: "#21302A",
  negative: "#EC8B74",
  negativeSoft: "#3B2520",
  warning: "#E2AC52",
  warningSoft: "#382C18",
  shadow: "#000000",
};

// Categorical hues for expense categories and asset types, assigned in this
// fixed order and never cycled. Both columns were validated with the dataviz
// palette validator (lightness band, chroma, colour-blind and normal-vision
// separation, contrast on the card surface): light on #FFFFFF, dark on #24211D.
// Dark is the same hue per slot, lighter, keeping the slots' relative lightness.
// Re-run the validator before changing or reordering any of these.
const CATEGORIES_LIGHT = ["#2F72B8", "#B87A0C", "#0F8C7E", "#5B52C8", "#A3488A", "#6E9020", "#D6507E", "#9A6A2A"];
const CATEGORIES_DARK = ["#3287DE", "#CB810F", "#059F8A", "#5F5FE4", "#C14E9A", "#7E9D11", "#F15D91", "#B07205"];

// Anything past the 8th slot folds into this neutral instead of a new hue.
const OTHER_LIGHT = "#A39A8C";
const OTHER_DARK = "#8A8275";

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
  success: { main: t.accent },
  text: { primary: t.ink, secondary: t.muted },
  divider: t.border,
  background: { default: t.bg, paper: t.surface },
});

export const FONT_SERIF = "'Fraunces', Georgia, serif";
export const FONT_SANS = "'Inter', system-ui, sans-serif";
export const FONT_MONO = "'IBM Plex Mono', ui-monospace, monospace";

// The user's choice (system / light / dark) is stored under MODE_STORAGE_KEY by
// MUI's ThemeProvider. index.html reads the same key before the first paint.
export const MODE_STORAGE_KEY = "cs-mode";

export const muiTheme = createTheme({
  cssVariables: { colorSchemeSelector: "data-color-scheme" },
  colorSchemes: {
    light: { palette: muiPalette(LIGHT) },
    dark: { palette: muiPalette(DARK) },
  },
  typography: {
    fontFamily: FONT_SANS,
    button: { textTransform: "none", fontWeight: 600 },
  },
  shape: { borderRadius: 4 },
  // Same durations and curve as src/lib/motion.ts, so MUI's Collapse, Fade,
  // dialogs and menus move like everything else.
  transitions: {
    duration: {
      shortest: DURATION.instant,
      shorter: DURATION.fast,
      short: 200,
      standard: DURATION.base,
      complex: 320,
      enteringScreen: DURATION.base,
      leavingScreen: DURATION.fast,
    },
    easing: {
      easeOut: EASE.standard,
      easeInOut: "cubic-bezier(0.4, 0, 0.2, 1)",
      easeIn: EASE.exit,
      sharp: "cubic-bezier(0.4, 0, 0.6, 1)",
    },
  },
  components: {
    MuiSkeleton: {
      defaultProps: { animation: "pulse" },
      styleOverrides: { root: { backgroundColor: tint(COLORS.border, 0.6) }, rounded: { borderRadius: 4 } },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 4, fontSize: 14 },
        containedPrimary: {
          background: COLORS.ink,
          color: COLORS.bg,
          "&:hover": { background: COLORS.accent },
        },
        outlined: {
          borderColor: COLORS.border,
          color: COLORS.ink,
          "&:hover": { borderColor: COLORS.ink, background: "transparent" },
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
          boxShadow: `0 12px 40px ${tint(COLORS.shadow, 0.12)}`,
          animation: `cs-lift ${DURATION.base}ms ${EASE.standard} both`,
        },
        paperFullScreen: { borderRadius: 0, border: "none", animation: "none" },
      },
    },
    MuiTableRow: {
      styleOverrides: {
        // Clickable rows get the paper tint on hover (DESIGN.md §2, rule 5).
        root: {
          transition: `background-color ${DURATION.instant}ms ${EASE.standard}`,
          "&.MuiTableRow-hover:hover": { backgroundColor: COLORS.bg },
        },
      },
    },
    MuiDialogTitle: {
      styleOverrides: { root: { fontFamily: FONT_SERIF, fontWeight: 500, fontSize: 20, paddingBottom: 4 } },
    },
    MuiMenu: {
      styleOverrides: {
        paper: { border: `1px solid ${COLORS.border}`, boxShadow: `0 6px 20px ${tint(COLORS.shadow, 0.08)}` },
      },
    },
    MuiMenuItem: {
      styleOverrides: { root: { fontSize: 14 } },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          background: COLORS.surface,
          "& .MuiOutlinedInput-notchedOutline": { borderColor: COLORS.border },
          "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: COLORS.faint },
        },
      },
    },
    MuiInputLabel: {
      styleOverrides: { root: { color: COLORS.muted } },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: {
          textTransform: "none",
          fontWeight: 600,
          fontSize: 13,
          color: COLORS.muted,
          borderColor: COLORS.border,
          padding: "6px 14px",
          "&.Mui-selected": { background: COLORS.ink, color: COLORS.bg },
          "&.Mui-selected:hover": { background: COLORS.ink },
        },
      },
    },
    // In-page tabs (DESIGN.md §1): compact, with MUI's indicator sliding between them.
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
          transition: `color ${DURATION.instant}ms ${EASE.standard}`,
        },
      },
    },
    MuiTabs: {
      styleOverrides: { root: { minHeight: 0 }, indicator: { height: 2 } },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: { background: COLORS.ink, fontSize: 12, fontWeight: 500, padding: "6px 10px" },
      },
    },
    MuiChip: {
      styleOverrides: { root: { borderRadius: 4, fontWeight: 600 } },
    },
  },
});
