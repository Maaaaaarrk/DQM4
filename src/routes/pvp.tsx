import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import pvpData from "@/data/dqm4/PvpTeams.json";
import { FamilyIcon, familyLabel } from "@/components/family-icon";
import { RankBadge } from "@/components/rank-badge";
import { MonsterName } from "@/components/monster-name";
import { MonsterSprite } from "@/components/monster-sprite";
import { PvpNav } from "@/components/pvp-nav";
import { SiteFooter } from "@/components/site-footer";
import { SynthlineWordmark } from "@/components/synthline-wordmark";
import { ACCESSORIES, CRAFT_TRAITS } from "@/lib/accessories";
import { PERSONALITIES, PERSONALITY_STATS } from "@/lib/personalities";
import { monster, SKILLS, TRAITS } from "@/lib/monsters";
import { cn } from "@/lib/utils";

type Stats = {
  hp: number;
  mp: number;
  attack: number;
  defence: number;
  agility: number;
  wisdom: number;
};
type PvpMember = {
  id: string;
  size: string;
  defaultSize: string;
  variant: string | null;
  /** The skill sets seen on it, in the game's order. */
  skills: string[];
  personality: string | null;
  plus: number | null;
  accessory: string | null;
  accessoryTraits: string[];
  stats: Stats;
  actionsPerTurn: { min: number; max: number };
  traits: string[];
};
type PvpTeam = {
  /** Species ids, sorted, joined by "," (the PvP seen page's ?team=); null for our own team. */
  key: string | null;
  ours: boolean;
  /** true: played exactly as seen (stats, skills, accessory, traits). false: its gear wasn't seen; gear is the sim's pick. */
  full: boolean;
  gear: string | null;
  /** Matches it was met in. */
  seen: number;
  /** Win rate against every other team, each counted once. */
  simple: number;
  /** Win rate with each opponent counted by how many matches it was met in. */
  weighted: number;
  members: PvpMember[];
};
type Pvp = {
  mode: "tournament";
  generated: string;
  matches: number;
  teams: number;
  fullTeams: number;
  gearSearched: number;
  gearOptions: string[];
  seeds: number;
  gearSeeds: number;
  battles: number;
  seconds: number;
  list: PvpTeam[];
};
const PVP = pvpData as unknown as Pvp;

/** Not linked from the home page, like the other PvP pages. */
export const Route = createFileRoute("/pvp")({
  component: PvpGuide,
});

const num = (value: number | null | undefined) => (value == null ? "—" : value.toLocaleString("en-US"));
const pct = (value: number) => `${Math.round(value * 100)}%`;
const LINK = "underline decoration-gold decoration-2 underline-offset-2 hover:decoration-chrome";

type Scoring = "simple" | "weighted";
type Filter = "all" | "selfless" | "plain";

/** The family colors from styles.css, inline: a theme variable no class uses is not in the built CSS. */
const FAMILY_COLOR: { [family: string]: string } = {
  slime: "#2f9e6a",
  dragon: "#c94b3c",
  nature: "#5a9c32",
  beast: "#c4842a",
  material: "#6a7b8c",
  demon: "#8b4cb0",
  undead: "#4a8a8a",
  boss: "#6a4218",
};
const familyColor = (family: string) => FAMILY_COLOR[family] ?? FAMILY_COLOR.boss;

const hasSelfless = (team: PvpTeam) => team.members.some((m) => m.variant === "selfless");

/** A personality's growth changes, e.g. "Attack +2, HP −1"; empty when it changes nothing. */
function personalityChanges(name: string) {
  const p = PERSONALITIES.find((x) => x.name === name);
  if (!p) return "";
  return PERSONALITY_STATS.filter((s) => p[s.key] !== 0)
    .sort((a, b) => p[b.key] - p[a.key])
    .map((s) => `${s.label} ${p[s.key] > 0 ? "+" : "−"}${Math.abs(p[s.key])}`)
    .join(", ");
}

/** English skill set name → its key, for the Skills page's ?skill= link. */
const SKILL_KEY_BY_NAME = new Map(Object.entries(SKILLS).map(([key, s]) => [s.name, key]));

function SkillLink({ name }: { name: string }) {
  const key = SKILL_KEY_BY_NAME.get(name);
  if (!key) return <>{name}</>;
  return (
    <Link to="/skills" search={{ skill: key }} className={LINK}>
      {name}
    </Link>
  );
}

/** A build's traits split by source: the species' own (large: only at large size), and the rest. */
function traitSources(member: PvpMember) {
  const m = monster(member.id);
  const own = new Map((m?.traits ?? []).map((t) => [TRAITS[t.key]?.name ?? t.key, t]));
  const monsterTraits: { name: string; large: boolean }[] = [];
  const skillTraits: string[] = [];
  for (const trait of member.traits) {
    const mine = own.get(trait);
    if (mine) monsterTraits.push({ name: trait, large: mine.largeOnly });
    else skillTraits.push(trait);
  }
  return { monsterTraits, skillTraits };
}

function Tile({ value, label, wide }: { value: React.ReactNode; label: string; wide?: boolean }) {
  return (
    <div className={cn("rounded-xl border-2 border-gold/40 bg-chrome-hi/60 px-3 py-2.5", wide && "col-span-2")}>
      <p className="font-display text-xl font-extrabold leading-tight text-gold md:text-2xl">{value}</p>
      <p className="mt-0.5 text-xs font-bold text-parchment/80">{label}</p>
    </div>
  );
}

function RateBar({ rate, label }: { rate: number; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-parchment-deep">
        <div className="absolute inset-y-0 left-0 bg-focus" style={{ width: `${rate * 100}%` }} />
      </div>
      <span className="w-24 shrink-0 text-right font-display text-xs font-extrabold tabular-nums">
        {pct(rate)} <span className="font-bold text-muted">{label}</span>
      </span>
    </div>
  );
}

function MemberChip({ member }: { member: PvpMember }) {
  const m = monster(member.id);
  return (
    <div
      className="flex min-w-0 items-center gap-2 rounded-lg border-l-4 bg-parchment-deep/70 py-1.5 pl-1.5 pr-2"
      style={{ borderLeftColor: familyColor(m.family) }}
    >
      <MonsterSprite id={m.id} family={m.family} size={44} alt="" />
      <div className="min-w-0">
        <p className="font-display text-sm font-extrabold leading-tight">
          <MonsterName id={m.id} />
        </p>
        <p className="mt-1 flex items-center gap-1.5 text-xs font-bold text-muted">
          <span
            className="rounded bg-size-badge px-1 font-display text-[10px] font-extrabold text-white"
            title={member.size === "L" ? "Large" : "Small"}
          >
            {member.size}
          </span>
          <FamilyIcon family={m.family} size="sm" />
          <RankBadge rank={m.rank} />
          {member.variant === "selfless" ? <span>Selfless only</span> : null}
        </p>
      </div>
    </div>
  );
}

function MemberDetail({ member, gearSeen }: { member: PvpMember; gearSeen: boolean }) {
  const m = monster(member.id);
  const s = member.stats;
  const acts = member.actionsPerTurn;
  const accessory = member.accessory ? ACCESSORIES.find((a) => a.id === member.accessory)?.name : null;
  const { monsterTraits, skillTraits } = traitSources(member);
  return (
    <div className="rounded-xl border-2 border-gold/40 bg-parchment/70 p-3 text-xs leading-relaxed">
      <Link to="/monster" search={{ monster: m.id }} className="font-display text-sm font-extrabold hover:underline">
        <MonsterName id={m.id} />
      </Link>
      <p className="text-muted">
        {member.size === "L" ? "Large" : "Small"}
        {member.size !== member.defaultSize ? " (not its default)" : ""} · {familyLabel(m.family)} rank {m.rank} ·{" "}
        {acts.min === acts.max ? `${acts.max} action${acts.max > 1 ? "s" : ""}` : `${acts.min}–${acts.max} actions`} a turn
      </p>
      <dl className="mt-1 grid grid-cols-6 gap-x-2 tabular-nums">
        {(
          [
            ["HP", s.hp],
            ["MP", s.mp],
            ["Atk", s.attack],
            ["Def", s.defence],
            ["Agi", s.agility],
            ["Wis", s.wisdom],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted">{label}</dt>
            <dd className="text-right font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-1.5 font-display font-extrabold">Skills</p>
      {member.skills.length ? (
        <ol className="list-decimal pl-4">
          {member.skills.map((skill, index) => (
            <li key={`${skill}-${index}`}>
              <SkillLink name={skill} />
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-muted">Not seen.</p>
      )}
      {member.variant === "selfless" ? <p className="text-muted">Casts only Selflessness, as seen in its matches.</p> : null}
      {member.personality || member.plus != null ? (
        <p className="mt-1">
          <span className="font-display font-extrabold">Personality: </span>
          {member.personality ?? "—"}
          {member.personality && personalityChanges(member.personality) ? `, ${personalityChanges(member.personality)}` : ""}
          {member.plus != null ? ` · +${member.plus}` : ""}
        </p>
      ) : null}
      {accessory && member.accessory ? (
        <p className="mt-1">
          <span className="font-display font-extrabold">Accessory: </span>
          <Link to="/accessories" search={{ item: member.accessory }} className={LINK}>
            {accessory}
          </Link>
          {member.accessoryTraits.length ? (
            <>
              {" {"}
              {member.accessoryTraits.map((name, i) => {
                const trait = CRAFT_TRAITS.find((t) => t.name === name);
                return (
                  <span key={name}>
                    {i ? ", " : ""}
                    {trait ? (
                      <Link to="/accessories" search={{ item: trait.id }} className={LINK}>
                        {name}
                      </Link>
                    ) : (
                      name
                    )}
                  </span>
                );
              })}
              {"}"}
            </>
          ) : null}
          {gearSeen ? null : <span className="text-muted"> (not seen: the simulator's pick)</span>}
        </p>
      ) : null}
      {monsterTraits.length ? (
        <p className="mt-1.5">
          <span className="font-display font-extrabold">Monster Traits: </span>
          {monsterTraits.map((t, i) => (
            <span key={t.name}>
              {i ? ", " : ""}
              {t.name}
              {t.large ? <span className="text-muted" title="Only when the monster is large"> (L)</span> : null}
            </span>
          ))}
        </p>
      ) : null}
      {skillTraits.length ? (
        <p className="mt-1">
          <span className="font-display font-extrabold">Skill Traits: </span>
          {skillTraits.join(", ")}
        </p>
      ) : null}
    </div>
  );
}

function TeamRow({ team, place, scoring }: { team: PvpTeam; place: number; scoring: Scoring }) {
  const [open, setOpen] = useState(false);
  const main = scoring === "simple" ? team.simple : team.weighted;
  const other = scoring === "simple" ? team.weighted : team.simple;
  return (
    <li
      className={cn(
        "rounded-2xl border-2 p-2.5 sm:p-3",
        team.ours ? "border-gold bg-parchment-deep/60" : place === 1 ? "border-gold bg-parchment-deep/30" : "border-gold/40 bg-parchment-deep/30",
      )}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="grid w-full grid-cols-[2.5rem_1fr] items-center gap-2 text-left lg:grid-cols-[2.5rem_1fr_16rem]"
      >
        <span className="text-center font-display text-2xl font-extrabold text-rank">{place}</span>
        <span className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-4">
          {team.members.map((m, index) => (
            <MemberChip key={`${m.id}-${index}`} member={m} />
          ))}
        </span>
        <span className="col-span-2 flex flex-col gap-1 lg:col-span-1">
          {team.ours ? <span className="font-display text-base font-extrabold">Our team</span> : null}
          <RateBar rate={main} label={scoring === "simple" ? "simple" : "weighted"} />
          <span className="text-[11px] font-bold text-muted">
            {scoring === "simple" ? "Weighted" : "Simple"} {pct(other)}
            {team.ours ? "" : ` · seen ${num(team.seen)} ${team.seen === 1 ? "time" : "times"}`}
            {team.full ? "" : " · gear not seen"} · {open ? "hide" : "show"} builds
          </span>
        </span>
      </button>
      {open ? (
        <>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {team.members.map((m, index) => (
              <MemberDetail key={`${m.id}-${index}`} member={m} gearSeen={team.full} />
            ))}
          </div>
          {team.key ? (
            <p className="mt-2 text-xs font-bold">
              <Link to="/pvp-seen" search={{ team: team.key }} className={LINK}>
                This team on the PvP teams seen page
              </Link>
              , with every skill set seen on it.
            </p>
          ) : null}
        </>
      ) : null}
    </li>
  );
}

function Bars({ rows }: { rows: { id: string; label: string; n: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <div className="flex flex-col gap-1.5">
      {rows.map((r) => {
        const m = monster(r.id);
        return (
          <div key={r.label} className="grid grid-cols-[2.25rem_minmax(7rem,12rem)_1fr_2rem] items-center gap-2 text-sm">
            <MonsterSprite id={m.id} family={m.family} size={32} alt="" />
            <span className="font-bold leading-tight">{r.label}</span>
            <span className="h-2.5 overflow-hidden rounded-full bg-parchment-deep">
              <span
                className="block h-full rounded-full"
                style={{ width: `${(r.n / max) * 100}%`, background: familyColor(m.family) }}
              />
            </span>
            <span className="text-right font-display font-extrabold tabular-nums">{r.n}</span>
          </div>
        );
      })}
    </div>
  );
}

/** A segmented control. */
function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { key: T; label: string; count?: number }[];
  onChange: (key: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      <span className="w-20 font-display text-xs font-extrabold tracking-widest text-muted">{label.toUpperCase()}</span>
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          aria-pressed={value === o.key}
          onClick={() => onChange(o.key)}
          className={cn(
            "rounded-lg border-2 px-3 py-1.5 font-display text-sm font-extrabold",
            value === o.key ? "border-chrome bg-chrome text-gold" : "border-gold bg-parchment text-chrome hover:bg-parchment-deep",
          )}
        >
          {o.label}
          {o.count != null ? <span className="opacity-70"> {o.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

const TOP = 25;

function PvpGuide() {
  const [scoring, setScoring] = useState<Scoring>("weighted");
  const [filter, setFilter] = useState<Filter>("all");
  const ranked = useMemo(
    () =>
      [...PVP.list]
        .sort((a, b) => (scoring === "simple" ? b.simple - a.simple || b.weighted - a.weighted : b.weighted - a.weighted || b.simple - a.simple))
        .map((team, i) => ({ team, place: i + 1 })),
    [scoring],
  );
  const shown = ranked.filter(({ team }) => (filter === "all" ? true : filter === "selfless" ? hasSelfless(team) : !hasSelfless(team)));
  const best = ranked[0].team;
  const ours = ranked.find(({ team }) => team.ours);
  const popular = useMemo(() => {
    const counts = new Map<string, { id: string; label: string; n: number }>();
    for (const { team } of ranked.slice(0, TOP))
      for (const m of team.members) {
        const label = `${monster(m.id).name}${m.variant === "selfless" ? " (Selfless only)" : ""}`;
        const row = counts.get(label) ?? { id: m.id, label, n: 0 };
        row.n += 1;
        counts.set(label, row);
      }
    return [...counts.values()].sort((a, b) => b.n - a.n).slice(0, 10);
  }, [ranked]);

  return (
    <div className="flex min-h-screen flex-col bg-chrome text-ink">
      <header className="chrome-bar flex min-h-14 flex-wrap items-center gap-2 px-3 py-2">
        <Link to="/" className="shrink-0 hover:brightness-110" aria-label="Synthline home">
          <SynthlineWordmark className="h-7" />
        </Link>
        <PvpNav />
      </header>

      <div role="note" className="border-b-4 border-red-900 bg-red-700 px-4 py-3 text-parchment">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-1">
          <span className="rounded bg-parchment px-2 py-0.5 font-display text-sm font-extrabold tracking-widest text-red-800">
            SIMULATOR
          </span>
          <p className="text-sm font-bold leading-snug md:text-base">
            The battle simulator is not a 1:1 copy of the game, but an honest attempt at it. Treat these rankings as a
            guide, not a guarantee.
          </p>
        </div>
      </div>

      <section className="border-b-4 border-gold bg-chrome px-4 py-6 text-parchment md:py-8">
        <div className="mx-auto grid max-w-6xl gap-5 lg:grid-cols-[1fr_28rem]">
          <div>
            <p className="font-display text-xs font-extrabold tracking-widest text-gold/80">Ranked · observed live PvP matches</p>
            <h1 className="mt-1 font-display text-3xl font-extrabold leading-tight text-gold md:text-5xl">Top PvP teams</h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed">
              {`Every team here was observed in live ranked PvP matches: ${num(PVP.matches)} matches, ${num(PVP.teams - 1)} different lineups, plus our own team. Each plays with the stats, skills, personality and plus seen in its match, and ${num(PVP.fullTeams - 1)} of them with the accessory and workshop traits seen too. Then every team played every other team in the battle simulator.`}
            </p>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed">
              <Link to="/pvp-seen" className="underline decoration-gold decoration-2 underline-offset-2 hover:text-gold">
                Every team seen
              </Link>
              , most seen first, and{" "}
              <Link to="/pvp-rank" className="underline decoration-gold decoration-2 underline-offset-2 hover:text-gold">
                the teams seen at each leaderboard position
              </Link>
              .
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
            <Tile value={num(PVP.matches)} label="live ranked matches observed" />
            <Tile value={num(PVP.teams)} label="teams, ours included" />
            <Tile value={num(PVP.battles)} label="battles simulated" />
            <Tile value={ours ? `#${ours.place}` : "—"} label={`our team, ${scoring} scoring`} />
            <Tile
              wide
              value={
                <span className="text-lg md:text-xl">
                  {best.members.map((m, index) => (
                    <span key={`${m.id}-${index}`}>
                      {index > 0 ? " + " : null}
                      <MonsterName id={m.id} />
                    </span>
                  ))}
                </span>
              }
              label={`#1: ${pct(scoring === "simple" ? best.simple : best.weighted)} ${scoring} win rate`}
            />
          </div>
        </div>
      </section>

      <main className="stage-field min-h-0 flex-1 px-4 py-5">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 text-chrome">
          <section className="rounded-2xl border-2 border-gold/50 bg-parchment-deep/40 p-4 text-sm leading-relaxed">
            <h2 className="font-display text-xl font-extrabold">How to read it</h2>
            <p className="mt-1">
              <b className="font-extrabold">Simple</b> is the win rate against every other team, each counted once.{" "}
              <b className="font-extrabold">Weighted</b> counts each opponent by how often it was met in live matches, so a team
              seen 5 times counts 5 and a team seen once counts 1, and our own team counts 10: it rewards beating what people actually run. Tap a team for
              each monster's stats, skills, personality, accessory and traits.
            </p>
          </section>

          <div className="grid gap-2">
            <Choice
              label="Scoring"
              value={scoring}
              onChange={setScoring}
              options={[
                { key: "weighted", label: "Weighted" },
                { key: "simple", label: "Simple" },
              ]}
            />
            <Choice
              label="Teams"
              value={filter}
              onChange={setFilter}
              options={[
                { key: "all", label: "All", count: PVP.list.length },
                { key: "selfless", label: "With Selfless", count: PVP.list.filter(hasSelfless).length },
                { key: "plain", label: "Without Selfless", count: PVP.list.filter((t) => !hasSelfless(t)).length },
              ]}
            />
          </div>

          <ol className="flex flex-col gap-2.5">
            {shown
              .filter(({ place }) => place <= TOP)
              .map(({ team, place }) => (
                <TeamRow key={team.key ?? "ours"} team={team} place={place} scoring={scoring} />
              ))}
            {ours && ours.place > TOP && shown.includes(ours) ? (
              <TeamRow key="ours-pinned" team={ours.team} place={ours.place} scoring={scoring} />
            ) : null}
          </ol>

          <section className="rounded-2xl border-2 border-gold/50 bg-parchment-deep/30 p-4">
            <h2 className="font-display text-2xl font-extrabold">Who keeps showing up</h2>
            <p className="mb-3 text-sm text-muted">{`Appearances across the top ${TOP} teams, ${scoring} scoring.`}</p>
            <Bars rows={popular} />
          </section>

          {shown.some(({ place }) => place > TOP) ? (
            <>
              <h2 className="font-display text-2xl font-extrabold">Every other team</h2>
              <ol className="flex flex-col gap-2.5">
                {shown
                  .filter(({ place }) => place > TOP)
                  .map(({ team, place }) => (
                    <TeamRow key={team.key ?? "ours"} team={team} place={place} scoring={scoring} />
                  ))}
              </ol>
            </>
          ) : null}

          <section className="rounded-2xl border-2 border-gold/50 bg-parchment/80 p-4 text-sm leading-relaxed">
            <h2 className="font-display text-2xl font-extrabold">How it was made</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                <b className="font-extrabold">Observe.</b>{" "}
                {`${num(PVP.matches)} live ranked matches, recording every opposing team. A team is its monsters; when the same monsters were met more than once, the latest match with the most complete data is the one played.`}
              </li>
              <li>
                <b className="font-extrabold">Played as seen.</b>{" "}
                {`${num(PVP.fullTeams)} teams, ours included, were seen with everything: base stats, skills, personality, plus, accessory and workshop traits. They play exactly as seen.`}
              </li>
              <li>
                <b className="font-extrabold">Gear round.</b>{" "}
                {`${num(PVP.gearSearched)} teams were met before accessories could be recorded. Each tried ${PVP.gearOptions.length} of the most common real crown and trait sets on the whole team against the fully seen teams, and kept its best. Their accessory is marked as the simulator's pick.`}
              </li>
              <li>
                <b className="font-extrabold">Round robin.</b>{" "}
                {`Every team played every other team ${PVP.seeds} times, half on each side: ${num(PVP.battles)} battles in all, counting the gear round.`}
              </li>
            </ul>
          </section>

          <section className="rounded-2xl border-2 border-gold/50 bg-parchment/80 p-4 text-sm leading-relaxed">
            <h2 className="font-display text-2xl font-extrabold">Rules and limits</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                <b className="font-extrabold">Shields play as shields.</b> A monster seen casting Selflessness only casts
                Selflessness. Selflessness takes moves aimed at one monster and dances; other team-wide moves still reach
                everyone. With two shields up, the first to cast takes every hit, and a dance that knocks it out lands
                nothing more.
              </li>
              <li>
                <b className="font-extrabold">Monsters play the moves they were seen using.</b> Every monster seen acting in
                live matches picks its moves by how often it used each one there, not by the simulator's own choice; a
                monster never seen acting uses the simulator's AI. Checked against 227 live matches, this predicted our win
                rate within a few points, where the simulator's own move choice was 10 points high.
              </li>
              <li>
                <b className="font-extrabold">Pinpoint Punch ignores traits.</b> It hits the whole enemy team past
                Selflessness and through every trait (counters, dodges, Last Legs), except a metal slime's Metal Skin, which
                still cuts it, as seen in live matches.
              </li>
              <li>
                <b className="font-extrabold">Crag moves are set up.</b> Kacraggle and the rest of the Crag family go off at the
                start of the next round. A monster that has one casts it whenever it is worth at least half its best other move,
                as players do: two or three set behind Selfless shields land before the other side moves.
              </li>
              <li>
                <b className="font-extrabold">Magical Moment.</b> Its figures are read as a 60% spell crit chance at half HP
                and 80% at a quarter, so a caster left on 1 HP lands most spells at the 999 cap, as seen in game.
              </li>
              <li>
                <b className="font-extrabold">On-hit traits roll once an action.</b> Weedy Touch and the touch traits get one roll
                for a whole attack, however many times it hits.
              </li>
              <li>
                <b className="font-extrabold">No draws.</b> A battle still going after round 10 goes to the side with more
                knockouts, then the side with more HP left.
              </li>
              <li>
                <b className="font-extrabold">Simulator.</b> Every trait with a figure in the game files is modeled, and traits
                and skills use the online chance the game stores for network battles. Figures the files do not hold are
                assumptions, and the AI picks the best expected move, not perfect play. Treat a few points of win rate as a tie.
              </li>
            </ul>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
