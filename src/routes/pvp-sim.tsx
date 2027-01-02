import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import aiData from "@/data/dqm4/PvpAiTeams.json";
import pvpData from "@/data/dqm4/PvpTeams.json";
import styleData from "@/data/dqm4/PvpTeamStyle.json";
import { FamilyIcon } from "@/components/family-icon";
import { LineageTree, type Lineage } from "@/components/lineage-tree";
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
  /** Lineage per stat: HP, MP, attack, defence, agility, wisdom. */
  lineage?: number[];
  /** The simplest family tree that gives that lineage, when one is known. */
  lineageTree?: Lineage;
  actionsPerTurn: { min: number; max: number };
  traits: string[];
  /** AI-generated teams only: the battle strategy, and the moves set to High or Never use (the rest are Normal). */
  ai?: { strategy: number; high: string[]; never: string[] };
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
  /** Weighted, counting only the most recent matches (recentMatches): a team not met in them counts 0. */
  recent: number;
  /** Matches it was met in among the most recent ones. */
  recentSeen: number;
  members: PvpMember[];
};
type Pvp = {
  mode: "tournament";
  generated: string;
  /** Our team's real ranked record with these monsters, and the highest rank it reached. */
  ourReal?: { wins: number; losses: number; from: string; to: string; peak: string | null; peakAt: string | null; bestPoints: number } | null;
  matches: number;
  teams: number;
  /** How many of the latest matches the recent weighted score counts, and the time of the first. */
  recentMatches: number;
  recentFrom: string | null;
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

/** Teams the simulator search came up with. Nobody was seen running them, so they stay out of the ranking. */
type AiTeam = Pick<PvpTeam, "simple" | "weighted" | "recent" | "members"> & { control?: boolean };
const AI = aiData as unknown as { generated: string; opponents: number; seeds: number; ours: Pick<PvpTeam, "simple" | "weighted" | "recent">; list: AiTeam[] };
/** The game's battle strategies, by the simulator's index. */
const STRATEGIES = ["Show No Mercy", "Mix It Up", "Support Me", "Focus on Healing", "Don't Use Skills"];

/** Linked from the PvP landing (/pvp), like the other PvP pages. */
export const Route = createFileRoute("/pvp-sim")({
  head: () => ({ meta: [{ title: "Top PvP teams · Synthline" }] }),
  component: PvpGuide,
});

const num = (value: number | null | undefined) => (value == null ? "—" : value.toLocaleString("en-US"));
const pct = (value: number) => `${Math.round(value * 100)}%`;
const LINK = "underline decoration-gold decoration-2 underline-offset-2 hover:decoration-chrome";

type Scoring = "simple" | "weighted";
type Window = "all" | "recent";
/** A team's win rate under the scoring and match window (the window only changes the weighted score). */
const scoreOf = (team: Pick<PvpTeam, "simple" | "weighted" | "recent">, scoring: Scoring, window: Window) =>
  scoring === "simple" ? team.simple : window === "recent" ? team.recent : team.weighted;
const scoreLabel = (scoring: Scoring, window: Window) =>
  scoring === "simple" ? "simple" : window === "recent" ? `weighted, last ${num(PVP.recentMatches)}` : "weighted";
type Filter = "all" | "selfless" | "plain" | "control";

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

/** Team styles from the moves each team was seen using in its matches (Selflessness, or status moves). */
const STYLE = styleData as { controlMoves: string[]; selflessPerMatch: number; controlPerMatch: number; teams: Record<string, string[]>; ours: Record<string, string[]> };
const styleOf = (team: PvpTeam): string[] => {
  if (team.ours) return STYLE.ours[team.members.map((m) => m.id).sort().join(",")] ?? [];
  return STYLE.teams[team.key ?? ""] ?? [];
};
const hasSelfless = (team: PvpTeam) => styleOf(team).includes("selfless");
const fits = (team: PvpTeam, filter: Filter) =>
  filter === "all" ? true : filter === "selfless" ? hasSelfless(team) : filter === "plain" ? !hasSelfless(team) : styleOf(team).includes("control");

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
  const accessory = member.accessory ? ACCESSORIES.find((a) => a.id === member.accessory)?.name : null;
  const { monsterTraits, skillTraits } = traitSources(member);
  return (
    <div className="rounded-xl border-2 border-gold/40 bg-parchment/70 p-3 text-xs leading-relaxed">
      <Link to="/monster" search={{ monster: m.id }} className="font-display text-sm font-extrabold hover:underline">
        <MonsterName id={m.id} />
      </Link>
      {member.lineageTree?.parent ? (
        <LineageTree lineage={member.lineageTree} member={m} />
      ) : member.lineage?.length === 6 ? (
        <p className="mt-1">
          <span className="font-display font-extrabold">Lineage: </span>
          <span className="tabular-nums">
            HP {member.lineage[0]} · MP {member.lineage[1]} · Atk {member.lineage[2]} · Def {member.lineage[3]} · Agi {member.lineage[4]} · Wis{" "}
            {member.lineage[5]}
          </span>
        </p>
      ) : null}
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
      {member.ai ? (
        <p className="mt-1.5">
          <span className="font-display font-extrabold">Strategy: </span>
          {STRATEGIES[member.ai.strategy]}
          {member.ai.high.length ? (
            <>
              <br />
              <span className="font-display font-extrabold">High use: </span>
              {member.ai.high.join(", ")}
            </>
          ) : null}
          {member.ai.never.length ? (
            <>
              <br />
              <span className="font-display font-extrabold">Never use: </span>
              {member.ai.never.join(", ")}
            </>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}

function TeamRow({ team, place, scoring, window }: { team: PvpTeam; place: number; scoring: Scoring; window: Window }) {
  const [open, setOpen] = useState(false);
  const main = scoreOf(team, scoring, window);
  const other = scoring === "simple" ? scoreOf(team, "weighted", window) : team.simple;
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
          {team.ours && PVP.ourReal ? (
            <span className="text-[11px] font-bold">
              {`Real ranked record ${num(PVP.ourReal.wins)}W ${num(PVP.ourReal.losses)}L (${pct(PVP.ourReal.wins / (PVP.ourReal.wins + PVP.ourReal.losses))})${PVP.ourReal.peak ? `, reached ${PVP.ourReal.peak}` : ""}`}
            </span>
          ) : null}
          <RateBar rate={main} label={scoreLabel(scoring, window)} />
          <span className="text-[11px] font-bold text-muted">
            {scoring === "simple" ? "Weighted" : "Simple"} {pct(other)}
            {team.ours ? "" : ` · seen ${num(team.seen)} ${team.seen === 1 ? "time" : "times"}`}
            {team.ours || window !== "recent" ? "" : `, ${num(team.recentSeen)} in the last ${num(PVP.recentMatches)}`}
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

function AiTeamRow({ team, scoring, window }: { team: AiTeam; scoring: Scoring; window: Window }) {
  const [open, setOpen] = useState(false);
  const other = scoring === "simple" ? scoreOf(team, "weighted", window) : team.simple;
  return (
    <li className="rounded-2xl border-2 border-dashed border-gold bg-parchment-deep/30 p-2.5 sm:p-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="grid w-full items-center gap-2 text-left lg:grid-cols-[1fr_16rem]"
      >
        <span className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-4">
          {team.members.map((m) => (
            <MemberChip key={m.id} member={m} />
          ))}
        </span>
        <span className="flex flex-col gap-1">
          <span className="flex flex-wrap gap-1">
            <span className="rounded bg-red-700 px-2 py-0.5 font-display text-[11px] font-extrabold tracking-wide text-parchment">
              AI generated · untested
            </span>
            {team.control ? (
              <span className="rounded border border-gold px-2 py-0.5 font-display text-[11px] font-extrabold tracking-wide">
                Control
              </span>
            ) : null}
          </span>
          <RateBar rate={scoreOf(team, scoring, window)} label={scoreLabel(scoring, window)} />
          <span className="text-[11px] font-bold text-muted">
            {scoring === "simple" ? "Weighted" : "Simple"} {pct(other)} · {open ? "hide" : "show"} builds
          </span>
        </span>
      </button>
      {open ? (
        <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {team.members.map((m) => (
            <MemberDetail key={m.id} member={m} gearSeen />
          ))}
        </div>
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
  const [matchWindow, setWindow] = useState<Window>("all");
  const ranked = useMemo(
    () =>
      [...PVP.list]
        .sort(
          (a, b) =>
            scoreOf(b, scoring, matchWindow) - scoreOf(a, scoring, matchWindow) ||
            (scoring === "simple" ? scoreOf(b, "weighted", matchWindow) - scoreOf(a, "weighted", matchWindow) : b.simple - a.simple),
        )
        .map((team, i) => ({ team, place: i + 1 })),
    [scoring, matchWindow],
  );
  const shown = ranked.filter(({ team }) => fits(team, filter));
  const aiTeams = useMemo(
    () => [...AI.list].sort((a, b) => scoreOf(b, scoring, matchWindow) - scoreOf(a, scoring, matchWindow)),
    [scoring, matchWindow],
  );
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
              {`Every team in the ranking was observed in live ranked PvP matches: ${num(PVP.matches)} matches, ${num(PVP.teams - 1)} different lineups, plus our own team. Each plays with the stats, skills, personality and plus seen in its match, and ${num(PVP.fullTeams - 1)} of them with the accessory and workshop traits seen too. Then every team played every other team in the battle simulator. The AI-generated teams are listed apart and marked.`}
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
            <Tile value={ours ? `#${ours.place}` : "—"} label={`our team, ${scoreLabel(scoring, matchWindow)} scoring`} />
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
              label={`#1: ${pct(scoreOf(best, scoring, matchWindow))} ${scoreLabel(scoring, matchWindow)} win rate`}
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
              seen 5 times counts 5 and a team seen once counts 1, and our own team counts 10: it rewards beating what people actually run.{" "}
              {`Matches "Last ${num(PVP.recentMatches)}" weights each opponent by the latest ${num(PVP.recentMatches)} matches only${PVP.recentFrom ? ` (from ${PVP.recentFrom.slice(0, 10)})` : ""}, to follow what people run now: a team not met in them counts 0, so wins and losses against it don't move that score. Every team is still listed.`}{" "}
              Tap a team for each monster's stats, skills, personality, accessory and traits.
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
            {scoring === "weighted" ? (
              <Choice
                label="Matches"
                value={matchWindow}
                onChange={setWindow}
                options={[
                  { key: "all", label: "All", count: PVP.matches },
                  { key: "recent", label: `Last ${num(PVP.recentMatches)}` },
                ]}
              />
            ) : null}
            <Choice
              label="Teams"
              value={filter}
              onChange={setFilter}
              options={[
                { key: "all", label: "All", count: PVP.list.length },
                { key: "selfless", label: "With Selfless", count: PVP.list.filter(hasSelfless).length },
                { key: "plain", label: "Without Selfless", count: PVP.list.filter((t) => !hasSelfless(t)).length },
                { key: "control", label: "Control", count: PVP.list.filter((t) => fits(t, "control")).length },
              ]}
            />
            <p className="basis-full text-xs text-muted">
              {`With Selfless: seen casting Selflessness at least once every ${1 / STYLE.selflessPerMatch} matches. Control: seen casting sleep, confusion, paralysis, poison, stun, Dazzle, Fizzle, Black Light or Death Dance moves at least ${STYLE.controlPerMatch} times a match.`}
            </p>
          </div>

          <section>
            <h2 className="font-display text-2xl font-extrabold">AI-generated teams</h2>
            <p className="mb-3 max-w-3xl text-sm leading-relaxed text-muted">
              {`An AI search built these ${AI.list.length} teams in the simulator. None has been played in a ranked match, so they have no place in the ranking below. Each played ${num(AI.opponents)} teams ${AI.seeds} times. Treat a few points of win rate as a tie. The rates use the same simulator as the ranking below, where our own team scores ${pct(scoreOf(AI.ours, scoring, matchWindow))}. Teams tagged Control are the best found that lean on status moves such as sleep, confusion and paralysis.`}
            </p>
            <ol className="flex flex-col gap-2.5">
              {aiTeams.map((team) => (
                <AiTeamRow key={team.members.map((m) => `${m.id}${m.size}`).join()} team={team} scoring={scoring} window={matchWindow} />
              ))}
            </ol>
          </section>

          <h2 className="font-display text-2xl font-extrabold">Teams seen in ranked</h2>
          <ol className="flex flex-col gap-2.5">
            {shown
              .filter(({ place }) => place <= TOP)
              .map(({ team, place }) => (
                <TeamRow key={team.key ?? "ours"} team={team} place={place} scoring={scoring} window={matchWindow} />
              ))}
            {ours && ours.place > TOP && shown.includes(ours) ? (
              <TeamRow key="ours-pinned" team={ours.team} place={ours.place} scoring={scoring} window={matchWindow} />
            ) : null}
          </ol>

          <section className="rounded-2xl border-2 border-gold/50 bg-parchment-deep/30 p-4">
            <h2 className="font-display text-2xl font-extrabold">Who keeps showing up</h2>
            <p className="mb-3 text-sm text-muted">{`Appearances across the top ${TOP} teams, ${scoreLabel(scoring, matchWindow)} scoring.`}</p>
            <Bars rows={popular} />
          </section>

          {shown.some(({ place }) => place > TOP) ? (
            <>
              <h2 className="font-display text-2xl font-extrabold">Every other team</h2>
              <ol className="flex flex-col gap-2.5">
                {shown
                  .filter(({ place }) => place > TOP)
                  .map(({ team, place }) => (
                    <TeamRow key={team.key ?? "ours"} team={team} place={place} scoring={scoring} window={matchWindow} />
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
                <b className="font-extrabold">Rules matched to observed hits.</b> Damage, crits, dodges and resistances
                follow formulas checked hit by hit against observed battles. Traits and skills use the game&apos;s online
                chances for network battles.
              </li>
              <li>
                <b className="font-extrabold">The game&apos;s own move choice.</b> Every monster picks its moves the way
                the game&apos;s AI does, with its usage settings: ours as we set them, and each opponent&apos;s own where
                they are known. Other opponents favor the moves they were observed using and play their species&apos;
                usual strategy where enough were recorded, such as Evil Sir Leopold set to disrupt, so it mostly stuns.
              </li>
              <li>
                <b className="font-extrabold">Confusion.</b> A confused monster never takes a normal turn: it cowers or
                attacks anyone, its own side included.
              </li>
              <li>
                <b className="font-extrabold">Selflessness takes the team&apos;s hits.</b> Enemy moves go to the shield,
                team-wide ones included, and it takes each hit at ×1.25. Attackers and moves that ignore cover still reach
                everyone. Crag moves such as Kacraggle go off at the start of the next round.
              </li>
              <li>
                <b className="font-extrabold">Pinpoint Punch.</b> Selflessness covers it and it can be dodged. It only skips
                the target&apos;s touch and counter traits; Metal Skin and other damage traits still count.
              </li>
              <li>
                <b className="font-extrabold">Turn order.</b> Monsters act by the kind of move first (shields and support
                before attacks), then by agility, with a little randomness.
              </li>
              <li>
                <b className="font-extrabold">No draws.</b> A battle still going after round 10 goes to the side with more
                knockouts, then the side with more HP left.
              </li>
              <li>
                <b className="font-extrabold">Simulator.</b> Every trait with a figure in the game files is modeled. A few
                details are still assumptions, and opponents whose settings are unknown may play differently than they
                really do. Treat a few points of win rate as a tie.
              </li>
            </ul>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
