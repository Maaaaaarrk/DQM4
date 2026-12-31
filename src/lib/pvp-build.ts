import familyRows from "@/data/dqm4/Family.json";
import { FAMILY_ORDER, MONSTERS, SKILLS, SPECIES, type Family, type Monster, type Rank } from "@/lib/monsters";
import { PERSONALITIES } from "@/lib/personalities";

/** One monster of a ranked team, as the builder edits it. */
export type BuildMember = {
  id: string;
  size: "S" | "L";
  /** Three talents (skill set keys); "" for an empty slot. */
  talents: [string, string, string];
  /** "selfless" when the monster only shields, kept from a loaded team. */
  variant: string;
  crown: string;
  personality: string;
  /** Up to two accessory workshop traits (Japanese keys). */
  traits: string[];
  /** Moves set never to be used, kept from a loaded team. */
  off: string;
  plus: number;
};

/** Library numbers of the code-only DLC monsters, left out of the builder. */
const DLC_NUMBERS = new Set([574, 575, 576, 577, 578, 579, 580]);

/** Every species the builder offers, by name. */
export const BUILD_SPECIES: Monster[] = SPECIES.filter((m) => m.number == null || !DLC_NUMBERS.has(m.number));

/** The highest plus each rank can reach. */
export const PLUS_CAP: Record<Rank, number> = { X: 100, S: 85, A: 70, B: 50, C: 35, D: 20, E: 10, F: 5, G: 3, Any: 100 };
export const plusCap = (id: string) => PLUS_CAP[MONSTERS[id]?.rank ?? "Any"] ?? 100;

/** A talent's top point value: the highest point a skill or trait unlocks at. */
export function talentMax(key: string): number {
  const skill = SKILLS[key];
  return skill ? Math.max(0, ...skill.learns.map((l) => l.points)) : 0;
}

export const DEFAULT_PERSONALITY = PERSONALITIES.some((p) => p.name === "Drudge") ? "Drudge" : PERSONALITIES[0].name;
export const DEFAULT_CROWN = "crown-of-life";

export function newMember(id: string): BuildMember {
  const m = MONSTERS[id];
  return {
    id,
    size: m?.large ? "L" : "S",
    talents: [m?.skill && SKILLS[m.skill] ? m.skill : "", "", ""],
    variant: "",
    crown: DEFAULT_CROWN,
    personality: DEFAULT_PERSONALITY,
    traits: [],
    off: "",
    plus: plusCap(id),
  };
}

/** Builder member → the simulator's build key (realBase left empty so stats come from the build). */
export function memberKey(member: BuildMember, lineage: number[]): string {
  const talents = member.talents.filter(Boolean);
  return [
    member.id,
    member.size,
    talents.join("+"),
    member.variant,
    member.crown ? `~${member.crown}` : "",
    member.personality,
    "0",
    member.traits.filter(Boolean).join("+"),
    member.off,
    lineage.join("."),
    String(member.plus),
    "",
    talents.map((t) => `${t}=${talentMax(t)}`).join(","),
  ].join("|");
}

/** A build key back into the builder's member, with its lineage values. Null when the species is unknown. */
export function parseKey(key: string): { member: BuildMember; lineage: number[] | null } | null {
  const f = key.split("|");
  const m = MONSTERS[f[0]];
  if (!m) return null;
  let talents = (f[2] ?? "").split("+").filter(Boolean);
  if (f[6] === "1" && m.skill && !talents.includes(m.skill)) talents = [m.skill, ...talents];
  const t3 = [...talents.slice(0, 3), "", "", ""].slice(0, 3) as [string, string, string];
  const crown = (f[4] ?? "").replace(/^~/, "");
  const plus = Number(f[10]);
  const lineage = (f[9] ?? "").split(".").map(Number);
  return {
    member: {
      id: m.id,
      size: f[1] === "L" ? "L" : "S",
      talents: t3,
      variant: f[3] ?? "",
      crown,
      personality: PERSONALITIES.some((p) => p.name === f[5]) ? f[5] : DEFAULT_PERSONALITY,
      traits: (f[7] ?? "").split("+").filter(Boolean).slice(0, 2),
      off: f[8] ?? "",
      plus: Number.isFinite(plus) && f[10] !== "" ? Math.max(0, Math.min(plusCap(m.id), plus)) : plusCap(m.id),
    },
    lineage: lineage.length === 6 && lineage.every(Number.isFinite) ? lineage : null,
  };
}

// ---------------------------------------------------------------------------------------------
// Lineage

export const LINEAGE_STATS = [
  { key: "hp", label: "HP", column: "BonusHP" },
  { key: "mp", label: "MP", column: "BonusMP" },
  { key: "attack", label: "Atk", column: "BonusAtt" },
  { key: "defence", label: "Def", column: "BonusDef" },
  { key: "agility", label: "Agi", column: "BonusAgi" },
  { key: "wisdom", label: "Wis", column: "BonusWis" },
] as const;

type FamilyRow = { Identifier: string } & Record<string, unknown>;

/** Per family, which of the six stats its lineage raises. */
export const FAMILY_BONUS: Record<Family, boolean[]> = Object.fromEntries(
  (familyRows as FamilyRow[])
    .filter((row) => (FAMILY_ORDER as string[]).includes(row.Identifier))
    .map((row) => [row.Identifier, LINEAGE_STATS.map((s) => Boolean(row[s.column]))]),
) as Record<Family, boolean[]>;

/** A tree slot: a family, and optionally the species picked for it. */
export type TreeSlot = { family: Family; id?: string };
/** Parents (2), then grandparents (4, the first two under the first parent). */
export type BuildTree = TreeSlot[];

const isFamily = (value: string): value is Family => (FAMILY_ORDER as string[]).includes(value);

/** Lineage per stat (HP, MP, Atk, Def, Agi, Wis) from the six families. */
export function lineageOf(families: Family[]): number[] {
  const [p1, p2, ...gp] = families;
  const differ = new Set(gp).size === 4 ? 2 : 0;
  return LINEAGE_STATS.map((_, s) => {
    let v = differ;
    if (FAMILY_BONUS[p1]?.[s]) v += 2;
    if (FAMILY_BONUS[p2]?.[s]) v += 2;
    for (const g of gp) if (FAMILY_BONUS[g]?.[s]) v += 1;
    return Math.min(10, v);
  });
}

export const treeLineage = (tree: BuildTree) => lineageOf(tree.map((t) => t.family));

/** "dragon,nature:healslime,…" ↔ tree. */
export function treeToString(tree: BuildTree): string {
  return tree.map((t) => (t.id ? `${t.family}:${t.id}` : t.family)).join(",");
}
export function treeFromString(text: string | undefined): BuildTree | null {
  if (!text) return null;
  const parts = text.split(",");
  if (parts.length !== 6) return null;
  const tree: BuildTree = [];
  for (const part of parts) {
    const [family, id] = part.split(":");
    if (!isFamily(family)) return null;
    tree.push(id && MONSTERS[id]?.family === family ? { family, id } : { family });
  }
  return tree;
}

/** Every family choice for the six slots, with its lineage, built once on first use. */
let ALL: { families: Uint8Array; values: Uint8Array; count: number } | null = null;
function allTrees() {
  if (ALL) return ALL;
  const n = FAMILY_ORDER.length;
  const count = n ** 6;
  const families = new Uint8Array(count * 6);
  const values = new Uint8Array(count * 6);
  const pick: Family[] = new Array(6);
  for (let c = 0; c < count; c++) {
    let rest = c;
    for (let i = 0; i < 6; i++) {
      const f = rest % n;
      rest = Math.floor(rest / n);
      families[c * 6 + i] = f;
      pick[i] = FAMILY_ORDER[f];
    }
    const v = lineageOf(pick);
    for (let i = 0; i < 6; i++) values[c * 6 + i] = v[i];
  }
  ALL = { families, values, count };
  return ALL;
}

function bestTree(score: (v: Uint8Array, o: number) => number): BuildTree {
  const { families, values, count } = allTrees();
  let best = 0;
  let bestScore = -Infinity;
  for (let c = 0; c < count; c++) {
    const s = score(values, c * 6);
    if (s > bestScore) {
      bestScore = s;
      best = c;
    }
  }
  return Array.from(families.subarray(best * 6, best * 6 + 6), (f) => ({ family: FAMILY_ORDER[f] }));
}

const total = (v: Uint8Array, o: number) => v[o] + v[o + 1] + v[o + 2] + v[o + 3] + v[o + 4] + v[o + 5];
const lowest = (v: Uint8Array, o: number) => Math.min(v[o], v[o + 1], v[o + 2], v[o + 3], v[o + 4], v[o + 5]);

export const LINEAGE_PRESETS = [
  { key: "balanced", label: "Balanced", stat: -1 },
  { key: "hp", label: "Best HP", stat: 0 },
  { key: "mp", label: "Best MP", stat: 1 },
  { key: "attack", label: "Best Attack", stat: 2 },
  { key: "defence", label: "Best Defence", stat: 3 },
  { key: "agility", label: "Best Agility", stat: 4 },
  { key: "wisdom", label: "Best Wisdom", stat: 5 },
] as const;
export type LineagePreset = (typeof LINEAGE_PRESETS)[number]["key"];

const presetCache = new Map<string, BuildTree>();
/** The family tree for a preset: the most of that stat, the highest total breaking ties (Balanced: the highest total, then the highest low). */
export function presetTree(key: LineagePreset): BuildTree {
  const hit = presetCache.get(key);
  if (hit) return hit;
  const stat = LINEAGE_PRESETS.find((p) => p.key === key)?.stat ?? -1;
  const tree =
    stat < 0
      ? bestTree((v, o) => total(v, o) * 100 + lowest(v, o))
      : bestTree((v, o) => v[o + stat] * 1000 + total(v, o) * 10 + lowest(v, o));
  presetCache.set(key, tree);
  return tree;
}

/** The family tree whose lineage is closest to these values (exact when one exists). */
export function treeFor(target: number[]): BuildTree {
  return bestTree((v, o) => {
    let d = 0;
    for (let i = 0; i < 6; i++) d += Math.abs(v[o + i] - target[i]);
    return -d * 100 + total(v, o);
  });
}
