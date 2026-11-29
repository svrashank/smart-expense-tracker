import { Button, IconButton, Portal, Slide, Snackbar, SnackbarContent, Stack, type SlideProps } from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { DURATION, transition } from "../../lib/motion";
import { COLORS, tint } from "../../theme";

const SlideUp = (props: SlideProps) => <Slide {...props} direction="up" />;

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
  const action = { color: COLORS.accentSoft, fontWeight: 700, minWidth: 0, px: 1 };
  return (
    <Portal>
      <Snackbar
        open={open}
        autoHideDuration={9000}
        onClose={(_, reason) => reason !== "clickaway" && onClose()}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        slots={{ transition: SlideUp }}
        slotProps={{ transition: { timeout: { enter: DURATION.base, exit: DURATION.fast } } }}
        sx={{
          left: { md: 264 },
          bottom: { xs: "calc(8px + var(--cs-toast-lift, 0px))", sm: "calc(24px + var(--cs-toast-lift, 0px))" },
          transition: transition("bottom", DURATION.base),
        }}
      >
        <SnackbarContent
          message={message}
          action={
            <Stack direction="row" alignItems="center" gap={0.25}>
              <Button size="small" onClick={onApply} sx={action}>
                Apply
              </Button>
              <Button size="small" onClick={onAlways} sx={action}>
                Always
              </Button>
              <IconButton size="small" aria-label="Dismiss" onClick={onClose} sx={{ color: COLORS.faint, ml: 0.25 }}>
                <CloseRoundedIcon sx={{ fontSize: 17 }} />
              </IconButton>
            </Stack>
          }
          sx={{
            background: COLORS.ink,
            color: COLORS.surface,
            borderRadius: "4px",
            boxShadow: `0 6px 20px ${tint(COLORS.shadow, 0.18)}`,
            fontSize: 14,
            fontWeight: 500,
            minWidth: { sm: 280 },
            maxWidth: { sm: 520 },
            flexWrap: { xs: "wrap", sm: "nowrap" },
          }}
        />
      </Snackbar>
    </Portal>
  );
}
