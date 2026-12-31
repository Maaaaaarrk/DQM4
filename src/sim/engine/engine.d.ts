export type Template = Record<string, unknown>;
export interface BattleResult {
  winner: "A" | "B" | "draw" | null;
  rounds: number;
  hpA: number;
  hpB: number;
}
export interface BattleOptions {
  seed?: number;
  aiTier?: Record<number, Record<string, Record<string, number>>>;
  strategy?: Record<number, Record<string, number>>;
  [option: string]: unknown;
}
export function setRules(rules: unknown): void;
export function currentRules(): unknown;
export function parseLineage(text: string): Record<string, number>;
export function templateFor(key: string): Template;
export function runJobs(jobs: [string[], string[], number, boolean, BattleOptions | undefined][]): BattleResult[];
export function runBattle(teamA: Template[], teamB: Template[], options?: BattleOptions): BattleResult;
export const RULES: Record<string, unknown>;
