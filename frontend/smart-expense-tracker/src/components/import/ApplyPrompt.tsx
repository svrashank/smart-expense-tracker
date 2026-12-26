import { useState } from "react";
import { Button, Fade, IconButton, Portal, Snackbar, SnackbarContent, Stack } from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { DURATION, transition } from "../../lib/motion";
import { barActionSx, floatingBarSx, inOut } from "../styles";

// "Apply Food & Dining to 8 more Swiggy rows?" with Apply and Always. Looks and
// sits exactly like a toast (ToastProvider), which only takes one action.
export default function ApplyPrompt({
  open,
  message,
  onApply,
  onAlways,
  onClose,
}: {
  open: boolean;
  message: string;
  onApply: () => void;
  onAlways: () => void;
  onClose: () => void;
}) {
  // Keeps its words while it fades out.
  const [shown, setShown] = useState(message);
  if (open && message !== shown) setShown(message);

  return (
    <Portal>
      <Snackbar
        open={open}
        autoHideDuration={9000}
        onClose={(_, reason) => reason !== "clickaway" && onClose()}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        slots={{ transition: Fade }}
        slotProps={{ transition: { timeout: inOut } }}
        sx={{
          left: { md: 264 },
          bottom: { xs: "calc(8px + var(--cs-toast-lift, 0px))", sm: "calc(24px + var(--cs-toast-lift, 0px))" },
          transition: transition("bottom", DURATION.move),
        }}
      >
        <SnackbarContent
          className="cs-lift"
          message={shown}
          action={
            <Stack direction="row" alignItems="center" gap={0.5}>
              <Button size="small" onClick={onApply} sx={barActionSx}>
                Apply
              </Button>
              <Button size="small" onClick={onAlways} sx={barActionSx}>
                Always
              </Button>
              <IconButton size="small" aria-label="Dismiss" onClick={onClose} sx={{ color: "inherit" }}>
                <CloseRoundedIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </Stack>
          }
          sx={{ ...floatingBarSx, minWidth: { sm: 280 }, maxWidth: { sm: 520 }, flexWrap: { xs: "wrap", sm: "nowrap" } }}
        />
      </Snackbar>
    </Portal>
  );
}
