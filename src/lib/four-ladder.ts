import { familyMembers, fourParentIds, monster, SPECIES, type Monster, type ParentRef } from "@/lib/monsters";
import { areaIndex, CAMPAIGN_AREAS, earliestScout, synthesisPair } from "@/lib/team";

/** Cheapest way to make one species from nothing: syntheses, field scouts, and the furthest area those scouts need. */
type Cost = { synths: number; scouts: number; area: number };

const NONE: Cost = { synths: Infinity, scouts: Infinity, area: Infinity };

/** Fewest syntheses first, then the earlier story area, then fewer scouts. */
function cheaper(a: Cost, b: Cost): Cost {
  if (a.synths !== b.synths) return a.synths < b.synths ? a : b;
  if (a.area !== b.area) return a.area < b.area ? a : b;
  return a.scouts <= b.scouts ? a : b;
}

function combine(parts: Cost[], synths: number): Cost {
  if (parts.some((part) => part.synths === Infinity)) return NONE;
  return {
    synths: parts.reduce((sum, part) => sum + part.synths, synths),
    scouts: parts.reduce((sum, part) => sum + part.scouts, 0),
    area: Math.max(...parts.map((part) => part.area)),
  };
}

const memo = new Map<string, Cost>();

function parentCost(parent: ParentRef, seen: Set<string>): Cost {
  if (parent.type === "species") return cost(parent.id, seen);
  return familyMembers(parent.family, parent.rank)
    .map((member) => cost(member.id, seen))
    .reduce(cheaper, NONE);
}

/**
 * Every parent is bred fresh, since a synthesis uses up both parents. A four-parent recipe is three syntheses:
 * two pairs into any monster each, then those two together. Results cut short by a loop are not cached.
 */
function cost(id: string, seen = new Set<string>()): Cost {
  const cached = memo.get(id);
  if (cached) return cached;
  if (seen.has(id)) return NONE;
  const next = new Set(seen).add(id);
  const m = monster(id);
  let best = NONE;
  const spot = earliestScout(m);
  if (spot) best = { synths: 0, scouts: 1, area: areaIndex(spot.area) };
  const pair = synthesisPair(m);
  if (pair.length === 2) best = cheaper(best, combine(pair.map((parent) => parentCost(parent, next)), 1));
  const four = fourParentIds(m.monsterId);
  if (four.length === 4) best = cheaper(best, combine(four.map((parentId) => cost(parentId, next)), 3));
  if (seen.size === 0 || best.synths !== Infinity) memo.set(id, best);
  return best;
}

export type LadderParent = {
  monster: Monster;
  /** Earliest story area with a field scout, or null when it is synthesis only. */
  scout: string | null;
  time: string | null;
  synths: number;
};

export type LadderRow = {
  monster: Monster;
  synths: number;
  scouts: number;
  /** Furthest story area the cheapest tree needs. */
  reach: string;
  reachIndex: number;
  parents: LadderParent[];
};

function areaName(index: number) {
  return index < CAMPAIGN_AREAS.length ? CAMPAIGN_AREAS[index] : "After the story";
}

let ladder: LadderRow[] | null = null;

/** Every four-parent synthesis, easiest first. */
export function fourLadder(): LadderRow[] {
  if (ladder) return ladder;
  const rows: LadderRow[] = [];
  for (const m of SPECIES) {
    const ids = fourParentIds(m.monsterId);
    if (ids.length !== 4) continue;
    const parents = ids.map((id) => {
      const parent = monster(id);
      const spot = earliestScout(parent);
      return { monster: parent, scout: spot?.area ?? null, time: spot?.time ?? null, synths: cost(id).synths, cost: cost(id) };
    });
    const total = combine(
      parents.map((parent) => parent.cost),
      3,
    );
    rows.push({
      monster: m,
      synths: total.synths,
      scouts: total.scouts,
      reach: areaName(total.area),
      reachIndex: total.area,
      parents: parents.map(({ monster: parent, scout, time, synths }) => ({ monster: parent, scout, time, synths })),
    });
  }
  rows.sort(
    (a, b) =>
      a.synths - b.synths ||
      a.reachIndex - b.reachIndex ||
      a.scouts - b.scouts ||
      a.monster.name.localeCompare(b.monster.name),
  );
  ladder = rows;
  return rows;
}
