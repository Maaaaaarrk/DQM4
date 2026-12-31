/// <reference lib="webworker" />
import { runBattle, setRules, templateFor, type BattleOptions, type Template } from "./engine/engine.js";
import type { Bank, TeamAi } from "./pool";

/**
 * Battle worker. Messages in:
 * - { type: "init", bank } — sets the bank's rules and keeps the bank.
 * - { type: "run", id, team, ai, seeds, indices } — the user's team (build keys) against each bank team in `indices`.
 * Messages out: { type: "progress", id, done }, { type: "result", id, results }, { type: "error", id, message }.
 */
export type WorkerIn =
  | { type: "init"; bank: Bank }
  | { type: "run"; id: number; team: string[]; ai: TeamAi | null; seeds: number; indices: number[] };

export type WorkerOut =
  | { type: "progress"; id: number; done: number }
  | { type: "result"; id: number; results: { index: number; wins: number; battles: number }[] }
  | { type: "error"; id: number; message: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;
let bank: Bank | null = null;

function post(message: WorkerOut) {
  scope.postMessage(message);
}

/** Same options the PvP tournament passes: both sides' usage tiers and strategies once either side has AI settings. */
function options(seed: number, aa: TeamAi | null, ab: TeamAi | null): BattleOptions {
  if (!aa && !ab) return { seed };
  return {
    seed,
    aiTier: { 0: aa?.tiers ?? {}, 1: ab?.tiers ?? {} },
    strategy: { 0: aa?.strategy ?? {}, 1: ab?.strategy ?? {} },
  };
}

function run(id: number, team: string[], ai: TeamAi | null, seeds: number, indices: number[]) {
  if (!bank) throw new Error("worker has no bank");
  const user: Template[] = team.map(templateFor);
  const results: { index: number; wins: number; battles: number }[] = [];
  let done = 0;
  let last = performance.now();
  for (const j of indices) {
    const opp = bank.teams[j];
    if (!opp) continue;
    const other: Template[] = opp.team.map(templateFor);
    let wins = 0;
    for (let s = 0; s < seeds; s++) {
      const seed = 11 + j * 7919 + s * 104729;
      const userA = s % 2 === 0;
      const result = userA
        ? runBattle(user, other, options(seed, ai, opp.ai))
        : runBattle(other, user, options(seed, opp.ai, ai));
      if (result.winner === (userA ? "A" : "B")) wins++;
      done++;
      const now = performance.now();
      if (now - last > 100) {
        post({ type: "progress", id, done });
        last = now;
      }
    }
    results.push({ index: j, wins, battles: seeds });
  }
  post({ type: "progress", id, done });
  post({ type: "result", id, results });
}

scope.onmessage = (event: MessageEvent<WorkerIn>) => {
  const message = event.data;
  if (message.type === "init") {
    bank = message.bank;
    setRules(bank.rules);
    return;
  }
  try {
    run(message.id, message.team, message.ai, message.seeds, message.indices);
  } catch (error) {
    post({ type: "error", id: message.id, message: error instanceof Error ? error.message : String(error) });
  }
};
