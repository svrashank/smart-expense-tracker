import { useState } from "react";
import { Box, Button, Fade, IconButton, Portal, Stack, Typography } from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import { useToastLift } from "../../context/toast";
import { COLORS, tint } from "../../theme";
import { floatingBarSx, inOut } from "../styles";

const SIDEBAR_WIDTH = 224; // DashboardLayout's sidebar, so the bar sits over the content column
const BAR_HEIGHT = 56;

const barButton = {
  color: "inherit",
  minWidth: 0,
  px: { xs: 1, sm: 1.5 },
  whiteSpace: "nowrap",
  "&:hover": { background: tint(COLORS.surface, 0.12) },
  "&.Mui-disabled": { color: "inherit", opacity: 0.5 },
} as const;

// Actions for the selected rows, over the bottom of the list while anything is
// selected. Toasts move up to make room for it.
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
  // The bar keeps its last count while it fades out, so it never says "0 selected".
  const [shown, setShown] = useState(count);
  if (visible && count !== shown) setShown(count);

  // Portalled: while a page fades or a sheet slides in, its transform would make
  // `position: fixed` relative to the page instead of the window.
  return (
    <Portal>
      <Fade in={visible} mountOnEnter unmountOnExit timeout={inOut}>
        <Box sx={{ position: "fixed", zIndex: 20, bottom: { xs: 8, sm: 16 }, left: { xs: 0, md: SIDEBAR_WIDTH }, right: 0, pointerEvents: "none" }}>
          <Box sx={{ maxWidth: 1280, mx: "auto", px: { xs: 1, sm: 2, md: 5 } }}>
            <Stack
              className="cs-lift"
              role="toolbar"
              aria-label="Selected rows"
              direction="row"
              alignItems="center"
              gap={{ xs: 0.25, sm: 1 }}
              sx={{ ...floatingBarSx, pointerEvents: "auto", height: BAR_HEIGHT, pl: { xs: 1.75, sm: 2.5 }, pr: 1 }}
            >
              <Typography fontSize={14} fontWeight={600} sx={{ whiteSpace: "nowrap", mr: { xs: 0.5, sm: 1.5 } }}>
                {shown} selected
              </Typography>
              <Button disabled={busy} onClick={(e) => onSetCategory(e.currentTarget)} endIcon={<ExpandMoreRoundedIcon />} sx={barButton}>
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
              <IconButton aria-label="Clear selection" onClick={onClear} sx={{ color: "inherit" }}>
                <CloseRoundedIcon fontSize="small" />
              </IconButton>
            </Stack>
          </Box>
        </Box>
      </Fade>
    </Portal>
  );
}
