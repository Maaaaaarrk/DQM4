import { publicAsset } from "@/lib/utils";
import { setRules, templateFor } from "./engine/engine.js";
import type { WorkerIn, WorkerOut } from "./sim.worker";

/** Usage tiers (per monster index, per action id) and strategies (per monster index) for a team's AI. */
export interface TeamAi {
  tiers: Record<string, Record<string, number>>;
  strategy: Record<string, number>;
}

export interface BankTeam {
  key: string | null;
  ours: boolean;
  name: string;
  seen: number;
  recentSeen: number;
  full: boolean;
  /** Build keys, one per monster. */
  team: string[];
  ai: TeamAi | null;
}

/** public/data/pvp-bank.json */
export interface Bank {
  generated: string;
  matches: number;
  rules: unknown;
  teams: BankTeam[];
}

export interface BankResult {
  index: number;
  wins: number;
  battles: number;
}

let bankRequest: Promise<Bank> | null = null;

export function loadBank(): Promise<Bank> {
  bankRequest ??= fetch(publicAsset("data/pvp-bank.json")).then((response) => {
    if (!response.ok) throw new Error(`could not load the PvP bank (${response.status})`);
    return response.json() as Promise<Bank>;
  });
  bankRequest.catch(() => {
    bankRequest = null;
  });
  return bankRequest;
}

let validateRules: unknown = Symbol("unset");

/**
 * Checks one build key on the main thread (synchronously): null when it builds, else the error message.
 * Pass the bank's rules (bank.rules) so the build matches what the workers run.
 */
export function validateKey(key: string, rules: unknown = {}): string | null {
  if (rules !== validateRules) {
    setRules(rules);
    validateRules = rules;
  }
  try {
    templateFor(key);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

interface Pool {
  bank: Bank;
  workers: Worker[];
}

let pool: Pool | null = null;

function workerCount(): number {
  const cores = typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 4 : 4;
  return Math.max(1, cores - 1);
}

function getPool(bank: Bank): Pool {
  if (pool && pool.bank === bank) return pool;
  disposePool();
  const workers = Array.from({ length: workerCount() }, () => {
    const worker = new Worker(new URL("./sim.worker.ts", import.meta.url), { type: "module" });
    worker.postMessage({ type: "init", bank } satisfies WorkerIn);
    return worker;
  });
  pool = { bank, workers };
  return pool;
}

/** Stops every worker (an aborted run cannot be interrupted mid-chunk, so its workers are dropped). */
export function disposePool() {
  pool?.workers.forEach((worker) => worker.terminate());
  pool = null;
}

let nextId = 1;

/**
 * Plays the user's team against bank teams in Web Workers. Each opponent gets `seeds` battles; even seeds put the
 * user on side A, odd seeds on side B. `indices` defaults to every bank team. onProgress gets the battles done so far
 * and the total. Rejects with an AbortError when `signal` aborts.
 */
export function runVsBank({
  bank,
  team,
  ai = null,
  seeds,
  indices,
  chunk = 4,
  onProgress,
  signal,
}: {
  bank: Bank;
  team: string[];
  ai?: TeamAi | null;
  seeds: number;
  indices?: number[];
  chunk?: number;
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
}): Promise<BankResult[]> {
  const targets = indices ?? bank.teams.map((_, i) => i);
  const total = targets.length * seeds;
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("aborted", "AbortError"));
      return;
    }
    if (!targets.length || seeds <= 0) {
      resolve([]);
      return;
    }
    const { workers } = getPool(bank);
    const queue: number[][] = [];
    for (let i = 0; i < targets.length; i += chunk) queue.push(targets.slice(i, i + chunk));
    const results: BankResult[] = [];
    const doneById = new Map<number, number>();
    let doneBefore = 0;
    let settled = false;

    const cleanup = () => {
      settled = true;
      workers.forEach((worker) => {
        worker.onmessage = null;
        worker.onerror = null;
      });
      signal?.removeEventListener("abort", onAbort);
    };
    const fail = (error: unknown) => {
      if (settled) return;
      cleanup();
      disposePool();
      reject(error);
    };
    function onAbort() {
      fail(new DOMException("aborted", "AbortError"));
    }
    signal?.addEventListener("abort", onAbort);

    const report = () => {
      let done = doneBefore;
      for (const value of doneById.values()) done += value;
      onProgress?.(done, total);
    };
    const feed = (worker: Worker) => {
      const indicesChunk = queue.shift();
      if (!indicesChunk) return false;
      const id = nextId++;
      doneById.set(id, 0);
      worker.postMessage({ type: "run", id, team, ai, seeds, indices: indicesChunk } satisfies WorkerIn);
      return true;
    };

    let busy = 0;
    for (const worker of workers) {
      worker.onmessage = (event: MessageEvent<WorkerOut>) => {
        if (settled) return;
        const message = event.data;
        if (message.type === "error") {
          fail(new Error(message.message));
          return;
        }
        if (message.type === "progress") {
          doneById.set(message.id, message.done);
          report();
          return;
        }
        results.push(...message.results);
        doneBefore += message.results.reduce((sum, r) => sum + r.battles, 0);
        doneById.delete(message.id);
        report();
        if (!feed(worker)) {
          busy--;
          if (busy === 0) {
            cleanup();
            results.sort((a, b) => a.index - b.index);
            resolve(results);
          }
        }
      };
      worker.onerror = (event) => fail(new Error(event.message || "battle worker failed"));
      if (feed(worker)) busy++;
    }
  });
}
