import gateRows from "@/data/dqm4/Gate.json";
import rosterRows from "@/data/dqm4/GateRoster.json";
import type { Family, Rank } from "@/lib/monsters";

export type GateFighter = {
  id: string | null;
  name: string;
  level: number;
  hp: number;
  mp: number;
  attack: number;
  defence: number;
  agility: number;
  wisdom: number;
  skills: string[];
};

export type GateMatch = {
  match: number;
  monsters: GateFighter[];
};

export type GateMember = {
  id: string;
  name: string;
  family: Family;
  rank: Rank;
  size: "S" | "L";
  /** The member's three talents in the sim, when the gate's search allowed more than the own skill. */
  talents?: string[];
};

export type GateTeam = {
  score: number;
  wins: number;
  /** Chance to win every match (or form) of this gate in the battle sim, each fought at full health. */
  clear?: number;
  /** Win chance per match (or form), in order. */
  perMatch?: number[];
  members: GateMember[];
};

export type GateWildSpot = {
  area: string;
  monster: string;
  level: number;
};

export type Gate = {
  id: string;
  order: number;
  /** Set for a story battle. Teleportal pages leave this out. */
  story?: boolean;
  /** Set for an arena class after the story. The page still uses the story card layout. */
  arena?: boolean;
  /** Category A and Category S can use every monster. Earlier gates stay on the synthesis ladder. */
  openRoster?: boolean;
  /** Eyebrow for a story battle. A teleportal builds its eyebrow from zone, portal, and category. */
  kicker?: string;
  /** Short line on the gates landing. A teleportal uses `opens`. */
  card?: string;
  portal?: number;
  zone?: number;
  title: string;
  destination: string;
  opens: string;
  category?: string;
  requirement: string;
  playerLevel: number;
  /** Party level the team search used, when it differs from playerLevel (Lucifus: 80). */
  simLevel?: number;
  /** Party level of the Metal Slime team search, when it differs (Metal Slimes make levelling easy). */
  simMetalLevel?: number;
  /** The team search gave each monster a Booster IV and III, or a parent's skill. */
  simBoosters?: boolean;
  /** The team search let each monster be small or large. */
  simSizes?: "both";
  wildLevel: number;
  wildMonster: string;
  wildAreas: string[];
  wildSpots: GateWildSpot[];
  pool: number;
  /** Talent points allowed on the innate skill.
   *  Order 1: three-point growth at playerLevel, plus 50 percent.
   *  Order 2: the same growth, plus 75 percent.
   *  Later gates: enough to finish every innate skill in the pool.
   */
  talentPoints: number;
  areas: string[];
  matches: GateMatch[];
  teams: GateTeam[];
  /** Same search with the band's Metal Slime included. Absent before that band turns on. */
  metalPool?: number;
  metalTeams?: GateTeam[];
};

export const GATES = gateRows as Gate[];

export type GateRoster = {
  id: string;
  monsters: string[];
  metalMonsters?: string[];
};

const ROSTERS = new Map((rosterRows as GateRoster[]).map((row) => [row.id, row]));

export function gateById(id: string): Gate | null {
  return GATES.find((gate) => gate.id === id) ?? null;
}

/** Monsters the search for this teleportal actually tested. */
export function gateRoster(id: string): GateRoster | null {
  return ROSTERS.get(id) ?? null;
}
