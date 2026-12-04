import { MONSTERS } from "@/lib/monsters";

/** The Monster Library number shown after a monster's name. Null for wildcards and anything without one. */
export function monsterNumber(id: string | null | undefined): number | null {
  if (!id) return null;
  return MONSTERS[id]?.number ?? null;
}

/** Plain-text label for places that cannot hold markup, such as a select option. */
export function monsterLabel(id: string, name?: string): string {
  const number = monsterNumber(id);
  const shown = name ?? MONSTERS[id]?.name ?? id;
  return number == null ? shown : `${shown} #${number}`;
}
