import raw from "@/data/dqm4/Accessory.json";

export type AccessoryGrade = "Ring" | "Necklace" | "Crown";

export type AccessoryStat = "hp" | "mp" | "attack" | "defence" | "agility" | "wisdom";

export type AccessoryPlace = {
  kind: string;
  area: string;
  time: string;
  count: number;
};

export type AccessoryReward = {
  role: string;
  strength: number;
  weight: number;
};

export type Accessory = {
  id: string;
  name: string;
  nameJa: string;
  description: string;
  grade: AccessoryGrade;
  stats: Record<AccessoryStat, [number, number, number]>;
  buy: number;
  sell: number;
  shop: string;
  rewards: AccessoryReward[];
  places: AccessoryPlace[];
};

export type MaterialDrop = {
  id: string;
  name: string;
  rate: number;
  rare: boolean;
};

export type CraftMaterial = {
  id: string;
  name: string;
  nameJa: string;
  description: string | null;
  count: number;
  drops: MaterialDrop[];
};

export type CraftTrait = {
  id: string;
  key: string;
  name: string;
  nameJa: string;
  description: string;
  gold: number;
  materials: CraftMaterial[];
};

const rows = raw as unknown as { accessories: Accessory[]; traits: CraftTrait[] };

export const ACCESSORIES: Accessory[] = rows.accessories;
export const CRAFT_TRAITS: CraftTrait[] = rows.traits;

export function goldLabel(amount: number): string {
  return `${amount.toLocaleString("en-GB")} gold`;
}
