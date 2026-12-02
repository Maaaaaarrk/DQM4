import gateRows from "@/data/dqm4/Gate.json";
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
};

export type GateTeam = {
  score: number;
  wins: number;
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
  portal: number;
  zone: number;
  title: string;
  destination: string;
  opens: string;
  category: string;
  requirement: string;
  playerLevel: number;
  wildLevel: number;
  wildMonster: string;
  wildAreas: string[];
  wildSpots: GateWildSpot[];
  pool: number;
  /** Talent points spent on the innate skill: three-point growth at playerLevel, plus 25 percent. */
  talentPoints: number;
  areas: string[];
  matches: GateMatch[];
  teams: GateTeam[];
  /** Same search with the band's Metal Slime included. Absent before that band turns on. */
  metalPool?: number;
  metalTeams?: GateTeam[];
};

export const GATES = gateRows as Gate[];

export function gateById(id: string): Gate | null {
  return GATES.find((gate) => gate.id === id) ?? null;
}
