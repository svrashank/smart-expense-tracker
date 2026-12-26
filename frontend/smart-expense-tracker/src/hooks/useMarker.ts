import { useLayoutEffect, useRef, useState } from "react";

export interface MarkerBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

// Measures the selected item inside a container, so one marker can slide to it
// instead of every item drawing its own (the sidebar, and Segmented). It's null
// until the first measurement, so the marker mounts in place and only moves between
// items are animated.
export function useMarker(active: string | null) {
  const container = useRef<HTMLDivElement>(null);
  const items = useRef(new Map<string, HTMLElement>());
  const [box, setBox] = useState<MarkerBox | null>(null);

  useLayoutEffect(() => {
    const root = container.current;
    if (!root) return;
    const measure = () => {
      const el = active === null ? undefined : items.current.get(active);
      if (!el) return setBox(null);
      const outer = root.getBoundingClientRect();
      const inner = el.getBoundingClientRect();
      const next = { left: inner.left - outer.left, top: inner.top - outer.top, width: inner.width, height: inner.height };
      setBox((prev) =>
        prev && prev.left === next.left && prev.top === next.top && prev.width === next.width && prev.height === next.height ? prev : next
      );
    };
    measure();
    // Items move when the window or the font does.
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, [active]);

  const register = (key: string) => (el: HTMLElement | null) => {
    if (el) items.current.set(key, el);
    else items.current.delete(key);
  };
  return { container, box, register };
}
