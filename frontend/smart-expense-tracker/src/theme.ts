import { createTheme } from "@mui/material/styles";
import { DURATION, EASE } from "./lib/motion";

export const COLORS = {
  bg: "#FAF7F2",
  surface: "#FFFFFF",
  border: "#E7E0D4",
  ink: "#2B2620",
  muted: "#7A7266",
  faint: "#B3AA9C",
  accent: "#3F6C51",
  accentSoft: "#EBF0EC",
  negative: "#A6432D",
  negativeSoft: "#F6E9E5",
  warning: "#B7791F",
  warningSoft: "#F7EEDD",
};

// Categorical hues for expense categories and asset types, assigned in this
// fixed order and never cycled. Validated (chroma, colour-blind separation,
// contrast on white) with the dataviz palette validator; re-run it before
// changing or reordering any of these.
export const CATEGORY_PALETTE = [
  "#2F72B8",
  "#B87A0C",
  "#0F8C7E",
  "#5B52C8",
  "#A3488A",
  "#6E9020",
  "#D6507E",
  "#9A6A2A",
];

// Anything past the 8th slot folds into this neutral instead of a new hue.
export const OTHER_COLOR = "#A39A8C";

export const FONT_SERIF = "'Fraunces', Georgia, serif";
export const FONT_SANS = "'Inter', system-ui, sans-serif";
export const FONT_MONO = "'IBM Plex Mono', ui-monospace, monospace";

export const muiTheme = createTheme({
  palette: {
    primary: { main: COLORS.accent, contrastText: COLORS.surface },
    secondary: { main: COLORS.ink, contrastText: COLORS.bg },
    error: { main: COLORS.negative },
    warning: { main: COLORS.warning },
    success: { main: COLORS.accent },
    text: { primary: COLORS.ink, secondary: COLORS.muted },
    divider: COLORS.border,
    background: { default: COLORS.bg, paper: COLORS.surface },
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
      styleOverrides: { root: { backgroundColor: `${COLORS.border}99` }, rounded: { borderRadius: 4 } },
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
          boxShadow: "0 12px 40px rgba(43,38,32,0.12)",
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
        paper: { border: `1px solid ${COLORS.border}`, boxShadow: "0 6px 20px rgba(43,38,32,0.08)" },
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
