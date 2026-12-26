import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Box, type SxProps, type Theme } from "@mui/material";
import { FirstVisitContext, useFirstVisit } from "../../hooks/useDrawIn";

type From = "right" | "left" | null;

function Body({ from, name, sx, children }: { from: From; name?: string; sx?: SxProps<Theme>; children: ReactNode }) {
  // A tab has its own charts, so they may draw in the first time it's opened. Another
  // month has the same charts with other numbers, so they don't.
  const firstTab = useFirstVisit(name ?? "");
  const firstPage = useContext(FirstVisitContext);

  // If the button that was pressed left with the old sheet (Import, Upload), keyboard
  // and screen reader users carry on from the new one, not from the top of the page.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (from && document.activeElement === document.body) box.current?.focus({ preventScroll: true });
  }, [from]);

  return (
    <FirstVisitContext.Provider value={name ? firstTab : firstPage && from === null}>
      <Box ref={box} tabIndex={-1} className={from ? `cs-from-${from}` : undefined} sx={[{ outline: "none" }, ...(Array.isArray(sx) ? sx : [sx])]}>
        {children}
      </Box>
    </FirstVisitContext.Provider>
  );
}

// The part of a page that belongs to one month, year or tab. When `at` changes, the
// new sheet slides in from the side the user is heading to, like turning a page.
// For data, pass the month that's on screen, not the one just asked for, so the old
// sheet stays until the new one is ready:
//   <Sheet at={shownMonth}>…</Sheet>          a month or year
//   <Sheet at={tabIndex} name="insights:year">…</Sheet>   a tab
export default function Sheet({ at, name, sx, children }: { at: number; name?: string; sx?: SxProps<Theme>; children: ReactNode }) {
  const [shown, setShown] = useState<{ at: number; from: From }>({ at, from: null });
  if (at !== shown.at) setShown({ at, from: at > shown.at ? "right" : "left" });
  return (
    <Body key={shown.at} from={shown.from} name={name} sx={sx}>
      {children}
    </Body>
  );
}
