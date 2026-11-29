import { Box, Button, IconButton, Portal, Slide, Stack, Typography } from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import { useToastLift } from "../../context/toast";
import { DURATION } from "../../lib/motion";
import { COLORS, FONT_MONO, tint } from "../../theme";

const SIDEBAR_WIDTH = 224; // DashboardLayout's sidebar, so the bar sits over the content column
const BAR_HEIGHT = 56;

const barButton = {
  color: COLORS.bg,
  fontSize: 13.5,
  fontWeight: 600,
  minWidth: 0,
  px: { xs: 1, sm: 1.5 },
  whiteSpace: "nowrap",
  "&:hover": { background: tint(COLORS.bg, 0.12) }, // the bar is ink, so mix in bg
  "&.Mui-disabled": { color: COLORS.faint },
} as const;

// Actions for the selected rows. Slides up from the bottom of the content area
// while anything is selected, and lifts toasts above itself.
export default function BulkBar({
  count,
  busy,
  onSetCategory,
  onSkip,
  onInclude,
  onClear,
}: {
  count: number;
  busy: boolean;
  onSetCategory: (anchor: HTMLElement) => void;
  onSkip: () => void;
  onInclude: () => void;
  onClear: () => void;
}) {
  const visible = count > 0;
  useToastLift(BAR_HEIGHT + 16, visible);

  // Portalled: the page wrapper's transform animation would otherwise make
  // `position: fixed` relative to the page instead of the window.
  return (
    <Portal>
      <Slide direction="up" in={visible} mountOnEnter unmountOnExit timeout={{ enter: DURATION.base, exit: DURATION.fast }}>
        <Box sx={{ position: "fixed", zIndex: 20, bottom: { xs: 8, sm: 16 }, left: { xs: 0, md: SIDEBAR_WIDTH }, right: 0, pointerEvents: "none" }}>
          <Box sx={{ maxWidth: 1280, mx: "auto", px: { xs: 1, sm: 2, md: 5 } }}>
            <Stack
              role="toolbar"
              aria-label="Selected rows"
              direction="row"
              alignItems="center"
              gap={{ xs: 0.25, sm: 1 }}
              sx={{
                pointerEvents: "auto",
                height: BAR_HEIGHT,
                pl: { xs: 1.75, sm: 2.5 },
                pr: 1,
                borderRadius: "6px",
                background: COLORS.ink,
                color: COLORS.bg,
                boxShadow: `0 10px 30px ${tint(COLORS.shadow, 0.22)}`,
              }}
            >
              <Typography fontSize={14} fontWeight={600} sx={{ whiteSpace: "nowrap", mr: { xs: 0.5, sm: 1.5 } }}>
                <Box component="span" fontFamily={FONT_MONO} sx={{ fontVariantNumeric: "tabular-nums" }}>
                  {count}
                </Box>
                {" selected"}
              </Typography>
              <Button disabled={busy} onClick={(e) => onSetCategory(e.currentTarget)} endIcon={<ExpandMoreRoundedIcon sx={{ fontSize: "18px !important" }} />} sx={barButton}>
                <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
                  Set&nbsp;
                </Box>
                category
              </Button>
              <Button disabled={busy} onClick={onSkip} sx={barButton}>
                Skip
              </Button>
              <Button disabled={busy} onClick={onInclude} sx={barButton}>
                Include
              </Button>
              <Box flex={1} />
              <IconButton aria-label="Clear selection" onClick={onClear} sx={{ color: COLORS.faint, "&:hover": { color: COLORS.bg } }}>
                <CloseRoundedIcon fontSize="small" />
              </IconButton>
            </Stack>
          </Box>
        </Box>
      </Slide>
    </Portal>
  );
}
