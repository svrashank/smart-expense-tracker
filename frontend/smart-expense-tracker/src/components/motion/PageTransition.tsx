import { type ReactNode } from "react";
import { Box } from "@mui/material";
import { useLocation } from "react-router-dom";

// Keyed on the path, so every route change fades and lifts the new page in.
// Query-string changes (tabs, filters) don't re-trigger it.
export default function PageTransition({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <Box key={pathname} className="cs-page">
      {children}
    </Box>
  );
}
