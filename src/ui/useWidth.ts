import { useLayoutEffect, useRef, useState } from 'preact/hooks';

/** Tracks an element's rendered width so SVGs can be drawn at real pixel size. */
export function useWidth<T extends Element>(fallback = 360) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(el);
    setWidth(Math.round(el.getBoundingClientRect().width) || fallback);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}
