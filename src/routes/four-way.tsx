import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { FamilyIcon, familyLabel } from "@/components/family-icon";
import { HaveFlag } from "@/components/have-flag";
import { MonsterSprite } from "@/components/monster-sprite";
import { RankBadge } from "@/components/rank-badge";
import { SiteFooter } from "@/components/site-footer";
import { SynthlineWordmark } from "@/components/synthline-wordmark";
import { fourLadder, type LadderParent, type LadderRow } from "@/lib/four-ladder";
import { loadFourMade, saveFourMade } from "@/lib/team-store";
import { cn } from "@/lib/utils";
import { MonsterName } from "@/components/monster-name";

export const Route = createFileRoute("/four-way")({
  head: () => ({ meta: [{ title: "Four-way synthesis · Synthline" }] }),
  component: FourWay,
});

const FILTERS = [
  { key: "all", label: "All", ranks: null },
  { key: "ba", label: "Rank B and A", ranks: ["B", "A"] },
  { key: "s", label: "Rank S", ranks: ["S"] },
  { key: "x", label: "Rank X", ranks: ["X"] },
] as const;

type FilterKey = (typeof FILTERS)[number]["key"];

const RANK_BAR: Record<string, string> = {
  B: "bg-sky-400",
  A: "bg-sky-600",
  S: "bg-blue-900",
  X: "bg-red-700",
};

const number = (value: number) => value.toLocaleString("en-US");

/** Bar length on a log scale, so 28 and 2,155 syntheses both read. */
function barWidth(synths: number, top: number) {
  return Math.max(3, (Math.log10(synths + 1) / top) * 100);
}

function anchor(row: LadderRow) {
  return `four-${row.monster.id}`;
}

function Parent({ parent }: { parent: LadderParent }) {
  const m = parent.monster;
  return (
    <li className="flex items-center gap-2">
      <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg border-2 border-gold/50 bg-parchment">
        <MonsterSprite id={m.id} family={m.family} size={44} alt="" />
      </span>
      <span className="min-w-0 text-xs leading-snug">
        <Link to="/monster" search={{ monster: m.id }} className="block font-display text-sm font-extrabold text-chrome hover:underline">
          <MonsterName id={m.id} />
        </Link>
        <span className="block text-chrome/70">{`Rank ${m.rank} · ${familyLabel(m.family)}${m.large ? " · Large" : ""}`}</span>
        {parent.synths === 0 ? (
          <span className="block font-bold text-emerald-800">{`Scout: ${parent.scout}${parent.time ? ` · ${parent.time}` : ""}`}</span>
        ) : (
          <span className="block text-chrome/80">
            {`${number(parent.synths)} synths from scratch${parent.scout ? ` · or scout: ${parent.scout}` : ""} · `}
            <Link to="/get" search={{ monster: m.id }} className="font-bold underline decoration-gold decoration-2 underline-offset-2">
              How to get
            </Link>
          </span>
        )}
      </span>
    </li>
  );
}

function Card({ row, place, made, onToggle }: { row: LadderRow; place: number; made: boolean; onToggle: () => void }) {
  const m = row.monster;
  const pairs = [row.parents.slice(0, 2), row.parents.slice(2, 4)];
  return (
    <article
      id={anchor(row)}
      className={cn(
        "flex scroll-mt-4 flex-col overflow-hidden rounded-2xl border-2 bg-parchment shadow-[0_6px_0_rgb(0_0_0_/0.25)]",
        made ? "border-emerald-700" : "border-gold",
      )}
    >
      <div className="flex items-center gap-3 bg-chrome px-4 py-3">
        <span className="w-8 shrink-0 text-center font-display text-2xl font-black text-gold">{place}</span>
        <span className="grid size-20 shrink-0 place-items-center rounded-xl border-2 border-gold/60 bg-parchment">
          <MonsterSprite id={m.id} family={m.family} size={72} alt="" />
        </span>
        <div className="min-w-0 flex-1">
          <Link to="/monster" search={{ monster: m.id }} className="block font-display text-xl font-extrabold leading-tight text-gold hover:underline">
            <MonsterName id={m.id} />
          </Link>
          <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-bold text-parchment">
            <RankBadge rank={m.rank} />
            <FamilyIcon family={m.family} size="sm" />
            {m.large ? "Large" : "Small"}
          </span>
          <span className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-gold">
            <HaveFlag checked={made} onChange={onToggle} label={made ? "Made" : "Mark as made"} />
            <Link to="/get" search={{ monster: m.id }} className="font-display text-xs font-extrabold underline decoration-2 underline-offset-2 hover:text-parchment">
              How to get
            </Link>
          </span>
        </div>
      </div>
      <dl className="grid grid-cols-3 gap-2 border-b-2 border-gold/30 px-4 py-3 text-chrome">
        <div>
          <dt className="text-xs text-chrome/70">Synths from scratch</dt>
          <dd className="font-display text-xl font-black tabular-nums">{number(row.synths)}</dd>
        </div>
        <div>
          <dt className="text-xs text-chrome/70">Monsters to scout</dt>
          <dd className="font-display text-xl font-black tabular-nums">{number(row.scouts)}</dd>
        </div>
        <div>
          <dt className="text-xs text-chrome/70">Reach</dt>
          <dd className="text-sm font-bold leading-snug">{row.reach}</dd>
        </div>
      </dl>
      <div className="grid gap-3 p-4 sm:grid-cols-2">
        {pairs.map((pair, index) => (
          <section key={index} className="rounded-xl bg-parchment-deep/50 p-3">
            <h3 className="font-display text-xs font-extrabold tracking-widest text-chrome/70">
              {index === 0 ? "One pairing" : "The other pairing"}
            </h3>
            <ul className="mt-2 grid gap-2">
              {pair.map((parent) => (
                <Parent key={parent.monster.id} parent={parent} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </article>
  );
}

function FourWay() {
  const rows = useMemo(() => fourLadder(), []);
  const top = useMemo(() => Math.log10(Math.max(...rows.map((row) => row.synths)) + 1), [rows]);
  const [made, setMade] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [hideMade, setHideMade] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    let live = true;
    loadFourMade()
      .then((ids) => {
        if (live) setMade(ids);
      })
      .catch(() => undefined)
      .finally(() => {
        if (live) setLoaded(true);
      });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!confirming) return;
    const timer = window.setTimeout(() => setConfirming(false), 4000);
    return () => window.clearTimeout(timer);
  }, [confirming]);

  const update = (next: string[]) => {
    setMade(next);
    void saveFourMade(next).catch(() => undefined);
  };
  const toggle = (id: string) => update(made.includes(id) ? made.filter((item) => item !== id) : [...made, id]);
  const reset = () => {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setConfirming(false);
    update([]);
  };

  const ranks = FILTERS.find((item) => item.key === filter)?.ranks ?? null;
  const placed = rows.map((row, index) => ({ row, place: index + 1 }));
  const shown = placed.filter(
    ({ row }) => (!ranks || (ranks as readonly string[]).includes(row.monster.rank)) && !(hideMade && made.includes(row.monster.id)),
  );
  const madeCount = rows.filter((row) => made.includes(row.monster.id)).length;
  const ticks = [1, 10, 100, 1000].filter((tick) => Math.log10(tick + 1) <= top);

  return (
    <div className="flex min-h-screen flex-col bg-chrome text-ink">
      <header className="chrome-bar flex min-h-14 flex-wrap items-center gap-3 px-3 py-2">
        <Link to="/" className="shrink-0 hover:brightness-110" aria-label="Synthline home">
          <SynthlineWordmark className="h-7" />
        </Link>
        <Link to="/get" search={{}} className="font-display text-sm font-extrabold text-gold hover:underline">
          How to get
        </Link>
      </header>
      <main className="stage-field min-h-0 flex-1 overflow-auto px-4 py-4">
        <div className="mx-auto flex max-w-5xl flex-col gap-4">
          <section className="rounded-2xl border-2 border-gold/40 bg-parchment-deep/40 p-4 text-sm leading-relaxed text-chrome">
            <p className="font-display text-xs font-extrabold tracking-widest text-chrome/70">Synthesis · four grandparents</p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-chrome md:text-3xl">Four-way synthesis, easiest first</h1>
            <p className="mt-2 max-w-3xl">
              {`All ${rows.length} monsters that need four named grandparents. Synthesize any two of them into any monster, the other two into another, then synthesize those two. `}
              <b>Synths from scratch</b> is the fewest syntheses to make it when you own nothing, with every parent bred
              fresh. Ties go to the one you can finish earlier in the story. Monsters you already own, or can take from the
              Mole Hole after the story, cut the count a lot.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <div role="group" aria-label="Rank" className="flex flex-wrap gap-1.5">
                {FILTERS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={filter === item.key}
                    onClick={() => setFilter(item.key)}
                    className={cn(
                      "min-h-11 rounded-lg border-2 px-3 font-display text-sm font-extrabold transition",
                      filter === item.key ? "border-chrome bg-chrome text-gold" : "border-chrome/40 bg-parchment text-chrome hover:border-chrome",
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                aria-pressed={hideMade}
                onClick={() => setHideMade((value) => !value)}
                className={cn(
                  "min-h-11 rounded-lg border-2 px-3 font-display text-sm font-extrabold transition",
                  hideMade ? "border-chrome bg-chrome text-gold" : "border-chrome/40 bg-parchment text-chrome hover:border-chrome",
                )}
              >
                Hide made
              </button>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <p className="font-display font-extrabold" aria-live="polite">
                {loaded ? `${madeCount} of ${rows.length} made` : "Loading your marks…"}
              </p>
              <div className="h-3 min-w-32 flex-1 overflow-hidden rounded-full bg-parchment ring-2 ring-chrome/30">
                <div className="h-full rounded-full bg-emerald-700 transition-[width]" style={{ width: `${(madeCount / rows.length) * 100}%` }} />
              </div>
              <button
                type="button"
                onClick={reset}
                disabled={madeCount === 0 && !confirming}
                className={cn(
                  "min-h-11 rounded-lg border-2 px-3 font-display text-sm font-extrabold transition disabled:opacity-40",
                  confirming ? "border-red-800 bg-red-800 text-white" : "border-chrome/40 bg-parchment text-chrome hover:border-chrome",
                )}
              >
                {confirming ? "Tap again to clear every mark" : "Reset all"}
              </button>
            </div>
          </section>

          <section aria-label="Ladder" className="rounded-2xl border-2 border-gold bg-parchment p-3 text-chrome">
            <ol className="grid gap-1">
              {shown.map(({ row, place }) => {
                const done = made.includes(row.monster.id);
                return (
                  <li key={row.monster.id}>
                    <a
                      href={`#${anchor(row)}`}
                      className="grid grid-cols-[1.75rem_2.5rem_minmax(0,1fr)_4rem] items-center gap-x-3 gap-y-1 rounded-lg px-2 py-1 hover:bg-parchment-deep/60 md:grid-cols-[1.75rem_2.5rem_minmax(9rem,14rem)_minmax(0,1fr)_4rem]"
                    >
                      <span className="text-right font-display text-sm font-black text-chrome/60">{place}</span>
                      <MonsterSprite id={row.monster.id} family={row.monster.family} size={40} alt="" />
                      <span className="min-w-0 leading-tight">
                        <span className={cn("block truncate font-display text-sm font-extrabold", done && "text-emerald-800")}>
                          {done ? "✓ " : null}
                          <MonsterName id={row.monster.id} />
                        </span>
                        <span className="block text-xs text-chrome/70">{`Rank ${row.monster.rank} · ${familyLabel(row.monster.family)}`}</span>
                      </span>
                      <span className="col-span-3 col-start-2 row-start-2 h-3 md:col-span-1 md:col-start-4 md:row-start-1">
                        <span
                          className={cn("block h-full rounded-full", RANK_BAR[row.monster.rank] ?? "bg-sky-400", done && "opacity-40")}
                          style={{ width: `${barWidth(row.synths, top)}%` }}
                        />
                      </span>
                      <span className="text-right font-display text-sm font-black tabular-nums md:col-start-5">{number(row.synths)}</span>
                    </a>
                  </li>
                );
              })}
            </ol>
            <div className="mt-1 hidden grid-cols-[1.75rem_2.5rem_minmax(9rem,14rem)_minmax(0,1fr)_4rem] gap-x-3 px-2 text-xs text-chrome/60 md:grid">
              <span className="relative col-start-4 h-4">
                {ticks.map((tick) => (
                  <span key={tick} className="absolute -translate-x-1/2" style={{ left: `${barWidth(tick, top)}%` }}>
                    {number(tick)}
                  </span>
                ))}
              </span>
              <span className="text-right">synths</span>
            </div>
            {shown.length === 0 ? <p className="p-3 text-sm font-bold">Nothing left to show. Turn off Hide made to see them all.</p> : null}
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            {shown.map(({ row, place }) => (
              <Card key={row.monster.id} row={row} place={place} made={made.includes(row.monster.id)} onToggle={() => toggle(row.monster.id)} />
            ))}
          </div>

          <p className="rounded-2xl border-2 border-gold/40 bg-parchment-deep/40 p-4 text-xs leading-relaxed text-chrome">
            Counts follow the cheapest route in the recipe data: fewest syntheses first, then the earliest story area, then
            the fewest scouts. "Scout" is the earliest story area where that monster appears in the field. "Reach" is the
            furthest area you need for every base monster in the cheapest tree. Your marks stay on this device.
          </p>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
