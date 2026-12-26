import { Suspense, type ReactNode } from "react";
import { Box } from "@mui/material";
import { useLocation } from "react-router-dom";
import { FirstVisitContext, useFirstVisit } from "../../hooks/useDrawIn";

function Page({ path, fallback, children }: { path: string; fallback: ReactNode; children: ReactNode }) {
  const first = useFirstVisit(path);
  return (
    <FirstVisitContext.Provider value={first}>
      {/* The fade is inside, so the page fades in when its code has arrived. */}
      <Suspense fallback={fallback}>
        <Box className="cs-fade">{children}</Box>
      </Suspense>
    </FirstVisitContext.Provider>
  );
}

// Every new page fades in once, as a whole. Nothing inside it enters separately.
// Query-string changes (tabs, filters) don't count as a new page. `fallback` shows
// while a page's code is still on its way (App.tsx loads pages on demand).
export default function PageTransition({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <Page key={pathname} path={pathname} fallback={fallback}>
      {children}
    </Page>
  );
}
