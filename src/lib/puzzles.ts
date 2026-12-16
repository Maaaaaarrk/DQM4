import puzzleRows from "@/data/dqm4/Puzzle.json";

export type PuzzleColor = "blue" | "red" | "yellow" | "white" | "green" | "all";

export type PuzzleMark = {
  id: string;
  kind: "switch" | "door" | "chest" | "key" | "stairs" | "battle" | "block";
  colors?: PuzzleColor[];
  /** Press order; a list when the same switch is pressed more than once. null: no stored number. */
  step?: number | number[] | null;
  x: number;
  y: number;
};

export type PuzzlePoint = { x: number; y: number };

export type Puzzle = {
  map: string;
  mode: "flip" | "order" | "path";
  note: string;
  marks: PuzzleMark[];
  path?: PuzzlePoint[];
  trails?: PuzzlePoint[][];
};

const PUZZLES = puzzleRows as Puzzle[];

export function puzzleForMap(id: string): Puzzle | null {
  return PUZZLES.find((puzzle) => puzzle.map === id) ?? null;
}

export function puzzleForSrc(src: string): Puzzle | null {
  const file = src.slice(src.lastIndexOf("/") + 1);
  const id = file.endsWith(".png") ? file.slice(0, -4) : file;
  return puzzleForMap(id);
}

export function puzzleCoversMarker(puzzle: Puzzle, x: number, y: number): boolean {
  return puzzle.marks.some((mark) => Math.abs(mark.x - x) < 1.2 && Math.abs(mark.y - y) < 1.2);
}
