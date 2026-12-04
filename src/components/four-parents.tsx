import { Link } from "@tanstack/react-router";
import { FamilyIcon } from "@/components/family-icon";
import { MonsterSprite } from "@/components/monster-sprite";
import { RankBadge } from "@/components/rank-badge";
import { ScoutIcon } from "@/components/scout-icon";
import { SynthIcon } from "@/components/synth-icon";
import { fourParentIds, monster } from "@/lib/monsters";
import { cn } from "@/lib/utils";
import { MonsterName } from "@/components/monster-name";

function Grandparent({ id }: { id: string }) {
  const parent = monster(id);
  return (
    <li>
      <Link
        to="/monster"
        search={{ monster: parent.id }}
        className="flex min-h-11 items-center gap-2 rounded-lg border-2 border-gold/50 bg-chrome px-2 py-1 hover:bg-chrome-hi"
      >
        <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-md bg-parchment">
          <MonsterSprite id={parent.id} family={parent.family} size={36} alt="" />
        </span>
        <span className="min-w-0">
          <span className="block truncate font-display text-sm font-extrabold text-gold"><MonsterName id={parent.id} /></span>
          <span className="mt-1 flex items-center gap-1">
            <RankBadge rank={parent.rank} />
            <FamilyIcon family={parent.family} size="sm" />
            {parent.synthOnly ? <SynthIcon size="sm" /> : <ScoutIcon size="sm" />}
          </span>
        </span>
      </Link>
    </li>
  );
}

/** The four named monsters sit in the grandparent generation. Either pairing works. */
export function FourParentPlace({
  monsterId,
  tone = "card",
}: {
  monsterId: number;
  tone?: "band" | "card";
}) {
  const ids = fourParentIds(monsterId);
  if (ids.length !== 4) return null;
  const pairs = [ids.slice(0, 2), ids.slice(2, 4)];
  return (
    <section
      aria-label="Four grandparents"
      className={cn(
        "bg-chrome text-gold",
        tone === "band" && "shrink-0 border-b-[3px] border-chrome-hi px-3 py-3",
        tone === "card" && "rounded-2xl border-2 border-gold p-4",
      )}
    >
      <h2 className="font-display text-xs font-extrabold tracking-widest">Four grandparents</h2>
      <p className="mt-1 max-w-3xl text-sm font-bold text-parchment">
        Put these four in the grandparent places. Pair them either way, then synthesize the two parents. Each parent
        can be any monster.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {pairs.map((pair) => (
          <div key={pair.join(":")} className="rounded-xl border-2 border-gold/40 p-2">
            <p className="font-display text-xs font-extrabold tracking-widest text-parchment">Grandparents</p>
            <ul className="mt-2 grid gap-2">
              {pair.map((parentId) => (
                <Grandparent key={parentId} id={parentId} />
              ))}
            </ul>
            <p className="mt-2 rounded-lg border-2 border-dashed border-gold px-2 py-2 text-center font-display text-sm font-extrabold">
              Any parent
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
