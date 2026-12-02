import { useMemo, useState } from "react";
import type { Puzzle, PuzzleColor, PuzzleMark } from "@/lib/puzzles";
import { cn } from "@/lib/utils";

const FILL: Record<PuzzleColor, string> = {
  blue: "bg-size-badge",
  red: "bg-elite",
  yellow: "bg-gold",
  white: "bg-parchment",
  green: "bg-grass",
  all: "bg-chrome",
};

const COLOR_LABEL: Record<PuzzleColor, string> = {
  blue: "Blue",
  red: "Red",
  yellow: "Yellow",
  white: "White",
  green: "Green",
  all: "All",
};

function shares(left: readonly PuzzleColor[], right: readonly PuzzleColor[]): boolean {
  if (left.includes("all") || right.includes("all")) return true;
  return left.some((color) => right.includes(color));
}

const TARGET_GAP = 6.6;

function placedMarks(marks: readonly PuzzleMark[]): { mark: PuzzleMark; x: number; y: number }[] {
  const placed = marks.map((mark) => ({ mark, x: mark.x, y: mark.y }));
  for (let pass = 0; pass < 80; pass++) {
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const left = placed[i];
        const right = placed[j];
        let dx = right.x - left.x;
        let dy = right.y - left.y;
        let gap = Math.hypot(dx, dy);
        if (gap >= TARGET_GAP) continue;
        if (gap < 0.01) {
          dx = 0.2;
          dy = 0.1;
          gap = Math.hypot(dx, dy);
        }
        const push = (TARGET_GAP - gap) / 2;
        left.x -= (dx / gap) * push;
        left.y -= (dy / gap) * push;
        right.x += (dx / gap) * push;
        right.y += (dy / gap) * push;
      }
    }
  }
  return placed;
}

function markLabel(mark: PuzzleMark): string {
  if (mark.kind === "chest") return "Chest";
  if (mark.step === null) return "Switch with no stored number";
  if (typeof mark.step === "number") return `Switch ${mark.step}`;
  const colors = mark.colors ?? [];
  const name = colors.map((color) => COLOR_LABEL[color]).join(" and ");
  return `${name} ${mark.kind}`;
}

export function PuzzleNote({ puzzle }: { puzzle: Puzzle }) {
  const spread = useMemo(
    () => placedMarks(puzzle.marks).some((item) => Math.hypot(item.x - item.mark.x, item.y - item.mark.y) > 1.2),
    [puzzle],
  );
  return (
    <span className="block text-xs font-bold leading-snug text-parchment">
      {puzzle.note}{" "}
      {puzzle.mode === "flip"
        ? "Circles are switches and squares are doors. Select one to see the marks that share its colors."
        : "Select a switch to mark this set."}{" "}
      {spread ? "A small dot stays on a crowded spot. The larger mark beside it is the same object." : null}
      {puzzle.mode === "flip" ? (
        <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
          {(Object.keys(COLOR_LABEL) as PuzzleColor[]).map((color) => (
            <span key={color} className="inline-flex items-center gap-1">
              <span className={cn("size-3 rounded-full border-2 border-chrome", FILL[color], color === "all" && "border-gold")} />
              {COLOR_LABEL[color]}
            </span>
          ))}
        </span>
      ) : null}
    </span>
  );
}

export function PuzzleMarks({
  puzzle,
  src,
}: {
  puzzle: Puzzle;
  src: string;
}) {
  const [pick, setPick] = useState<{ src: string; id: string } | null>(null);
  const picked = pick && pick.src === src ? puzzle.marks.find((mark) => mark.id === pick.id) ?? null : null;
  const placed = useMemo(() => placedMarks(puzzle.marks), [puzzle]);
  return placed.flatMap(({ mark, x, y }) => {
    const on = picked?.id === mark.id;
    const lit = picked ? (puzzle.mode === "order" ? true : shares(picked.colors ?? [], mark.colors ?? [])) : true;
    const colors = mark.colors ?? [];
    const numbered = typeof mark.step === "number";
    const shifted = Math.hypot(x - mark.x, y - mark.y) > 1.2;
    const face = cn(
      "border-2 border-chrome",
      mark.kind === "switch" ? "rounded-full" : "rounded-sm",
      mark.kind === "chest" && "border-gold bg-gold",
      numbered && "bg-chrome font-display text-xs font-extrabold leading-none text-gold",
      mark.step === null && "border-gold bg-chrome",
      colors.length === 1 && FILL[colors[0]],
      colors.includes("all") && "border-gold text-gold",
      !lit && "opacity-40",
    );
    const button = (
      <button
        key={mark.id}
        type="button"
        aria-pressed={on}
        aria-label={markLabel(mark)}
        onClick={() => setPick(on ? null : { src, id: mark.id })}
        className={cn(
          "absolute z-20 flex aspect-square -translate-x-1/2 -translate-y-1/2 items-center justify-center overflow-hidden",
          face,
          on && "z-30 ring-2 ring-gold",
        )}
        style={{ left: `${x}%`, top: `${y}%`, width: "6%" }}
      >
        {colors.length > 1
          ? colors.map((color) => <span key={color} className={cn("h-full flex-1", FILL[color])} />)
          : null}
        {colors.includes("all") ? "All" : null}
        {numbered ? mark.step : null}
      </button>
    );
    if (!shifted) return [button];
    return [
      <span
        key={`${mark.id}-spot`}
        aria-hidden
        className={cn("pointer-events-none absolute z-10 flex aspect-square -translate-x-1/2 -translate-y-1/2 overflow-hidden", face)}
        style={{ left: `${mark.x}%`, top: `${mark.y}%`, width: "2.4%" }}
      >
        {colors.length > 1
          ? colors.map((color) => <span key={color} className={cn("h-full flex-1", FILL[color])} />)
          : null}
      </span>,
      button,
    ];
  });
}
