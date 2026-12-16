import { FAMILY_META, FamilyIcon } from "@/components/family-icon";
import { MonsterSprite } from "@/components/monster-sprite";
import { monsterLabel } from "@/lib/monster-label";
import { MONSTERS, type monster } from "@/lib/monsters";
import { cn } from "@/lib/utils";

type LineageStats = { hp: number; mp: number; attack: number; defence: number; agility: number; wisdom: number };

/** One slot of the tree: a species (id), or any monster of a family. */
export type LineageNode = { family: string; id?: string };

/** A buildable lineage per stat and the family tree that builds it. */
export type Lineage = {
  target: string;
  values: LineageStats;
  family: string;
  /** Parents, then grandparents (the first two under the first parent). */
  tree?: { parents: LineageNode[]; grandparents: LineageNode[] };
  /** Older data: the monster is one of its own parents, with parent and grandparent families. */
  parent?: string;
  grandparents?: [string, string] | string[];
  stats?: Partial<LineageStats>;
};

/** Family label as the lineage data writes it ("Dragon", "???") → the icon's family key. */
const FAMILY_BY_LABEL = new Map(
  (Object.entries(FAMILY_META) as [keyof typeof FAMILY_META, { label: string }][]).map(([key, meta]) => [meta.label, key]),
);

/** The tree, from either data shape. */
function treeOf(lineage: Lineage, member: ReturnType<typeof monster>) {
  if (lineage.tree) return lineage.tree;
  const self: LineageNode = { family: lineage.family, id: member.id };
  const parent: LineageNode = { family: lineage.parent ?? "" };
  const [mine, theirs] = lineage.grandparents ?? [];
  return { parents: [self, parent], grandparents: [self, { family: mine ?? "" }, parent, { family: theirs ?? "" }] };
}

const nodeText = (n: LineageNode) => (n.id ? monsterLabel(n.id) : `any ${n.family}`);

/** The picked lineage and the family tree that builds it: species show their portrait, free slots their family. */
export function LineageTree({ lineage, member, label = "Lineage" }: { lineage: Lineage; member: ReturnType<typeof monster>; label?: string }) {
  const v = lineage.values;
  const { parents, grandparents } = treeOf(lineage, member);
  const slot = (n: LineageNode, i: number) => {
    const row = n.id ? MONSTERS[n.id] : undefined;
    if (row) {
      const self = n.id === member.id;
      return (
        <span
          key={i}
          title={self ? `${row.name} itself` : monsterLabel(row.id)}
          className={cn("inline-grid size-6 place-items-center overflow-hidden rounded-md bg-parchment", self ? "ring-2 ring-gold" : "ring-1 ring-gold/60")}
        >
          <MonsterSprite id={row.id} family={row.family} size={22} alt={row.name ?? ""} />
        </span>
      );
    }
    const key = FAMILY_BY_LABEL.get(n.family);
    return (
      <span key={i} title={`any ${n.family}`}>
        {key ? <FamilyIcon family={key} size="md" /> : <span className="text-[10px]">{n.family}</span>}
      </span>
    );
  };
  // Connector: a bracket from the node above to the centres of the two nodes below it.
  const link = "mx-auto h-1.5 w-1/2 rounded-t border-x-2 border-t-2 border-gold/60";
  const madeFromRecipe = parents.every((p) => p.id !== member.id);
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
        aria-label={`Family tree: parents ${parents.map(nodeText).join(" and ")}; grandparents ${nodeText(grandparents[0])} and ${nodeText(grandparents[1])}, then ${nodeText(grandparents[2])} and ${nodeText(grandparents[3])}`}
      >
        <div className="col-span-4">{slot({ family: lineage.family, id: member.id }, 0)}</div>
        <div className={cn("col-span-4", link)} />
        {parents.map((p, i) => (
          <div key={i} className="col-span-2">
            {slot(p, i)}
          </div>
        ))}
        <div className={cn("col-span-2", link)} />
        <div className={cn("col-span-2", link)} />
        {grandparents.map((g, i) => (
          <div key={i}>{slot(g, i)}</div>
        ))}
      </div>
      {madeFromRecipe ? <p className="mt-0.5 text-[11px] opacity-80">Synthesize {member.name} last, from its recipe.</p> : null}
    </div>
  );
}
