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

const BORDER: Record<PuzzleColor, string> = {
  blue: "border-size-badge",
  red: "border-elite",
  yellow: "border-gold",
  white: "border-parchment",
  green: "border-grass",
  all: "border-gold",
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

function markLabel(mark: PuzzleMark): string {
  if (mark.kind === "chest") return "Chest";
  if (mark.kind === "key") return "Locked door";
  if (mark.kind === "stairs") return "Stairs";
  if (mark.kind === "battle") return "Switch that starts a battle";
  if (mark.kind === "block") return (mark.colors ?? []).includes("red") ? "Watermelon" : "Ivy growth";
  if (mark.kind === "door" && !(mark.colors ?? []).length) return "Door";
  if (mark.step === null) return "Switch with no stored number";
  if (typeof mark.step === "number") return `Step ${mark.step}`;
  if (Array.isArray(mark.step)) return `Steps ${mark.step.join(" and ")}`;
  const colors = mark.colors ?? [];
  const name = colors.map((color) => COLOR_LABEL[color]).join(" and ");
  return `${name} ${mark.kind}`;
}

export function PuzzleNote({ puzzle }: { puzzle: Puzzle }) {
  return (
    <span className="block text-xs font-bold leading-snug text-parchment">
      {puzzle.note}{" "}
      {puzzle.path?.length || puzzle.trails?.length ? "The line is one way through." : null}{" "}
      {puzzle.mode === "flip"
        ? "Circles are switches and squares are doors. A number is the press order. A door that is already open closes when its color is pressed again. Select one to see the marks that share its colors."
        : puzzle.mode === "order"
          ? "Use the numbered marks in that order."
          : null}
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
  const lines = useMemo(() => {
    const groups = [...(puzzle.trails ?? [])];
    if (puzzle.path?.length) groups.unshift(puzzle.path);
    return groups.map((line) => line.map((point) => `${point.x},${point.y}`).join(" "));
  }, [puzzle]);
  return (
    <>
      {lines.length ? (
        <svg className="pointer-events-none absolute inset-0 z-40 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          {lines.map((points, index) => (
            <g key={index}>
              <polyline
                points={points}
                fill="none"
                className="stroke-chrome"
                strokeWidth={6}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
              <polyline
                points={points}
                fill="none"
                className="stroke-gold"
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          ))}
        </svg>
      ) : null}
      {puzzle.marks.map((mark) => {
        const on = picked?.id === mark.id;
        const lit = picked ? (puzzle.mode === "order" ? true : shares(picked.colors ?? [], mark.colors ?? [])) : true;
        const colors = mark.colors ?? [];
        const numbered = typeof mark.step === "number" || Array.isArray(mark.step);
        const stepText = Array.isArray(mark.step) ? mark.step.join("·") : String(mark.step);
        const wide = Array.isArray(mark.step) && mark.step.length > 1;
        const ring = colors[0] ? BORDER[colors[0]] : "border-gold";
        const face = cn(
          "border-2 border-chrome",
          mark.kind === "switch" || mark.kind === "battle" ? "rounded-full" : "rounded-sm",
          mark.kind === "chest" && "border-gold bg-gold",
          mark.kind === "key" && "border-gold bg-chrome",
          mark.kind === "stairs" && "border-gold bg-gold",
          mark.kind === "battle" && "border-elite bg-chrome",
          numbered && "bg-chrome font-display font-extrabold leading-none text-gold",
          numbered && ring,
          mark.step === null && mark.kind === "switch" && "border-gold bg-chrome",
          !numbered && colors.length === 1 && FILL[colors[0]],
          !numbered && colors.includes("all") && "border-gold text-gold",
          !lit && "opacity-40",
        );
        return (
          <button
            key={mark.id}
            type="button"
            aria-pressed={on}
            aria-label={markLabel(mark)}
            onClick={() => setPick(on ? null : { src, id: mark.id })}
            className={cn(
              "absolute z-50 flex aspect-square -translate-x-1/2 -translate-y-1/2 items-center justify-center overflow-hidden @container",
              face,
              on && "ring-2 ring-gold",
            )}
            style={{ left: `${mark.x}%`, top: `${mark.y}%`, width: wide ? "4.2%" : numbered ? "2.6%" : "1.8%", ...(wide ? { aspectRatio: "auto", height: "2.6%" } : {}) }}
          >
            {colors.length > 1
              ? colors.map((color) => <span key={color} className={cn("h-full flex-1", FILL[color])} />)
              : null}
            {numbered ? <span className="leading-none text-[62cqmin]">{stepText}</span> : null}
          </button>
        );
      })}
    </>
  );
}
