import { useState, type FormEvent, type ReactNode } from "react";
import { Box, Button, Collapse, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography, useMediaQuery, useTheme } from "@mui/material";
import { ErrorNotice } from "./LoadState";
import DialogSlideUp from "./motion/DialogSlideUp";
import { errorMessage } from "../api/errors";
import { refreshData } from "../lib/queryClient";
import { COLORS } from "../theme";

// Dialog shell for every create/edit form. `onSubmit` may throw (an ApiError for
// validation, or whatever the API call rejects with) and the message slides open
// above the fields. On success everything on screen is refreshed and the dialog
// closes itself. Full-screen sheets on phones slide up; on larger screens the dialog
// fades and settles in.
export default function FormDialog({
  open,
  title,
  subtitle,
  submitLabel = "Save",
  onSubmit,
  onClose,
  secondaryAction,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: ReactNode;
  submitLabel?: string;
  onSubmit: () => Promise<void>;
  onClose: () => void;
  secondaryAction?: ReactNode;
  children: ReactNode;
}) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down("sm"));
  const [submitting, setSubmitting] = useState(false);
  // Kept while a retry is in flight, so the notice doesn't collapse and reopen.
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    try {
      await onSubmit();
      refreshData();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={submitting ? undefined : onClose}
      fullWidth
      maxWidth="xs"
      fullScreen={fullScreen}
      slots={{ transition: fullScreen ? DialogSlideUp : undefined }}
      slotProps={{ transition: { onExited: () => setError(null) } }}
    >
      <form onSubmit={handleSubmit} noValidate>
        <DialogTitle>{title}</DialogTitle>
        <DialogContent>
          {subtitle && (
            <Typography fontSize={14} color={COLORS.muted} mb={2}>
              {subtitle}
            </Typography>
          )}
          <Collapse in={Boolean(error)} unmountOnExit>
            <Box mb={2}>
              <ErrorNotice message={error ?? ""} />
            </Box>
          </Collapse>
          <Stack spacing={2.25} pt={1}>
            {children}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5, pt: 1 }}>
          {secondaryAction}
          <Box flex={1} />
          <Button onClick={onClose} disabled={submitting} sx={{ color: COLORS.muted }}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={submitting}>
            {submitting ? "Saving…" : submitLabel}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
