import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import pvpData from "@/data/dqm4/PvpTeams.json";
import { FAMILY_META, FamilyIcon, familyLabel } from "@/components/family-icon";
import { RankBadge } from "@/components/rank-badge";
import { MonsterName } from "@/components/monster-name";
import { MonsterSprite } from "@/components/monster-sprite";
import { SiteFooter } from "@/components/site-footer";
import { SynthlineWordmark } from "@/components/synthline-wordmark";
import { ACCESSORIES, CRAFT_TRAITS } from "@/lib/accessories";
import { PERSONALITIES, PERSONALITY_STATS } from "@/lib/personalities";
import { monster, SKILLS, TRAITS } from "@/lib/monsters";
import { cn } from "@/lib/utils";

type Role = "attack" | "heal" | "support" | "selfless";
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
  role: Role;
  /** Every skill tree by name, the first being the own skill unless ownSkill is false (full builds only). */
  skills?: string[] | null;
  ownSkill?: boolean;
  boosters: string[];
  personality?: string | null;
  accessory: string | null;
  accessoryTraits?: string[];
  /** Moves turned off in the game's action list, so the AI never picks them. */
  actionsOff?: string[];
  stats: Stats;
  actionsPerTurn: { min: number; max: number };
  traits: string[];
  topActions: { name: string; share: number }[];
  /** The lineage pass's pick: a buildable lineage per stat, the families that build it, and the stats it gives. */
  lineage?: {
    target: string;
    values: Stats;
    family: string;
    parent: string;
    grandparents: [string, string];
    stats: Stats;
  };
};
type WinRecord = { rate: number; wins: number | null; draws: number | null; games: number };
type PvpTeam = {
  rank: number;
  score: number;
  /** The pin rule that kept this lineup in the final round: selfless, metal, or species@size. */
  pin?: string;
  robin: WinRecord & { rounds: number };
  field: WinRecord | null;
  /** Lineage pass: the same games vs every finalist, at the search's flat lineage (before) and the picked lineage (after). */
  lineage?: { before: WinRecord; after: WinRecord };
  /** observed mode: average win rate against the observed teams that beat us. */
  lostTo?: number | null;
  members: PvpMember[];
};
type Pvp = {
  generated: string | null;
  /** own: each monster plays its own skill only. full: any skills, personality, crown, and workshop traits. */
  mode?: "own" | "full" | "observed";
  /** observed mode: the ranked matches and teams the list was tested against. */
  observed?: { matches: number; teams: number; lossWeight: number; candidates: number; tuned: number; seeds: number; battles: number; seconds: number };
  title?: string;
  /** Which monsters the run took in, when it is not every species. */
  scope?: string;
  /** A run still being checked: the page says so in a banner. */
  draft?: boolean;
  rules?: { oneHitSkills: boolean; chanceColumn: "ally" | "network"; pins?: { name: string; count: number }[] | null };
  /** The lineage pass: how many of the listed teams it covered, and whether its round robin set the list's rates and order. */
  lineagePass?: { teams: number; field: number; seeds: number; ranks: boolean; generated: string };
  eligible: number | null;
  process?: {
    name: string;
    battles: number | null;
    seconds: number | null;
    changed?: number | null;
    teams?: number | null;
  }[];
  stages: {
    builds: number | null;
    searches: number;
    population: number | null;
    generations: number | null;
    teamsTried: number;
    finalistsPerSearch: (number | null)[];
    finalTeams: number;
    field: number | null;
    seeds: number | null;
    battles: number | null;
    finalBattles: number | null;
  };
  teams: PvpTeam[];
  finalCounts: { id: string; selfless: boolean; n: number }[];
};
const PVP = pvpData as unknown as Pvp;
const FULL = PVP.mode === "full";
const OBSERVED = PVP.mode === "observed";

/** Not linked from the home page: the simulator's PvP ranking is still experimental. */
export const Route = createFileRoute("/pvp")({
  component: PvpGuide,
});

/** Seconds as "1hr 10min", "45min", or "30s" under a minute. */
const duration = (seconds: number) => {
  const minutes = Math.round(seconds / 60);
  if (minutes < 1) return `${Math.round(seconds)}s`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest}min`;
  return rest ? `${hours}hr ${rest}min` : `${hours}hr`;
};

const num = (value: number | null | undefined) =>
  value == null ? "—" : value.toLocaleString("en-US");
const pct = (value: number) => `${Math.round(value * 100)}%`;

const ROLE_TAG: { [key in Role]: { label: string; className: string } } = {
  attack: { label: "ATK", className: "bg-red-700 text-parchment" },
  heal: { label: "HEAL", className: "bg-emerald-700 text-parchment" },
  support: { label: "BUFF", className: "bg-violet-700 text-parchment" },
  selfless: { label: "SELF", className: "bg-sky-700 text-parchment" },
};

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

function familyColor(family: string) {
  return FAMILY_COLOR[family] ?? FAMILY_COLOR.boss;
}

function RoleTag({ role }: { role: Role }) {
  const tag = ROLE_TAG[role];
  return (
    <span
      className={cn(
        "rounded px-1 py-px font-display text-[10px] font-extrabold tracking-wide",
        tag.className,
      )}
    >
      {tag.label}
    </span>
  );
}

function hasSelfless(team: PvpTeam) {
  return team.members.some((m) => m.variant === "selfless");
}

const METALS = new Set(["metal-slime", "liquid-metal-slime", "metal-king-slime", "gem-slime"]);
function isMetalOnly(team: PvpTeam) {
  return team.members.every((m) => METALS.has(m.id) && m.variant !== "selfless");
}

/** A pin rule's name for people: why this lineup was kept in the final round. */
function pinLabel(pin: string) {
  if (pin === "selfless") return "Kept in the final: Selfless slime";
  if (pin === "metal") return "Kept in the final: metal slimes only";
  const [id, size] = pin.split("@");
  return `Kept in the final: ${monster(id)?.name ?? id}${size === "L" ? " (large)" : size === "S" ? " (small)" : ""}`;
}

const LINK = "underline decoration-gold decoration-2 underline-offset-2 hover:decoration-chrome";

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

/** A skill set name that opens its card on the Skills page; plain text if the name is unknown. */
function SkillLink({ name }: { name: string }) {
  const key = SKILL_KEY_BY_NAME.get(name);
  if (!key) return <>{name}</>;
  return (
    <Link
      to="/skills"
      search={{ skill: key }}
      className="underline decoration-gold decoration-2 underline-offset-2 hover:decoration-chrome"
    >
      {name}
    </Link>
  );
}

/**
 * A build's traits split by source. Monster traits are the species' own (large: only at large size).
 * Skill traits are learned from a skill set; skill.number is its place in the build's skill list.
 * A trait matching neither is listed with the skill traits, without a number.
 */
function traitSources(member: PvpMember, m: ReturnType<typeof monster>) {
  const own = new Map((m?.traits ?? []).map((t) => [TRAITS[t.key]?.name ?? t.key, t]));
  const bySkill = (member.skills ?? []).map((name, index) => {
    const key = SKILL_KEY_BY_NAME.get(name) ?? "";
    const learned = new Set(
      (key ? SKILLS[key]?.learns ?? [] : []).filter((l) => l.kind === "trait").map((l) => l.name),
    );
    return { name, key, number: index + 1, learned };
  });
  const monsterTraits: { name: string; large: boolean }[] = [];
  const skillTraits: { name: string; skill: { name: string; key: string; number: number } | null }[] = [];
  for (const trait of member.traits) {
    const mine = own.get(trait);
    const skill = bySkill.find((s) => s.learned.has(trait));
    if (mine) monsterTraits.push({ name: trait, large: mine.largeOnly });
    else skillTraits.push({ name: trait, skill: skill && skill.key ? skill : null });
  }
  return { monsterTraits, skillTraits };
}

function Tile({ value, label, wide }: { value: React.ReactNode; label: string; wide?: boolean }) {
  return (
    <div
      className={cn(
        "rounded-xl border-2 border-gold/40 bg-chrome-hi/60 px-3 py-2.5",
        wide && "col-span-2",
      )}
    >
      <p className="font-display text-xl font-extrabold leading-tight text-gold md:text-2xl">
        {value}
      </p>
      <p className="mt-0.5 text-xs font-bold text-parchment/80">{label}</p>
    </div>
  );
}

function RateBar({ record, tone }: { record: WinRecord; tone: "robin" | "field" }) {
  const win = record.wins != null ? record.wins / record.games : record.rate;
  const draw = record.draws != null ? record.draws / record.games : 0;
  return (
    <div className="flex items-center gap-2">
      <div className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-parchment-deep">
        <div
          className={cn(
            "absolute inset-y-0 left-0",
            tone === "robin" ? "bg-focus" : "bg-gold-ring",
          )}
          style={{ width: `${win * 100}%` }}
        />
        <div
          className="absolute inset-y-0 opacity-60"
          style={{
            left: `${win * 100}%`,
            width: `${draw * 100}%`,
            backgroundImage:
              "repeating-linear-gradient(135deg, var(--color-muted) 0 3px, transparent 3px 6px)",
          }}
        />
      </div>
      <span className="w-24 shrink-0 text-right font-display text-xs font-extrabold tabular-nums">
        {pct(win)} W{draw ? <span className="font-bold text-muted"> · {pct(draw)} D</span> : null}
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
        <p className="flex flex-wrap items-center gap-1 font-display text-sm font-extrabold leading-tight">
          <MonsterName id={m.id} />
          <RoleTag role={member.role} />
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

/** Family label as the lineage pass writes it ("Dragon", "???") → the icon's family key. */
const FAMILY_BY_LABEL = new Map(
  (Object.entries(FAMILY_META) as [keyof typeof FAMILY_META, { label: string }][]).map(([key, meta]) => [meta.label, key]),
);

/**
 * The picked lineage and how to build it: the monster is one of its own parents (allowed when no recipe applies),
 * so its other parent's family and the two grandparent families are the choices.
 */
function LineageLine({ lineage, member }: { lineage: NonNullable<PvpMember["lineage"]>; member: ReturnType<typeof monster> }) {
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
        <span className="font-display font-extrabold">Lineage: </span>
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

function MemberDetail({ member }: { member: PvpMember }) {
  const m = monster(member.id);
  const s = member.lineage?.stats ?? member.stats;
  const acts = member.actionsPerTurn;
  const accessory = member.accessory
    ? ACCESSORIES.find((a) => a.id === member.accessory)?.name
    : null;
  return (
    <div className="rounded-xl border-2 border-gold/40 bg-parchment/70 p-3 text-xs leading-relaxed">
      <Link
        to="/monster"
        search={{ monster: m.id }}
        className="font-display text-sm font-extrabold hover:underline"
      >
        <MonsterName id={m.id} />
      </Link>
      <p className="text-muted">
        {member.size === "L" ? "Large" : "Small"}
        {member.size !== member.defaultSize ? " (not its default)" : ""} · {familyLabel(m.family)}{" "}
        rank {m.rank} ·{" "}
        {acts.min === acts.max
          ? `${acts.max} action${acts.max > 1 ? "s" : ""}`
          : `${acts.min}–${acts.max} actions`}{" "}
        a turn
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
      {member.lineage ? <LineageLine lineage={member.lineage} member={m} /> : null}
      <p className="mt-1.5 font-display font-extrabold">Build</p>
      {member.skills?.length ? (
        <ol className="list-decimal pl-4">
          {member.skills.map((skill, index) => (
            <li key={`${skill}-${index}`}>
              <SkillLink name={skill} />
              {index === 0 && member.ownSkill !== false ? (
                <span className="text-muted"> · own skill</span>
              ) : null}
            </li>
          ))}
        </ol>
      ) : member.variant === "selfless" ? (
        <p>Selflessness only</p>
      ) : (
        <p>
          {[m.skill ?? "Own skill", ...member.boosters].map((key, index) => (
            <span key={`${key}-${index}`}>
              {index ? ", " : ""}
              <SkillLink name={SKILLS[key]?.name ?? key} />
            </span>
          ))}
        </p>
      )}
      {member.variant === "selfless" && member.skills?.length ? (
        <p className="text-muted">Casts only Selflessness.</p>
      ) : null}
      {member.personality ? (
        <p className="mt-1">
          <span className="font-display font-extrabold">Personality: </span>
          {member.personality}
          {personalityChanges(member.personality) ? `, ${personalityChanges(member.personality)}` : ""}
        </p>
      ) : null}
      {accessory && member.accessory ? (
        <p className="mt-1">
          <span className="font-display font-extrabold">Accessory: </span>
          <Link to="/accessories" search={{ item: member.accessory }} className={LINK}>
            {accessory}
          </Link>
          {member.accessoryTraits?.length ? (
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
        </p>
      ) : null}
      {member.actionsOff?.length ? (
        <p className="mt-1">
          <span className="font-display font-extrabold">Turned off: </span>
          {member.actionsOff.join(", ")}
        </p>
      ) : null}
      {member.topActions.length ? (
        <>
          <p className="mt-1.5 font-display font-extrabold">Most used</p>
          <p>
            {member.topActions.map((a) => `${a.name} ${Math.round(a.share * 100)}%`).join(" · ")}
          </p>
        </>
      ) : null}
      {member.traits.length
        ? (() => {
            const { monsterTraits, skillTraits } = traitSources(member, m);
            return (
              <>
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
                    {skillTraits.map((t, i) => (
                      <span key={t.name}>
                        {i ? ", " : ""}
                        {t.name}
                        {t.skill ? (
                          <>
                            {" ("}
                            <Link
                              to="/skills"
                              search={{ skill: t.skill.key }}
                              title={`From skill ${t.skill.number}, ${t.skill.name}`}
                              className="underline decoration-gold decoration-2 underline-offset-2 hover:decoration-chrome"
                            >
                              {t.skill.number}
                            </Link>
                            {")"}
                          </>
                        ) : null}
                      </span>
                    ))}
                  </p>
                ) : null}
              </>
            );
          })()
        : null}
    </div>
  );
}

function TeamRow({ team }: { team: PvpTeam }) {
  const [open, setOpen] = useState(false);
  return (
    <li
      className={cn(
        "rounded-2xl border-2 bg-parchment-deep/30 p-2.5 sm:p-3",
        team.rank === 1 ? "border-gold" : "border-gold/40",
      )}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="grid w-full grid-cols-[2.5rem_1fr] items-center gap-2 text-left lg:grid-cols-[2.5rem_1fr_16rem]"
      >
        <span className="font-display text-2xl font-extrabold text-rank">{team.rank}</span>
        <span className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-4">
          {team.members.map((m, index) => (
            <MemberChip key={`${m.id}-${index}`} member={m} />
          ))}
        </span>
        <span className="col-span-2 flex flex-col gap-1 lg:col-span-1">
          <RateBar record={team.robin} tone="robin" />
          {team.field ? <RateBar record={team.field} tone="field" /> : null}
          {team.lineage ? (
            <span className="text-[11px] font-bold">
              With lineage: {pct(team.lineage.before.rate)} → {pct(team.lineage.after.rate)} vs finalists
            </span>
          ) : null}
          {team.pin ? (
            <span className="w-fit rounded bg-sky-700 px-1.5 py-px font-display text-[10px] font-extrabold tracking-wide text-parchment">
              {pinLabel(team.pin)}
            </span>
          ) : null}
          <span className="text-[11px] font-bold text-muted">
            {OBSERVED
              ? `vs observed teams${team.lostTo != null ? ` · ${pct(team.lostTo)} vs the teams that beat us` : ""} · `
              : `vs finalists · vs field · ${team.robin.rounds} rounds avg · score ${pct(team.score)} · `}
            {open ? "hide" : "show"} builds
          </span>
        </span>
      </button>
      {open ? (
        <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {team.members.map((m, index) => (
            <MemberDetail key={`${m.id}-${index}`} member={m} />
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
          <div
            key={r.label}
            className="grid grid-cols-[2.25rem_minmax(7rem,12rem)_1fr_2rem] items-center gap-2 text-sm"
          >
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

type Filter = "all" | "selfless" | "plain" | "metal";

function PvpGuide() {
  const [filter, setFilter] = useState<Filter>("all");
  const shown = useMemo(
    () =>
      PVP.teams.filter((t) =>
        filter === "all" ? true : filter === "selfless" ? hasSelfless(t) : filter === "metal" ? isMetalOnly(t) : !hasSelfless(t),
      ),
    [filter],
  );
  const best = PVP.teams[0];
  const st = PVP.stages;
  const popular = useMemo(() => {
    const counts = new Map<string, { id: string; label: string; n: number }>();
    for (const t of PVP.teams.slice(0, 25))
      for (const m of t.members) {
        const label = `${monster(m.id).name}${m.variant === "selfless" ? " (Selfless only)" : ""}`;
        const row = counts.get(label) ?? { id: m.id, label, n: 0 };
        row.n += 1;
        counts.set(label, row);
      }
    return [...counts.values()].sort((a, b) => b.n - a.n).slice(0, 10);
  }, []);
  const finalRows = PVP.finalCounts.map((c) => ({
    id: c.id,
    label: `${monster(c.id).name}${c.selfless ? " (Selfless only)" : ""}`,
    n: c.n,
  }));
  const filters: { key: Filter; label: string; count: number }[] = [
    { key: "all", label: "All teams", count: PVP.teams.length },
    {
      key: "selfless",
      label: "With a Selfless slime",
      count: PVP.teams.filter(hasSelfless).length,
    },
    {
      key: "plain",
      label: "Without Selfless",
      count: PVP.teams.filter((t) => !hasSelfless(t)).length,
    },
    { key: "metal", label: "Metal slimes only", count: PVP.teams.filter(isMetalOnly).length },
  ].filter((f) => f.key !== "metal" || f.count > 0) as { key: Filter; label: string; count: number }[];

  return (
    <div className="flex min-h-screen flex-col bg-chrome text-ink">
      <header className="chrome-bar flex min-h-14 flex-wrap items-center gap-2 px-3 py-2">
        <Link to="/" className="shrink-0 hover:brightness-110" aria-label="Synthline home">
          <SynthlineWordmark className="h-7" />
        </Link>
      </header>

      {PVP.draft ? (
        <div role="note" className="border-b-4 border-red-900 bg-red-700 px-4 py-3 text-parchment">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-1">
            <span className="rounded bg-parchment px-2 py-0.5 font-display text-sm font-extrabold tracking-widest text-red-800">
              DRAFT
            </span>
            <p className="text-sm font-bold leading-snug md:text-base">
              Work in progress. This list comes from a new simulator run that is still being checked, and the
              teams, builds, and rankings will change. Don't treat it as final.
            </p>
          </div>
        </div>
      ) : null}

      <section className="border-b-4 border-gold bg-chrome px-4 py-6 text-parchment md:py-8">
        <div className="mx-auto grid max-w-6xl gap-5 lg:grid-cols-[1fr_28rem]">
          <div>
            <p className="font-display text-xs font-extrabold tracking-widest text-gold/80">
              {PVP.draft ? "Draft · battle simulator" : "Experimental · battle simulator"}
            </p>
            <h1 className="mt-1 font-display text-3xl font-extrabold leading-tight text-gold md:text-5xl">
              {PVP.title ?? "Top PvP teams"}
            </h1>
            {OBSERVED && PVP.observed ? (
              <p className="mt-3 max-w-2xl text-sm leading-relaxed">
                {`Built from what ranked players actually run. We played ${num(PVP.observed.matches)} ranked matches and recorded every opposing team: ${num(PVP.observed.teams)} different lineups with their monsters, skills, personalities and plus values. Each team below was then played against all of them in the battle simulator, with the teams that beat us counted ${PVP.observed.lossWeight === 2 ? "twice" : `${PVP.observed.lossWeight} times`}. Opponents are assumed to wear the common meta crown with the bane for the tested team's main family, since that is what the field showed. These come from the battle simulator, so treat them as a strong starting point, not a guarantee.`}
              </p>
            ) : (
            <p className="mt-3 max-w-2xl text-sm leading-relaxed">
              {FULL
                ? `${PVP.scope ?? `Every monster is in: all ${num(PVP.eligible)} species of every rank, the ??? family and four-parent monsters included.`} Every monster gets a full build: any three skills (its own kept or dropped), a personality, a crown, and two different Accessory Workshop traits, each chosen in battles. `
                : `All ${num(PVP.eligible)} species are in: rank S and X, the ??? family, and four-parent monsters. Each monster fights with its own skill at its last upgrade, no extra skills and no accessory. `}
              These come from the battle simulator, not real matches, so treat them as a starting
              point.
            </p>
            )}
            {PVP.lineagePass ? (
              <p className="mt-2 max-w-2xl text-sm leading-relaxed">
                {PVP.lineagePass.ranks
                  ? "Final pass: lineage. "
                  : `Lineage pass on the top ${PVP.lineagePass.teams} teams. `}
                The search gives every monster a lineage of 7 on every stat, which no family tree can build: the most is 36
                over the six stats, 10 in one. This pass gives each member a lineage you can build, picks it in battles
                against every finalist, and shows its parents and grandparents with the build.{" "}
                {PVP.lineagePass.ranks
                  ? "The list's win rates and order come from a round robin with those lineages."
                  : '"With lineage" compares the team before and after on the same games; the other figures are still the search\'s.'}
              </p>
            ) : null}
          </div>
          {OBSERVED && PVP.observed ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
            <Tile value={num(PVP.observed.matches)} label="ranked matches observed" />
            <Tile value={num(PVP.observed.teams)} label="different opposing teams" />
            <Tile value={num(PVP.observed.candidates)} label={`teams tested, the best ${PVP.observed.tuned} retuned against the field`} />
            <Tile value={num(PVP.observed.battles)} label="battles simulated" />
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
              label={`#1: ${pct(best.robin.rate)} wins against the observed teams`}
            />
          </div>
          ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
            <Tile value={num(PVP.eligible)} label="eligible species" />
            <Tile
              value={num(st.builds)}
              label={
                FULL
                  ? "starting builds screened (own skill and Booster pairs)"
                  : "builds screened, every build vs every build"
              }
            />
            <Tile
              value={num(st.teamsTried)}
              label={`teams tried in ${st.searches} searches of ${num(st.generations)} generations × ${num(st.population)}`}
            />
            <Tile
              value={st.finalistsPerSearch.map(num).join(" + ")}
              label="finalists from each search"
            />
            <Tile
              value={num(st.finalTeams)}
              label={`teams in the final round, ${num(st.seeds)} games a pairing + ${num(st.field)} random teams`}
            />
            <Tile value={num(st.battles)} label="battles simulated" />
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
              label={`#1: ${pct(best.robin.wins != null ? best.robin.wins / best.robin.games : best.robin.rate)} wins against the finalists`}
            />
          </div>
          )}
        </div>
      </section>

      <main className="stage-field min-h-0 flex-1 px-4 py-5">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 text-chrome">
          <section className="rounded-2xl border-2 border-gold/50 bg-parchment-deep/40 p-4 text-sm leading-relaxed">
            <h2 className="font-display text-xl font-extrabold">How to read it</h2>
            {OBSERVED ? (
              <p className="mt-1">
                Green is the win rate against every team observed in ranked, with the teams that beat us counted twice.
                Under it is the win rate against just the teams that beat us. Tap a team for each monster's stats,
                skills, crown, traits, and most-used moves.
              </p>
            ) : (
            <p className="mt-1">
              Green is the win rate against the other finalists, gold against random teams built
              from the finalists' monsters; the hatched part is draws. The score is 70% the first
              and 30% the second, with a draw counted as a loss. Tap a team for each monster's
              stats, skills, traits, and most-used moves.
            </p>
            )}
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="flex items-center gap-1">
                <RoleTag role="attack" /> deals damage
              </span>
              <span className="flex items-center gap-1">
                <RoleTag role="heal" /> heals more than it buffs
              </span>
              <span className="flex items-center gap-1">
                <RoleTag role="support" /> buffs or debuffs
              </span>
              <span className="flex items-center gap-1">
                <RoleTag role="selfless" /> casts only Selflessness
              </span>
            </p>
            <p className="mt-2">
              <b className="font-extrabold">Still being checked.</b> Every monster on both sides acts in
              its own agility order, as in game.{" "}
              {PVP.rules?.chanceColumn === "network"
                ? "Traits and skills use the online chance the game stores for network battles (for example 40% instead of 4% for Poisonous Touch)."
                : "This run uses the offline chance for traits, but online battles may use a separate trait chance that is often far higher, for example 40% instead of 4% for Poisonous Touch. The list can shift once that is confirmed."}{" "}
              {PVP.rules?.oneHitSkills
                ? "One-hit skills (Whack, Thwack, Death Dance and the like) are allowed. Each monster's action list can have moves turned off, as in game."
                : "Skills that can kill outright on a roll are left off."}
            </p>
          </section>

          <div role="group" aria-label="Filter teams" className="flex flex-wrap gap-2">
            {filters.map((f) => (
              <button
                key={f.key}
                type="button"
                aria-pressed={filter === f.key}
                onClick={() => setFilter(f.key)}
                className={cn(
                  "rounded-lg border-2 px-3 py-1.5 font-display text-sm font-extrabold",
                  filter === f.key
                    ? "border-chrome bg-chrome text-gold"
                    : "border-gold bg-parchment text-chrome hover:bg-parchment-deep",
                )}
              >
                {f.label} <span className="opacity-70">{f.count}</span>
              </button>
            ))}
          </div>

          <p className="text-sm text-muted">
            {OBSERVED ? `These ${num(PVP.teams.length)} teams are each distinct lineup tested, best first. The top ones were retuned (skills, moves, personality, crown, and workshop traits) against the observed teams.` : `These ${num(PVP.teams.length)} teams are every distinct team from the final round. The final round held ${num(st.finalTeams)} teams, but most of them were the same monsters with different builds, so each team is listed once with its best build.`}
          </p>

          <ol className="flex flex-col gap-2.5">
            {shown
              .filter((team) => team.rank <= 25)
              .map((team) => (
                <TeamRow key={team.rank} team={team} />
              ))}
          </ol>

          <section className="grid gap-6 rounded-2xl border-2 border-gold/50 bg-parchment-deep/30 p-4 lg:grid-cols-2">
            <div>
              <h2 className="font-display text-2xl font-extrabold">Who keeps showing up</h2>
              <p className="mb-3 text-sm text-muted">{`Appearances across the top ${Math.min(25, PVP.teams.length)} teams.`}</p>
              <Bars rows={popular} />
            </div>
            {<div>
              <h2 className="font-display text-2xl font-extrabold">{OBSERVED ? "Appearances in every team tested" : "Final round appearances"}</h2>
              <p className="mb-3 text-sm text-muted">
                {OBSERVED
                  ? `Appearances across all ${num(PVP.observed?.candidates)} teams tested against the observed field, so this shows who the strong teams lean on.`
                  : `Appearances across all ${num(st.finalTeams)} teams in the final round. The search tries far more teams than reach the top, so this shows who the strong teams lean on.`}
              </p>
              <Bars rows={finalRows} />
            </div>}
          </section>

          {shown.some((team) => team.rank > 25) ? (
            <>
              <h2 className="font-display text-2xl font-extrabold">The rest of the final round</h2>
              <ol className="flex flex-col gap-2.5">
                {shown
                  .filter((team) => team.rank > 25)
                  .map((team) => (
                    <TeamRow key={team.rank} team={team} />
                  ))}
              </ol>
            </>
          ) : null}

          {(FULL || OBSERVED) && PVP.process?.length ? (
            <section className="rounded-2xl border-2 border-gold/50 bg-parchment/80 p-4 text-sm leading-relaxed">
              <h2 className="font-display text-2xl font-extrabold">
                How the builds and teams were found
              </h2>
              {OBSERVED && PVP.observed ? (
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>
                  <b className="font-extrabold">Observe.</b>{" "}
                  {`${num(PVP.observed.matches)} ranked matches, recording every opposing team: ${num(PVP.observed.teams)} different lineups with their monsters, skills, personalities and plus values. Teams that beat us count ${PVP.observed.lossWeight === 2 ? "twice" : `${PVP.observed.lossWeight} times`}.`}
                </li>
                <li>
                  <b className="font-extrabold">Screen.</b> Every team from the full PvP search plays every observed team.
                </li>
                <li>
                  <b className="font-extrabold">Retune.</b>{" "}
                  {`The best ${PVP.observed.tuned} retune their skills, moves, personality, crown, and workshop traits against the observed teams, twice over. A change only stays when it wins clearly on the same battles.`}
                </li>
                <li>
                  <b className="font-extrabold">Final.</b>{" "}
                  {`Every team, retuned or not, plays each observed team ${num(PVP.observed.seeds)} times.`}
                </li>
              </ul>
              ) : (
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>
                  <b className="font-extrabold">Screen.</b>{" "}
                  {`Each species at both sizes, on its own skill and with each pair of Booster IV skills, as a full team of copies: ${num(st.builds)} builds. Each is tagged attacker, healer, or buffer by what it casts most.`}
                </li>
                <li>
                  <b className="font-extrabold">Skill pools.</b> A few of the best species of each
                  role try every skill tree, and the best trees for that role become its pool.
                </li>
                <li>
                  <b className="font-extrabold">Build tuning, twice over.</b> Each species tries its
                  own skill with pairs from its pool, or three pool skills with its own dropped;
                  then every personality, every crown, every workshop trait alone, and the best
                  pairs of traits. A build only changes when the new one wins clearly on the same
                  battles.
                </li>
                <li>
                  <b className="font-extrabold">Team search.</b>{" "}
                  {`A genetic search over four-slot teams of the tuned builds, ${num(st.generations)} generations of ${num(st.population)} teams, run ${st.searches} times. A team can also move a member's whole build to another species.`}
                </li>
                <li>
                  <b className="font-extrabold">Final.</b>{" "}
                  {`The best teams of both searches, ${num(st.finalTeams)} once repeats are merged, retune their skills and builds inside the team, then play each other both ways, ${num(st.seeds)} times a pairing, plus ${num(st.field)} random teams.`}
                </li>
              </ul>
              )}
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[30rem] border-collapse text-left text-xs">
                  <thead className="font-display font-extrabold text-muted">
                    <tr>
                      <th className="py-1 pr-2">Stage</th>
                      <th className="py-1 pr-2 text-right">Battles</th>
                      <th className="py-1 pr-2 text-right">Time</th>
                      <th className="py-1 text-right">Teams changed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {PVP.process.map((step) => (
                      <tr key={step.name} className="border-t border-gold/40">
                        <td className="py-1 pr-2 font-bold">
                          {step.name.replace(/^./, (c) => c.toUpperCase())}
                        </td>
                        <td className="py-1 pr-2 text-right tabular-nums">{num(step.battles)}</td>
                        <td className="py-1 pr-2 text-right tabular-nums">
                          {step.seconds == null ? "—" : duration(step.seconds)}
                        </td>
                        <td className="py-1 text-right tabular-nums">
                          {step.changed == null ? "" : `${step.changed} of ${step.teams}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    {(() => {
                      const battles = (PVP.process ?? []).reduce((sum, step) => sum + (step.battles ?? 0), 0);
                      const seconds = (PVP.process ?? []).reduce((sum, step) => sum + (step.seconds ?? 0), 0);
                      return (
                        <tr className="border-t-2 border-gold font-display font-extrabold">
                          <td className="py-1 pr-2">Total</td>
                          <td className="py-1 pr-2 text-right tabular-nums">{num(battles)}</td>
                          <td className="py-1 pr-2 text-right tabular-nums">
                            {duration(seconds)}
                          </td>
                          <td />
                        </tr>
                      );
                    })()}
                  </tfoot>
                </table>
              </div>
            </section>
          ) : null}

          <section className="rounded-2xl border-2 border-gold/50 bg-parchment/80 p-4 text-sm leading-relaxed">
            <h2 className="font-display text-2xl font-extrabold">
              {FULL || OBSERVED ? "Rules and limits" : "How this list was made"}
            </h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              {OBSERVED ? (
                <li>
                  <b className="font-extrabold">Tested against real opponents.</b>{" "}
                  {`Every team plays each observed opposing team ${num(PVP.observed?.seeds)} times. Opponents fight with the skills, personality, and plus value seen in the match; their crowns are not visible, so each is given the meta crown (Crown of Strength) with the bane for the tested team's main family, the setting that matched our real results best.`}
                </li>
              ) : null}
              {!FULL && !OBSERVED ? (
                <>
                  <li>
                    <b className="font-extrabold">Every build against every build.</b>{" "}
                    {`${num(st.builds)} builds (each species at both sizes) fought as full teams of copies, four small or two large. An off-size build replaced the default only when it won at least 10 points more often.`}
                  </li>
                  <li>
                    <b className="font-extrabold">Search.</b>{" "}
                    {`A genetic search over four-slot teams (a large monster fills two slots, no repeated species): ${num(st.generations)} generations of ${num(st.population)} teams, run ${st.searches} times with different seeds, ${num(st.teamsTried)} teams in all.`}
                  </li>
                  <li>
                    <b className="font-extrabold">Final.</b>{" "}
                    {`The best ${st.finalistsPerSearch.map(num).join(" and ")} teams of the searches, ${num(st.finalTeams)} once repeats are merged, played each other both ways, ${num(st.seeds)} times a pairing, plus ${num(st.field)} random teams. A battle still going after round 10 is a draw.`}
                  </li>
                </>
              ) : null}
              <li>
                <b className="font-extrabold">Selfless-only builds.</b> Gem Slime and Metal King
                Slime (small) also enter as a build that only casts Selflessness: every enemy move
                aimed at an ally hits it instead until the round ends.
              </li>
              <li>
                <b className="font-extrabold">Simulator.</b> Every trait with a figure in the game
                files is modeled, and copies of a trait stack. Figures the files do not hold are
                flat assumptions: crit and dodge 1/64, and the AI picks the best expected move, not
                perfect play. Treat a few points of win rate as a tie.
              </li>
            </ul>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
