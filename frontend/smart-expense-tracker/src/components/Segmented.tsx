import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { Box } from "@mui/material";
import { useMarker } from "../hooks/useMarker";
import { COLORS } from "../theme";
import { DURATION, transition } from "../lib/motion";

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
}

// The one control for picking one of a few: filters, income or expense, the colour
// scheme. The marker rides the bottom edge and slides to the choice, like the ones in
// the sidebar and the tabs. Left and right arrows move between options, and it scrolls
// sideways where it doesn't fit (phones).
//   <Segmented label="Show" value={type} options={TYPES} onChange={setType} />
export default function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  fullWidth = false,
}: {
  label: string;
  value: T;
  options: readonly SegmentOption<T>[];
  onChange: (value: T) => void;
  fullWidth?: boolean;
}) {
  const { container, box, register } = useMarker(value);
  const buttons = useRef(new Map<string, HTMLElement>());

  function choose(next: T) {
    onChange(next);
    buttons.current.get(next)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  function onKeyDown(event: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const index = options.findIndex((o) => o.value === value);
    const next = options[(index + step + options.length) % options.length];
    choose(next.value);
    buttons.current.get(next.value)?.focus();
  }

  return (
    <Box sx={{ maxWidth: "100%", overflowX: "auto", scrollbarWidth: "none" }}>
      <Box
        ref={container}
        role="radiogroup"
        aria-label={label}
        onKeyDown={onKeyDown}
        sx={{
          position: "relative",
          display: "flex",
          width: fullWidth ? "100%" : "max-content",
          minWidth: "max-content",
          background: COLORS.surface,
          // Drawn inside the box, so the marker can sit exactly on the bottom line.
          boxShadow: `inset 0 0 0 1px ${COLORS.border}`,
          borderRadius: 1,
        }}
      >
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Box
              key={option.value}
              component="button"
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected ? 0 : -1}
              ref={(el: HTMLElement | null) => {
                register(option.value)(el);
                if (el) buttons.current.set(option.value, el);
                else buttons.current.delete(option.value);
              }}
              onClick={() => choose(option.value)}
              sx={{
                flex: fullWidth ? 1 : undefined,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 0.75,
                minHeight: 36,
                px: 1.75,
                border: "none",
                background: "none",
                fontSize: 13,
                fontWeight: 600,
                whiteSpace: "nowrap",
                cursor: "pointer",
                color: selected ? COLORS.ink : COLORS.muted,
                transition: transition("color"),
                "&:hover": { color: COLORS.ink },
                "&:focus-visible": { outline: `2px solid ${COLORS.accent}`, outlineOffset: -2, borderRadius: 1 },
                "& svg": { fontSize: 16 },
              }}
            >
              {option.label}
            </Box>
          );
        })}
        {box && (
          <Box
            aria-hidden
            sx={{
              position: "absolute",
              left: 0,
              bottom: 0,
              height: 2,
              width: box.width,
              background: COLORS.accent,
              transform: `translateX(${box.left}px)`,
              transition: transition("transform, width", DURATION.move),
              pointerEvents: "none",
            }}
          />
        )}
      </Box>
    </Box>
  );
}
