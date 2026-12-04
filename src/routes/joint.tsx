import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Swords, Users } from "lucide-react";
import { MonsterSprite } from "@/components/monster-sprite";
import { SiteFooter } from "@/components/site-footer";
import { SynthlineWordmark } from "@/components/synthline-wordmark";
import { monster } from "@/lib/monsters";
import { PERSONALITIES, PERSONALITY_STATS, personalityBias } from "@/lib/personalities";
import { cn } from "@/lib/utils";

type BossFamily = {
  key: string;
  family: string;
  attacker: string;
  bane: string;
  damage: number;
  runnerUp: string;
  runnerUpDamage: number;
  note: string;
};

const SUPPORT = "the-archeagle-michelos";

/** Room damage is four duos over ten rounds against the stand-in boss, averaged over 24 runs. */
const FAMILIES: BossFamily[] = [
  {
    key: "unknown",
    family: "???",
    attacker: "skeleton-swordsman",
    bane: "Über Bossesbane",
    damage: 2.62,
    runnerUp: "sugarstar-slime",
    runnerUpDamage: 2.44,
    note: "The meta pick for Robbin' 'Ood.",
  },
  {
    key: "slime",
    family: "Slime",
    attacker: "chihuawyrm",
    bane: "Über Slimesbane",
    damage: 2.65,
    runnerUp: "wyrtle",
    runnerUpDamage: 2.44,
    note: "The bane unlocks at level 60.",
  },
  {
    key: "dragon",
    family: "Dragon",
    attacker: "soy-soldier",
    bane: "Über Dragonsbane",
    damage: 2.52,
    runnerUp: "tyrannoceratops",
    runnerUpDamage: 2.25,
    note: "The party wiped in about 1 run in 6. Tyrannoceratops never wiped.",
  },
  {
    key: "nature",
    family: "Nature",
    attacker: "fat-rat",
    bane: "Über Naturesbane",
    damage: 2.56,
    runnerUp: "drygon",
    runnerUpDamage: 2.35,
    note: "Rank G, so it is cheap to make.",
  },
  {
    key: "beast",
    family: "Beast",
    attacker: "dragonthorn",
    bane: "Über Beastsbane",
    damage: 2.4,
    runnerUp: "chimaera",
    runnerUpDamage: 2.34,
    note: "Rank G, so it is cheap to make.",
  },
  {
    key: "material",
    family: "Material",
    attacker: "cosmic-chimaera",
    bane: "Über Matterbane",
    damage: 2.56,
    runnerUp: "king-bubble-slime",
    runnerUpDamage: 2.38,
    note: "",
  },
  {
    key: "demon",
    family: "Demon",
    attacker: "great-argon-lizard",
    bane: "Über Demonsbane",
    damage: 2.64,
    runnerUp: "treeface",
    runnerUpDamage: 2.28,
    note: "The bane unlocks at level 60.",
  },
  {
    key: "undead",
    family: "Undead",
    attacker: "fandangow",
    bane: "Über Zombiesbane",
    damage: 2.53,
    runnerUp: "abyss-diver",
    runnerUpDamage: 2.55,
    note: "Abyss Diver ties on damage but wiped in about 1 run in 5. The bane unlocks at level 60.",
  },
];

type SkillLine = { key: string; name: string; teaches: string; or?: { key: string; name: string; teaches: string } };

type Build = {
  role: string;
  personality: string;
  skills: SkillLine[];
  accessory: { id: string; name: string };
  tip: string;
};

const SUPPORT_BUILD: Build = {
  role: "Support",
  personality: "Daredevil",
  skills: [
    {
      key: "聖鳥エルロ",
      name: "Archeagle Michelos",
      teaches: "Its own skill: Hand of God, Kazapple, Big Banga, Prezing, and Moreheal.",
    },
    {
      key: "わたぼう",
      name: "Fluffy",
      teaches:
        "Oomphle, Kabuff, Kasap, and Acceleratle. Each one helps every party at once, which builds the Team Bonus early.",
    },
    {
      key: "全体回復",
      name: "Cure-All",
      teaches: "Insulatle, Zing, Omniheal, and Hustle Dance.",
      or: { key: "神秘", name: "Mystic", teaches: "Kazing, a revive that never fails." },
    },
  ],
  accessory: { id: "crown-of-animation", name: "Crown of Animation" },
  tip: "It stays the same in every fight.",
};

const ATTACKER_BUILD: Build = {
  role: "Attacker",
  personality: "Trailblazer",
  skills: [
    { key: "クラッシャー", name: "Wrecker", teaches: "Critical Gambit at 85 points, plus attack." },
    { key: "攻撃力アップ４", name: "Attack Booster IV", teaches: "Attack +200 in total." },
    {
      key: "攻撃力アップ３",
      name: "Attack Booster III",
      teaches: "Attack +112 in total. A monster can carry it next to Attack Booster IV.",
    },
  ],
  accessory: { id: "crown-of-strength", name: "Crown of Strength" },
  tip: "Use Critical Gambit every turn. Never use Frenzy.",
};

export const Route = createFileRoute("/joint")({
  validateSearch: (search: Record<string, unknown>) => {
    const requested = typeof search.family === "string" ? search.family : "";
    return { family: FAMILIES.some((row) => row.key === requested) ? requested : "unknown" };
  },
  component: JointBattle,
});

function plannerSearch(attacker: string) {
  return { main: `${SUPPORT}*,*,${attacker}*,*`, reserve: "" };
}

function personalityChips(name: string) {
  const personality = PERSONALITIES.find((row) => row.name === name);
  if (!personality) return { slug: "", chips: [] as { label: string; points: number }[] };
  const chips = PERSONALITY_STATS.map((stat) => ({
    label: stat.label,
    points: personalityBias(personality, stat.key) * 100,
  })).filter((chip) => chip.points !== 0);
  return { slug: personality.slug, chips };
}

function SkillName({ skillKey, name }: { skillKey: string; name: string }) {
  return (
    <Link
      to="/skills"
      search={{ skill: skillKey }}
      className="font-display font-extrabold text-chrome underline decoration-gold decoration-2 underline-offset-2 hover:decoration-chrome"
    >
      {name}
    </Link>
  );
}

function Plate({ id, build, subtitle }: { id: string; build: Build; subtitle: string }) {
  const row = monster(id);
  const { slug, chips } = personalityChips(build.personality);
  const attacker = build.role === "Attacker";
  return (
    <article
      className={cn(
        "flex flex-col overflow-hidden rounded-2xl border-2 bg-parchment shadow-[0_6px_0_rgb(0_0_0_/0.25)]",
        attacker ? "border-red-800" : "border-gold",
      )}
    >
      <div className={cn("flex items-center gap-3 px-4 py-3", attacker ? "bg-red-900" : "bg-chrome")}>
        <span className="flex size-16 shrink-0 items-center justify-center rounded-xl border-2 border-gold/60 bg-parchment">
          <MonsterSprite id={row.id} family={row.family} size={56} alt="" />
        </span>
        <div className="min-w-0">
          <span className="font-display text-xs font-extrabold tracking-widest text-gold/80">
            {build.role}
          </span>
          <Link
            to="/monster"
            search={{ monster: row.id }}
            className="block font-display text-xl font-extrabold leading-tight text-gold hover:underline"
          >
            {row.name}
          </Link>
          <span className="block text-xs font-bold text-parchment">{subtitle}</span>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4 text-sm text-chrome">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/personalities"
            search={{ personality: slug }}
            className="font-display text-base font-extrabold text-chrome underline decoration-gold decoration-2 underline-offset-2 hover:decoration-chrome"
          >
            {build.personality}
          </Link>
          {chips.map((chip) => (
            <span
              key={chip.label}
              className={cn(
                "rounded-md px-1.5 py-0.5 font-display text-xs font-extrabold",
                chip.points > 0 ? "bg-focus text-focus-fg" : "bg-red-800 text-parchment",
              )}
            >
              {`${chip.label} ${chip.points > 0 ? "+" : "−"}${Math.abs(chip.points)}`}
            </span>
          ))}
        </div>

        <ol className="flex flex-col gap-2">
          {build.skills.map((skill, index) => (
            <li key={skill.key} className="flex gap-3 rounded-xl border-2 border-gold/40 bg-parchment-deep/30 px-3 py-2">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-chrome font-display text-sm font-extrabold text-gold">
                {index + 1}
              </span>
              <div className="min-w-0 leading-snug">
                <p>
                  <SkillName skillKey={skill.key} name={skill.name} />
                  {skill.or ? (
                    <>
                      <span className="mx-1.5 rounded bg-gold px-1.5 py-0.5 font-display text-xs font-extrabold text-chrome">
                        or
                      </span>
                      <SkillName skillKey={skill.or.key} name={skill.or.name} />
                    </>
                  ) : null}
                </p>
                <p className="mt-0.5 text-xs">
                  {skill.or ? `${skill.name}: ${skill.teaches} ${skill.or.name}: ${skill.or.teaches}` : skill.teaches}
                </p>
              </div>
            </li>
          ))}
        </ol>

        <p className="mt-auto">
          <span className="font-display font-extrabold">Accessory: </span>
          <Link
            to="/accessories"
            search={{ item: build.accessory.id }}
            className="font-bold underline decoration-gold decoration-2 underline-offset-2 hover:decoration-chrome"
          >
            {build.accessory.name}
          </Link>
        </p>
        <p className="text-xs font-bold">{build.tip}</p>
      </div>
    </article>
  );
}

function PlannerButton({ attacker, label }: { attacker: string; label: string }) {
  return (
    <Link
      to="/team"
      search={plannerSearch(attacker)}
      className="inline-flex min-h-11 items-center gap-2 rounded-lg border-2 border-gold bg-chrome px-4 font-display text-sm font-extrabold text-gold shadow-[0_4px_0_rgb(0_0_0_/0.25)] transition hover:-translate-y-0.5 hover:bg-chrome-hi"
    >
      <Users className="size-4" strokeWidth={3} aria-hidden />
      {label}
    </Link>
  );
}

function JointBattle() {
  const { family } = Route.useSearch();
  const navigate = useNavigate({ from: "/joint" });
  const current = FAMILIES.find((row) => row.key === family) ?? FAMILIES[0];
  const pick = (key: string) => void navigate({ search: { family: key }, replace: true, resetScroll: false });

  return (
    <div className="flex min-h-screen flex-col bg-chrome text-ink">
      <header className="chrome-bar flex min-h-14 flex-wrap items-center gap-3 px-3 py-2">
        <Link to="/" className="shrink-0 hover:brightness-110" aria-label="Synthline home">
          <SynthlineWordmark className="h-7" />
        </Link>
        <Link to="/team" search={{ main: "", reserve: "" }} className="font-display text-sm font-extrabold text-gold hover:underline">
          Team planner
        </Link>
      </header>
      <main className="stage-field min-h-0 flex-1 overflow-auto px-4 py-4">
        <div className="mx-auto flex max-w-4xl flex-col gap-4">
          <section className="rounded-2xl border-2 border-gold/40 bg-parchment-deep/40 p-4 text-sm leading-relaxed text-chrome">
            <p className="font-display text-xs font-extrabold tracking-widest text-chrome/70">Online · joint battle</p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-chrome md:text-3xl">
              Joint battle duo: Michelos + Attacker
            </h1>
            <p className="mt-2">
              Two large monsters fill all four party slots. Michelos stays the same in every fight. Pick the boss's
              family, and the Attacker changes to the monster whose Über …bane trait matches it. That trait gives three
              times the damage to that family, and only a large monster has it.
            </p>
            <div role="group" aria-label="Boss family" className="mt-3 flex flex-wrap gap-1.5">
              {FAMILIES.map((row) => {
                const on = row.key === current.key;
                return (
                  <button
                    key={row.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => pick(row.key)}
                    className={cn(
                      "min-h-11 rounded-lg border-2 px-3 font-display text-sm font-extrabold transition",
                      on ? "border-chrome bg-chrome text-gold" : "border-chrome/40 bg-parchment text-chrome hover:border-chrome",
                    )}
                  >
                    {row.family}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-extrabold text-chrome">{`Vs ${current.family} bosses`}</h2>
              <PlannerButton attacker={current.attacker} label="Open in team planner" />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Plate id={SUPPORT} build={SUPPORT_BUILD} subtitle="Large · same in every fight" />
              <Plate
                id={current.attacker}
                build={ATTACKER_BUILD}
                subtitle={`Large · rank ${monster(current.attacker).rank} · ${current.bane}`}
              />
            </div>
          </section>

          <section className="grid gap-3 sm:grid-cols-3">
            {[
              {
                title: "Spam Critical Gambit",
                body: "Never Frenzy. Frenzy can hit your own Michelos, and in a two-monster party it often does.",
              },
              {
                title: "Attacker moves second",
                body: "Keep agility off the Attacker. When it swings after Oomphle and Kabuff land, every hit gets the buffs.",
              },
              {
                title: "Match the bane",
                body: "An Attacker with the wrong family's bane does about 1.0M, against 2.4M to 2.65M with the right one.",
              },
            ].map((tip) => (
              <div key={tip.title} className="rounded-2xl border-2 border-gold/40 bg-parchment-deep/40 p-4 text-sm leading-relaxed text-chrome">
                <h3 className="flex items-center gap-2 font-display text-base font-extrabold">
                  <Swords className="size-4 text-red-800" strokeWidth={3} aria-hidden />
                  {tip.title}
                </h3>
                <p className="mt-1">{tip.body}</p>
              </div>
            ))}
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="font-display text-xl font-extrabold text-chrome">Attacker for every boss family</h2>
            <p className="text-sm leading-relaxed text-chrome">
              Every Attacker uses the same build: Wrecker, Attack Booster IV, and Attack Booster III, with Trailblazer and
              the Crown of Strength. Room damage is four of these duos over the 10-round limit, averaged over 24 runs.
            </p>
            <ul className="grid gap-2">
              {FAMILIES.map((row) => {
                const on = row.key === current.key;
                const attacker = monster(row.attacker);
                const runner = monster(row.runnerUp);
                return (
                  <li
                    key={row.key}
                    className={cn(
                      "rounded-2xl border-2 p-3 text-sm text-chrome",
                      on ? "border-chrome bg-gold/70" : "border-gold/40 bg-parchment-deep/40",
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => pick(row.key)}
                        className="w-16 shrink-0 text-left font-display text-base font-extrabold hover:underline sm:w-20"
                        aria-label={`Show the ${row.family} duo`}
                      >
                        {row.family}
                      </button>
                      <Link
                        to="/monster"
                        search={{ monster: attacker.id }}
                        className="flex min-w-0 flex-1 items-center gap-2 hover:underline"
                      >
                        <MonsterSprite id={attacker.id} family={attacker.family} size={40} alt="" />
                        <span className="min-w-0">
                          <span className="block font-display font-extrabold leading-tight">{attacker.name}</span>
                          <span className="block text-xs">{`Rank ${attacker.rank} · ${row.bane}`}</span>
                        </span>
                      </Link>
                      <span className="shrink-0 font-display text-lg font-extrabold">{`${row.damage.toFixed(2)}M`}</span>
                      <Link
                        to="/team"
                        search={plannerSearch(row.attacker)}
                        aria-label={`Open the ${row.family} duo in the team planner`}
                        className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border-2 border-chrome/50 px-3 font-display text-xs font-extrabold hover:border-chrome hover:bg-parchment"
                      >
                        <Users className="size-4" strokeWidth={3} aria-hidden />
                        <span className="hidden sm:inline">Planner</span>
                      </Link>
                    </div>
                    <p className="mt-2 text-xs leading-snug sm:pl-[5.75rem]">
                      {`Runner-up: ${runner.name} (${runner.rank}) ${row.runnerUpDamage.toFixed(2)}M.`}
                      {row.note ? ` ${row.note}` : ""}
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>

          <p className="rounded-2xl border-2 border-gold/40 bg-parchment-deep/40 p-4 text-xs leading-relaxed text-chrome">
            These numbers come from the battle simulator. The online bosses are not in the game files, so the stand-in is
            the Category S arena boss with its family changed and Robbin' 'Ood's resistances. A monster can carry Attack
            Booster III and Attack Booster IV at the same time, and both add their attack.
          </p>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
