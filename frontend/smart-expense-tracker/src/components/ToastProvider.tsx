import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Button, Fade, Snackbar, SnackbarContent } from "@mui/material";
import { ToastContext, type ToastOptions } from "../context/toast";
import { COLORS } from "../theme";
import { DURATION, transition } from "../lib/motion";
import { barActionSx, floatingBarSx, inOut } from "./styles";

interface Toast extends ToastOptions {
  id: number;
  message: string;
}

let nextId = 0;

// One toast at a time; new ones wait for the current one to leave (MUI's
// "consecutive snackbars" pattern). It arrives like a dialog: a fade while it
// settles into place. Mounted once in main.tsx.
export default function ToastProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<Toast[]>([]);
  const [current, setCurrent] = useState<Toast | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (queue.length && !current) {
      setCurrent(queue[0]);
      setQueue((q) => q.slice(1));
      setOpen(true);
    } else if (queue.length && current && open) {
      setOpen(false);
    }
  }, [queue, current, open]);

  const toast = useCallback((message: string, options: ToastOptions = {}) => {
    setQueue((q) => [...q, { id: ++nextId, message, ...options }]);
  }, []);

  const error = current?.tone === "error";

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <Snackbar
        key={current?.id}
        open={open}
        autoHideDuration={current?.duration ?? (current?.action ? 6000 : 3500)}
        onClose={(_, reason) => reason !== "clickaway" && setOpen(false)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        slots={{ transition: Fade }}
        slotProps={{ transition: { onExited: () => setCurrent(null), timeout: inOut } }}
        sx={{
          // Align with the page content on desktop (sidebar 224 + content padding 40).
          left: { md: 264 },
          bottom: { xs: "calc(8px + var(--cs-toast-lift, 0px))", sm: "calc(24px + var(--cs-toast-lift, 0px))" },
          transition: transition("bottom", DURATION.move),
        }}
      >
        <SnackbarContent
          className="cs-lift"
          message={current?.message}
          action={
            current?.action && (
              <Button
                size="small"
                onClick={() => {
                  current.action!.onClick();
                  setOpen(false);
                }}
                sx={barActionSx}
              >
                {current.action.label}
              </Button>
            )
          }
          sx={{ ...floatingBarSx, ...(error && { background: COLORS.negative }), minWidth: { sm: 280 } }}
        />
      </Snackbar>
    </ToastContext.Provider>
  );
}
