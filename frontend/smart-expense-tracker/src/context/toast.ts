import { createContext, useContext, useEffect } from "react";

export interface ToastOptions {
  action?: { label: string; onClick: () => void };
  tone?: "default" | "error";
  duration?: number; // ms; defaults to 3.5s, or 6s when there's an action
}

export type ToastFn = (message: string, options?: ToastOptions) => void;

export const ToastContext = createContext<ToastFn>(() => {});

// toast("Transaction added")
// toast("Hidden", { action: { label: "Undo", onClick: restore } })
export const useToast = () => useContext(ToastContext);

// Toasts sit at the bottom of the screen. A page that pins something there (like
// the import review's bulk-action bar) lifts them out of the way while it's shown.
export function useToastLift(px: number, active: boolean) {
  useEffect(() => {
    if (!active) return;
    const root = document.documentElement;
    root.style.setProperty("--cs-toast-lift", `${px}px`);
    return () => {
      root.style.removeProperty("--cs-toast-lift");
    };
  }, [px, active]);
}
