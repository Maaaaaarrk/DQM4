import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const MIN_Z = 1;
const MAX_Z = 6;
/** Movement (px) before a press becomes a pan, so a tap still reaches a pin. */
const PAN_THRESHOLD = 6;

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

type View = { z: number; x: number; y: number };

/**
 * Pinch, drag, wheel and button zoom for the fitted zone map. The map is laid out at `z` times its fitted width (not
 * scaled with a transform), so its pins keep their size and spread apart; only the pan is a translate. Fills its
 * parent, which must be the size container the map fits in.
 */
export function MapZoom({ children }: { children: (zoom: number) => ReactNode }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ z: 1, x: 0, y: 0 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ start: View; sx: number; sy: number; dist: number; moved: boolean } | null>(null);
  const skipClick = useRef(false);

  /** Keep the map's middle within half its size of the viewport's middle. */
  function bounded(next: View): View {
    const el = viewportRef.current;
    if (!el) return next;
    const half = (Math.min(el.clientWidth, el.clientHeight) * next.z) / 2;
    return { z: next.z, x: clamp(next.x, -half, half), y: clamp(next.y, -half, half) };
  }
  function apply(next: View) {
    const b = bounded(next);
    viewRef.current = b;
    setView(b);
  }
  /** Zoom to `z` keeping the point at (fx, fy), measured from the viewport's middle, still. */
  function zoomAt(z: number, fx: number, fy: number, from = viewRef.current) {
    const nz = clamp(z, MIN_Z, MAX_Z);
    const k = nz / from.z;
    apply(nz === 1 ? { z: 1, x: 0, y: 0 } : { z: nz, x: fx - (fx - from.x) * k, y: fy - (fy - from.y) * k });
  }
  function local(e: { clientX: number; clientY: number }) {
    const r = viewportRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
  }

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local(e);
      zoomAt(viewRef.current.z * Math.exp(-e.deltaY * 0.002), p.x, p.y);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  function begin() {
    const pts = [...pointers.current.values()];
    const mid = pts.length > 1 ? { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 } : pts[0];
    const dist = pts.length > 1 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0;
    gesture.current = { start: viewRef.current, sx: mid.x, sy: mid.y, dist, moved: gesture.current?.moved ?? false };
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    pointers.current.set(e.pointerId, local(e));
    if (pointers.current.size > 2) return;
    begin();
  }
  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, local(e));
    const g = gesture.current;
    if (!g) return;
    const pts = [...pointers.current.values()];
    if (pts.length >= 2) {
      // Pinch: scale by the finger spread around the starting midpoint, and pan with the midpoint.
      if (!g.moved) {
        g.moved = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const z = clamp(g.start.z * (dist / Math.max(1, g.dist)), MIN_Z, MAX_Z);
      const k = z / g.start.z;
      apply({ z, x: mid.x - (g.sx - g.start.x) * k, y: mid.y - (g.sy - g.start.y) * k });
      return;
    }
    const dx = pts[0].x - g.sx;
    const dy = pts[0].y - g.sy;
    if (!g.moved && dx * dx + dy * dy < PAN_THRESHOLD * PAN_THRESHOLD) return;
    if (!g.moved) {
      g.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    apply({ z: g.start.z, x: g.start.x + dx, y: g.start.y + dy });
  }
  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!pointers.current.delete(e.pointerId)) return;
    if (pointers.current.size > 0) {
      // One finger of a pinch lifted: carry on as a pan from here.
      begin();
      return;
    }
    skipClick.current = gesture.current?.moved ?? false;
    gesture.current = null;
  }
  function onClickCapture(e: React.MouseEvent<HTMLDivElement>) {
    if (!skipClick.current) return;
    skipClick.current = false;
    e.preventDefault();
    e.stopPropagation();
  }

  const button = "grid size-11 place-items-center rounded-md font-display text-xl font-extrabold leading-none text-gold";
  return (
    <div className="absolute inset-0">
      <div
        ref={viewportRef}
        className={cn("absolute inset-0 touch-none overflow-hidden select-none", view.z > 1 && "cursor-grab")}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClickCapture={onClickCapture}
        onDragStart={(e) => e.preventDefault()}
      >
        <div
          className="absolute top-1/2 left-1/2"
          style={{ transform: `translate(calc(-50% + ${view.x}px), calc(-50% + ${view.y}px))` }}
        >
          {children(view.z)}
        </div>
      </div>
      <div role="group" aria-label="Map zoom" className="absolute right-2 bottom-2 z-50 flex rounded-lg border-2 border-gold bg-chrome p-0.5">
        <button type="button" aria-label="Zoom in" className={button} onClick={() => zoomAt(viewRef.current.z * 1.5, 0, 0)}>
          +
        </button>
        <button type="button" aria-label="Zoom out" className={button} onClick={() => zoomAt(viewRef.current.z / 1.5, 0, 0)}>
          −
        </button>
        <button
          type="button"
          aria-label="Fit the whole map"
          className={cn(button, "w-auto px-2 text-sm")}
          onClick={() => apply({ z: 1, x: 0, y: 0 })}
        >
          Fit
        </button>
      </div>
    </div>
  );
}
