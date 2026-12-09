import { FAMILY_META, FamilyIcon } from "@/components/family-icon";
import { MonsterSprite } from "@/components/monster-sprite";
import type { monster } from "@/lib/monsters";
import { cn } from "@/lib/utils";

type LineageStats = { hp: number; mp: number; attack: number; defence: number; agility: number; wisdom: number };

/** A buildable lineage per stat and the families that build it (tools/battle/lineages.mjs). */
export type Lineage = {
  target: string;
  values: LineageStats;
  family: string;
  parent: string;
  grandparents: [string, string] | string[];
  stats?: Partial<LineageStats>;
};

/** Family label as the lineage tools write it ("Dragon", "???") → the icon's family key. */
const FAMILY_BY_LABEL = new Map(
  (Object.entries(FAMILY_META) as [keyof typeof FAMILY_META, { label: string }][]).map(([key, meta]) => [meta.label, key]),
);

/**
 * The picked lineage and how to build it: the monster is one of its own parents (allowed when no recipe applies),
 * so its other parent's family and the two grandparent families are the choices.
 */
export function LineageTree({ lineage, member, label = "Lineage" }: { lineage: Lineage; member: ReturnType<typeof monster>; label?: string }) {
  const v = lineage.values;
  const [mine, theirs] = lineage.grandparents;
  const self = (
    <span title={`${member.name} itself`} className="inline-grid size-6 place-items-center overflow-hidden rounded-md bg-parchment ring-2 ring-gold">
      <MonsterSprite id={member.id} family={member.family} size={22} alt={member.name ?? ""} />
    </span>
  );
  const fam = (name: string) => {
    const key = FAMILY_BY_LABEL.get(name);
    return key ? <FamilyIcon family={key} size="md" /> : <span className="text-[10px]">{name}</span>;
  };
  // Connector: a bracket from the node above to the centres of the two nodes below it.
  const link = "mx-auto h-1.5 w-1/2 rounded-t border-x-2 border-t-2 border-gold/60";
  return (
    <div className="mt-1.5">
      <p>
        <span className="font-display font-extrabold">{`${label}: `}</span>
        <span className="tabular-nums">
          HP {v.hp} · MP {v.mp} · Atk {v.attack} · Def {v.defence} · Agi {v.agility} · Wis {v.wisdom}
        </span>
      </p>
      <div
        className="mt-1 grid w-36 grid-cols-4 justify-items-center"
        role="img"
        aria-label={`Family tree: parents ${member.name} and any ${lineage.parent}; grandparents ${member.name} and any ${mine}, and the ${lineage.parent} and any ${theirs}`}
      >
        <div className="col-span-4">{self}</div>
        <div className={cn("col-span-4", link)} />
        <div className="col-span-2">{self}</div>
        <div className="col-span-2">{fam(lineage.parent)}</div>
        <div className={cn("col-span-2", link)} />
        <div className={cn("col-span-2", link)} />
        <div>{self}</div>
        <div>{fam(mine)}</div>
        <div>{fam(lineage.parent)}</div>
        <div>{fam(theirs)}</div>
      </div>
      <p className="mt-0.5 text-[10px] text-muted">Any monster of a family works: keep the left one as the child, no recipe needed.</p>
    </div>
  );
}
