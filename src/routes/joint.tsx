import { Fragment, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Check, Swords, Users } from "lucide-react";
import jointData from "@/data/dqm4/JointBattle.json";
import farmData from "@/data/dqm4/FarmBattle.json";
import { FamilyIcon, familyLabel } from "@/components/family-icon";
import { LineageTree, type Lineage } from "@/components/lineage-tree";
import { MonsterSprite } from "@/components/monster-sprite";
import { RankBadge } from "@/components/rank-badge";
import { SiteFooter } from "@/components/site-footer";
import { SynthlineWordmark } from "@/components/synthline-wordmark";
import { ACCESSORIES, CRAFT_TRAITS } from "@/lib/accessories";
import { monster, SKILLS, TRAITS, type Family } from "@/lib/monsters";
import { PERSONALITIES, PERSONALITY_STATS, personalityBias } from "@/lib/personalities";
import { cn } from "@/lib/utils";
import { MonsterName } from "@/components/monster-name";

type Member = {
  id: string;
  size: string;
  /** False when the innate skill is replaced by the listed skills. */
  innate: boolean;
  skills: string[];
  personality: string;
  accessory: string | null;
  accessoryTraits: string[];
  /** A buildable lineage (tools/battle/joint-lineage.mjs): simulated for challenge teams, the most MP for farming. */
  lineage?: Lineage;
  /** Moves (Japanese keys) to turn off in the game's action list: a Snappy support's damage cuts. */
  off?: string[];
};

type SupportOption = {
  /** The support most players use (Archeagle Michelos), tuned the same way as the search's picks. */
  popular: boolean;
  /** A team from outside the search (a player's build), tuned and simulated the same way as the searched ones. */
  /** swapped: the bane Attacker this copy replaced with the other one (same skills and gear). */
  /** searched: built by a simulator search under set rules (not a player's build); note says which rules. */
  source?: { label: string; url: string; seen?: boolean; swapped?: string; searched?: boolean; note?: string };
  /** The last card's label when it isn't the family's bane Attacker (a player's build with another plan). */
  attackerRole?: string;
  /** The room every team is scored in: this team plus three typical partners (partners: each party's species, two
   *  Snappy Comeback parties and one Michelos party); own: this team's share of the damage. */
  room?: { partners: string[][]; own: number };
  /** A Snappy support party, scored with two Snappy Comeback teams (their source keys) and one top regular team;
   *  cutsOn: the same party with its damage cuts left on. pure: a party built on buffs, debuffs and heals only (damage
   *  skills off), with its figures if our attacks add no Team Bonus; top: the best other support party under that rule. */
  snappyRoom?: {
    trooper?: boolean;
    parties: string[];
    regular: string[];
    cutsOn: { damage: number; winRound: number | null; wipes: number };
    pure?: { damage: number; winRound: number | null; bonus: number; top: number };
  };
  damage: number;
  error: number;
  bonus: number;
  /** The median round the room (this team and its three partners) first deals the boss's full HP: the round it wins. Null:
   *  under half the runs get there within the round limit. winShare: the share of runs that win at all. */
  winRound?: number | null;
  winShare?: number;
  wipes: number;
  /** Mean HP the party lost per run, revives refilling the gauge in between. */
  hpLost: number;
  /** The party's full HP gauge. */
  partyHp: number;
  support: Member[];
  attacker: Member;
  /** Both monsters carry the family's Über bane innately (the support is the second one). */
  banePair?: boolean;
  /** A team group with its own choice in the picker: "Two Über banes", or "Kazing + Prezing" (supports that know both). */
  group?: string;
  /** When the support should start attacking too: it heals and buffs only before round `from` (null: never attack). */
  flip?: Flip;
  /** The lineage search's final: room damage with the picked lineages and with the most even ones (same seeds). */
  lineageDamage?: { tuned: number; even: number; seeds: number };
  /** The same team with the family's plain bane only on the Attacker's accessory, and on no accessory. */
  banes?: Record<"attacker" | "none", { damage: number; own?: number; error: number; bonus: number; winRound?: number | null; winShare?: number; flip: Flip }>;
};

type Flip = { from: number | null; rows: { from: number | null; damage: number; bonus: number }[] };

/** Where the family's plain bane goes: every accessory (as searched), only the Attacker's, or none. */
type BaneChoice = "two" | "attacker" | "none";

/** When the room (this team and its three partners) beats the boss (his real HP): " · wins in round 5", or not within the limit. */
function winText(option: SupportOption, short = false) {
  if (option.winShare == null) return "";
  if (option.winRound == null) return short ? " · no win in 10" : " · doesn't win within 10 rounds";
  const share = option.winShare < 0.95 ? ` (${Math.round(option.winShare * 100)}% of runs win)` : "";
  return short ? ` · wins R${option.winRound}` : ` · wins in round ${option.winRound}${share}`;
}

/** The option as the bane choice leaves it: the bane taken off the accessories it no longer sits on, and its figures. */
function withBanes(option: SupportOption, choice: BaneChoice, family: FamilyRow): SupportOption {
  const figures = choice === "two" ? null : option.banes?.[choice];
  if (!figures) return option;
  const plain = plainBane(family);
  const strip = (m: Member) => ({ ...m, accessoryTraits: m.accessoryTraits.filter((t) => t !== plain) });
  return {
    ...option,
    damage: figures.damage,
    ...(option.room && figures.own != null ? { room: { ...option.room, own: figures.own } } : {}),
    error: figures.error,
    bonus: figures.bonus,
    winRound: figures.winRound,
    winShare: figures.winShare,
    flip: figures.flip,
    support: option.support.map(strip),
    attacker: choice === "none" ? strip(option.attacker) : option.attacker,
  };
}

/** What the options are ranked by: the team's own damage in its room (the partners are the same for every team), else room damage. */
function scoreOf(option: SupportOption) {
  return option.room?.own ?? option.damage;
}

/** The family's plain bane (the Accessory Workshop trait), from its Über bane key. */
function plainBane(family: FamilyRow) {
  return family.bane.replace(/^超/, "");
}

/** How much a search tried; null where the run predates the counters. */
type Searched = {
  species?: number | null;
  trees?: number | null;
  teams?: number | null;
  battles?: number | null;
  banePair?: { holders: number; trees: number; teams: number | null; battles: number } | null;
  flip?: { options: number; rounds: number; battles: number } | null;
};

type FamilyRow = {
  /** The challenge's key (a family key, or a gone boss's own key such as "robbin-ood"). */
  key: string;
  /** The boss's monster family when the key isn't one ("unknown" is ???). */
  family?: string;
  /** A gone boss's note on how old its figures are. */
  retiredNote?: string;
  searched?: Searched;
  label: string;
  /** Über bane trait key of the Attacker. */
  bane: string;
  attacker: string;
  /** Every large monster with that Über bane, each replayed on the same supports. */
  attackers: string[];
  /** "steps": teams act by agility, each casting its buffs, then attacking, then restoring. Absent: the older per-monster agility order. */
  turnOrder?: "steps";
  /** "network": trait and skill chances use the game's online column (online joint battles are network battles). */
  chanceColumn?: "network";
  /** "retail": condition lengths, resistance steps and size bonuses come from the retail battle tables. */
  rules?: "retail";
  /** Damage follows the game's own battle code (as the PvP sim): level 99 builds, the code's damage formulas, crits,
   *  dodge, and only the strongest bane on a monster. */
  code?: boolean;
  /** Every support was required to know Omniheal and Zing or Kazing. */
  healRule?: boolean;
  /** Rules added to this family's stand-in where the real online boss is known to differ (tools/battle/coop.mjs). */
  bossRules?: { massacre?: { level: number; damage: number } } | null;
  options: SupportOption[];
};

const DATA = jointData as { rule: string; rounds: number; seeds: number; families: FamilyRow[] };
/** Challenge bosses shown, the current one first, then every boss that has left, newest first: Malroth (???, from
 *  2026-12-30), The True Dragonlord (Dragon, 12-16 to 12-30), Robbin' 'Ood (???, until 12-16). */
const SHOWN_FAMILIES = ["unknown", "dragon", "robbin-ood"];
/** The online boss behind each family's stand-in, when known. */
const BOSS_NAMES: Record<string, string> = { unknown: "Malroth", dragon: "The True Dragonlord", "robbin-ood": "Robbin' 'Ood" };
/** Challenge bosses no longer in the game: shown greyed, their teams kept for reference. */
const RETIRED_BOSSES = new Set(["dragon", "robbin-ood"]);
/** The online bosses' stats from observed battles (the simulator fights with these). Null stats: not captured yet. */
const BOSS_INFO: Record<string, { id: string; level: number | null; stats: [string, number][] | null }> = {
  dragon: {
    id: "the-true-dragonlord",
    level: 99,
    stats: [
      ["HP", 2110030],
      ["MP", 9999],
      ["Atk", 615],
      ["Def", 632],
      ["Agi", 452],
      ["Wis", 613],
    ],
  },
  unknown: {
    id: "malroth",
    level: 99,
    stats: [
      ["HP", 2053900],
      ["MP", 9999],
      ["Atk", 639],
      ["Def", 518],
      ["Agi", 347],
      ["Wis", 737],
    ],
  },
  "robbin-ood": {
    id: "robbin-ood",
    level: 99,
    stats: [
      ["HP", 2329470],
      ["MP", 9999],
      ["Atk", 987],
      ["Def", 480],
      ["Agi", 528],
      ["Wis", 366],
    ],
  },
};

function BossTile({ familyKey }: { familyKey: string }) {
  const info = BOSS_INFO[familyKey];
  if (!info) return null;
  const row = monster(info.id);
  const retired = RETIRED_BOSSES.has(familyKey);
  return (
    <div
      className={cn(
        "mt-2 flex flex-wrap items-center gap-3 rounded-xl border-2 p-3",
        retired ? "border-chrome/20 bg-parchment/60 text-chrome/60 grayscale" : "border-gold/50 bg-parchment",
      )}
    >
      <span className="flex size-16 shrink-0 items-center justify-center rounded-xl border-2 border-gold/60 bg-parchment-deep/40">
        <MonsterSprite id={row.id} family={row.family} size={56} alt="" />
      </span>
      <div className="min-w-0">
        <Link to="/monster" search={{ monster: row.id }} className="font-display text-lg font-extrabold leading-tight hover:underline">
          <MonsterName id={row.id} />
        </Link>
        <p className="mt-1 flex items-center gap-1.5 text-xs font-bold">
          {info.stats ? (
            <span className="rounded bg-size-badge px-1 font-display text-[10px] font-extrabold text-white" title="Large">
              L
            </span>
          ) : null}
          <FamilyIcon family={row.family} size="sm" />
          <RankBadge rank={row.rank} />
          {info.level != null ? <span>{`Lv. ${info.level}`}</span> : null}
          {retired ? <span className="rounded bg-chrome/15 px-1.5 font-display text-[10px] font-extrabold">No longer in the game</span> : null}
        </p>
      </div>
      {info.stats ? (
        <dl className="grid grid-cols-3 gap-x-4 gap-y-0.5 text-xs sm:grid-cols-6">
          {info.stats.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-2">
              <dt className="font-bold">{label}</dt>
              <dd className="font-extrabold tabular-nums">{value.toLocaleString("en-US")}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-xs font-bold">
          New challenge boss. Its stats and moves are being read from battles; until then its teams are the Dragon
          stand-in's.
        </p>
      )}
    </div>
  );
}
// In SHOWN_FAMILIES order, so the current boss is listed first and is the page's default.
const FAMILIES = SHOWN_FAMILIES.flatMap((key) => DATA.families.filter((row) => row.key === key));

type FarmMember = Member & { hp: number; mp: number };
/** rank: the species' place among every species scored; rows between listed ranks are left out. */
type FarmRanked = FarmMember & { burst: number; rank?: number };
const FARM = farmData as unknown as {
  rule: string;
  /** "retail": team-by-team turn order, online trait chances, and the retail battle tables. */
  rules?: "retail";
  searched?: {
    species: number;
    trees: number;
    teams: number;
    battles: number;
    bucketBattles?: number;
    bursters?: { bursters: number; traits: number; battles: number };
  };
  rounds: number;
  seeds: number;
  burst: number;
  error: number;
  bonus: number;
  partyMp: number;
  burster: FarmMember;
  supports: FarmMember[];
  ranking: FarmRanked[];
  /** One burster per boss family, with that family's plain bane and one other trait, scored on that family's stand-in boss. */
  families: {
    family: Family;
    burster: FarmMember;
    burst: number;
    universal: number;
    runnersUp: { id: string; burst: number }[];
    /** Set on rows re-simmed under the retail battle rules (team-by-team turn order, online chances). */
    rules?: "retail";
    searched?: { bursters: number; traits: number; battles: number };
  }[];
  /** Support skills grouped by the move a support casts with them before the burst; any skill in a bucket works the same. */
  skillBuckets?: {
    /** The buff a support casts first with these skills. */
    move: string;
    /** The recommended team's skills first, then widest first: the most buffs to fall back on. */
    trees: string[];
    /** The Team Bonus buffs each skill teaches. */
    buffs: { [tree: string]: string[] };
    burst: number;
    recommended: boolean;
  }[];
  /** Who each buff reaches: the whole room (every party), one ally, or the caster (its own party). */
  buffReach?: { [buff: string]: "room" | "single" | "self" };
};

/** Challenge battles: the support + Attacker duo for long fights. Farming battles: one Magic Burst on round 1. */
type Mode = "challenge" | "farm";
type ChallengeSearch = { family: string; mode?: Mode; attacker?: string; bane?: BaneChoice; show?: string };

export const Route = createFileRoute("/joint")({
  head: () => ({ meta: [{ title: "Joint battles · Synthline" }] }),
  // attacker, bane, and show (the ticked teams, 1-based as listed) make a picked comparison shareable as a link.
  validateSearch: (search: Record<string, unknown>): ChallengeSearch => {
    const requested = typeof search.family === "string" ? search.family : "";
    const family = FAMILIES.some((row) => row.key === requested) ? requested : (FAMILIES[0]?.key ?? "unknown");
    if (search.mode === "farm") return { family, mode: "farm" };
    const text = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : undefined);
    const bane = text(search.bane);
    return {
      family,
      ...(text(search.attacker) ? { attacker: text(search.attacker) } : {}),
      ...(bane === "two" || bane === "attacker" || bane === "none" ? { bane } : {}),
      ...(text(search.show) ? { show: text(search.show) } : {}),
    };
  },
  component: JointBattle,
});

/** Team planner lineup: the support (one large or two small), then the large Attacker. */
function plannerSearch(option: SupportOption) {
  const slots = option.support.map((m) => (m.size === "L" ? `${m.id}*,*` : `${m.id}~`));
  slots.push(`${option.attacker.id}*,*`);
  return { main: slots.join(","), reserve: "" };
}

/** The boss family's icon key: the page calls ??? "unknown" in its address. */
function familyOf(row: FamilyRow): Family {
  const family = row.family ?? row.key;
  return (family === "unknown" ? "boss" : family) as Family;
}

function millions(value: number) {
  return `${(value / 1e6).toFixed(2)}M`;
}

function lastUpgrade(key: string) {
  let current = key;
  const seen = new Set<string>();
  while (SKILLS[current]?.evolution && !seen.has(current)) {
    seen.add(current);
    current = SKILLS[current].evolution as string;
  }
  return current;
}

/** Skills in the order the build learns them: the innate skill (at its last upgrade) first when it is kept. */
function skillKeys(member: Member) {
  const own = monster(member.id).skill;
  return member.innate && own ? [lastUpgrade(own), ...member.skills] : member.skills;
}

/** English move names by Japanese key, from the skill trees. */
const MOVE_NAMES = new Map(Object.values(SKILLS).flatMap((tree) => tree.learns.filter((item) => item.kind === "action").map((item) => [item.key, item.name] as const)));

function moves(key: string) {
  return (SKILLS[key]?.learns ?? []).filter((item) => item.kind === "action").map((item) => item.name);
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

const underline = "underline decoration-gold decoration-2 underline-offset-2 hover:decoration-chrome";

function MemberCard({ member, role, attacker, lineageLabel }: { member: Member; role: string; attacker?: boolean; lineageLabel?: string }) {
  const row = monster(member.id);
  const { slug, chips } = personalityChips(member.personality);
  const accessory = ACCESSORIES.find((item) => item.id === member.accessory);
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
          <span className="font-display text-xs font-extrabold tracking-widest text-gold/80">{role}</span>
          <Link
            to="/monster"
            search={{ monster: row.id }}
            className="block font-display text-xl font-extrabold leading-tight text-gold hover:underline"
          >
            <MonsterName id={row.id} />
          </Link>
          <span className="mt-1 flex items-center gap-1.5">
            <span
              className="rounded bg-size-badge px-1 font-display text-[10px] font-extrabold text-white"
              title={member.size === "L" ? "Large" : "Small"}
            >
              {member.size}
            </span>
            <FamilyIcon family={row.family} size="sm" />
            <RankBadge rank={row.rank} />
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4 text-sm text-chrome">
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/personalities" search={{ personality: slug }} className={cn("font-display text-base font-extrabold", underline)}>
            {member.personality}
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
          {skillKeys(member).map((key, index) => {
            const list = moves(key);
            const isOwn = member.innate && index === 0;
            return (
              <li key={`${key}-${index}`} className="flex gap-3 rounded-xl border-2 border-gold/40 bg-parchment-deep/30 px-3 py-2">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-chrome font-display text-sm font-extrabold text-gold">
                  {index + 1}
                </span>
                <div className="min-w-0 leading-snug">
                  <p>
                    <Link to="/skills" search={{ skill: key }} className={cn("font-display font-extrabold", underline)}>
                      {SKILLS[key]?.name ?? key}
                    </Link>
                    {isOwn ? <span className="ml-1.5 text-xs font-bold">(its own skill)</span> : null}
                  </p>
                  <p className="mt-0.5 text-xs">{list.length ? list.join(", ") : "Stats only"}</p>
                </div>
              </li>
            );
          })}
        </ol>

        {member.off?.length ? (
          <p className="rounded-xl border-2 border-red-800/60 bg-red-900/10 px-3 py-2 text-xs font-bold">
            {`Turn off in its action list: ${member.off.map((key) => MOVE_NAMES.get(key) ?? key).join(", ")}.`}
          </p>
        ) : null}

        <div className="mt-auto flex flex-col gap-1.5">
          {member.lineage ? <LineageTree lineage={member.lineage} member={row} label={lineageLabel} /> : null}
          <p>
            <span className="font-display font-extrabold">Accessory: </span>
            {accessory ? (
              <Link to="/accessories" search={{ item: accessory.id }} className={cn("font-bold", underline)}>
                {accessory.name}
              </Link>
            ) : (
              "None"
            )}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-display font-extrabold">Workshop traits: </span>
            {member.accessoryTraits.length ? (
              member.accessoryTraits.map((key, index) => {
                const craft = CRAFT_TRAITS.find((row) => row.key === key);
                return (
                  <Link
                    key={`${key}-${index}`}
                    to="/accessories"
                    search={{ item: craft?.id ?? "" }}
                    className="rounded-md bg-chrome px-2 py-0.5 font-display text-xs font-extrabold text-gold hover:bg-chrome-hi"
                  >
                    {craft?.name ?? TRAITS[key]?.name ?? key}
                  </Link>
                );
              })
            ) : (
              <span>None needed</span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

function SupportName({ option }: { option: SupportOption }) {
  // A player's build is a complete team: name every member, its own Attacker included.
  const members = option.source || option.snappyRoom ? [...option.support, option.attacker] : option.support;
  return members.map((m, index) => (
    <span key={`${m.id}-${index}`}>
      {index > 0 ? " + " : null}
      <MonsterName id={m.id} />
    </span>
  ));
}

/** The Attacker of the family's top option. */
function defaultAttacker(row: FamilyRow) {
  // An Über-bane pair can top the list with a support that is really a second attacker; open on the best regular
  // support's Attacker instead.
  return row.options.find((option) => !option.banePair)?.attacker.id ?? row.attacker;
}

/** A full team with its own plan (Snappy Comeback) is its own Attacker choice: "role:<slug>" in the picker and URL. */
const roleKey = (role: string) => `role-${role.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "")}`;
const roleOf = (option: SupportOption) =>
  option.group ? roleKey(option.group) : option.source && option.attackerRole ? roleKey(option.attackerRole) : null;

/** The Attacker choices: the family's bane Attackers, then each team group and full-team plan. */
function attackerChoices(row: FamilyRow) {
  const roles = [...new Map(row.options.flatMap((o) => (roleOf(o) ? [[roleOf(o)!, (o.group ?? o.attackerRole)!] as const] : []))).entries()];
  return [...row.attackers.map((id) => ({ key: id, role: null as string | null })), ...roles.map(([key, role]) => ({ key, role }))];
}

function optionsFor(row: FamilyRow, attacker: string) {
  return row.options.filter((option) => {
    if (roleOf(option) === attacker) return true;
    if (!roleOf(option) && option.attacker.id === attacker) return true;
    // A player's full team is also listed under any bane Attacker it includes (a small Skeleton Swordsman, say).
    return Boolean(option.source) && [...option.support, option.attacker].some((m) => m.id === attacker);
  });
}

/** The best option and the popular pick, so the page opens on the comparison people ask about. */
function defaultPlaces(options: SupportOption[]) {
  const popular = options.findIndex((option) => option.popular);
  const pair = options.findIndex((option) => option.banePair);
  // Players' builds are shown from the start, next to the best searched one.
  const players = options.flatMap((option, index) => (option.source ? [index] : []));
  return [...new Set([0, ...(popular >= 0 ? [popular] : []), ...(pair >= 0 ? [pair] : []), ...players])].sort((a, b) => a - b);
}

function BanePairTag() {
  return (
    <span className="ml-1.5 inline-block rounded-md bg-violet-800 px-1.5 py-0.5 align-middle font-display text-[11px] font-extrabold leading-none text-parchment">
      Über bane pair
    </span>
  );
}

/**
 * The support's switch round (when it starts attacking too) depends on the Team Bonus multiplier, and the rate that turns
 * bond points into that multiplier is not in the game files. Players see it reach ×15 late in a room; the simulator's
 * guessed rate stays far lower. The switch stays hidden until the rate is measured in game.
 */
const SHOW_SWITCH = false;

function flipText(from: number | null) {
  if (from === null) return "never attacks: heals and buffs all 10 rounds";
  if (from === 1) return "attacks whenever it likes from round 1";
  if (from === 2) return "heals and buffs only in round 1, then also attacks from round 2";
  return `heals and buffs only for rounds 1–${from - 1}, then also attacks from round ${from}`;
}

/** Room damage by the round the support starts attacking too, the best one marked. */
function FlipTable({ option }: { option: SupportOption }) {
  const flip = option.flip;
  if (!flip) return null;
  const top = Math.max(...flip.rows.map((r) => r.damage));
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[34rem] text-center text-xs">
        <caption className="pb-1 text-left text-xs font-bold text-chrome">
          Room damage by the round the support starts attacking (Team Bonus below)
        </caption>
        <thead>
          <tr className="text-chrome/70">
            {flip.rows.map((r) => (
              <th key={String(r.from)} scope="col" className="px-1 font-display font-extrabold">
                {r.from === null ? "Never" : `R${r.from}`}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {flip.rows.map((r) => (
              <td key={String(r.from)} className={cn("px-1 py-0.5 tabular-nums", r.damage === top ? "rounded bg-chrome font-extrabold text-gold" : "text-chrome")}>
                {millions(r.damage)}
              </td>
            ))}
          </tr>
          <tr>
            {flip.rows.map((r) => (
              <td key={String(r.from)} className="px-1 tabular-nums text-chrome/70">{`×${r.bonus.toFixed(1)}`}</td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function SourceTag({ searched }: { searched?: boolean }) {
  return (
    <span className="ml-1.5 inline-block rounded-md bg-focus px-1.5 py-0.5 align-middle font-display text-[11px] font-extrabold leading-none text-focus-fg">
      {searched ? "Simulator search" : "Player's build"}
    </span>
  );
}

function PopularTag() {
  return (
    <span className="ml-1.5 inline-block rounded-md bg-red-800 px-1.5 py-0.5 align-middle font-display text-[11px] font-extrabold leading-none text-parchment">
      Popular pick
    </span>
  );
}

function count(value: number) {
  return value.toLocaleString("en-US");
}

/** How thorough the family's search was, so readers can judge the picks. */
function SearchScale({ searched, label }: { searched?: Searched; label: string }) {
  const parts: string[] = [];
  if (searched?.species) parts.push(`${count(searched.species)} species screened as supports`);
  if (searched?.trees) parts.push(`${count(searched.trees)} skill trees in the pool`);
  if (searched?.teams) parts.push(`${count(searched.teams)} distinct teams tried`);
  if (searched?.battles) parts.push(`${count(searched.battles)} simulated battles`);
  const pair = searched?.banePair;
  const flip = SHOW_SWITCH ? searched?.flip : null;
  const missing = !searched?.teams || !searched?.battles;
  return (
    <p className="rounded-2xl border-2 border-gold/40 bg-parchment-deep/40 p-4 text-xs leading-relaxed text-chrome">
      <span className="font-extrabold">{`How thorough the ${label} search was: `}</span>
      {parts.length ? `${parts.join(", ")}. ` : ""}
      {pair
        ? `Every monster with this Über bane (${pair.holders}) was tried as the Attacker with the top supports, and every pair of them in both roles, screening all ${pair.trees} skill trees on the support${pair.teams ? `: ${count(pair.teams)} teams over ${count(pair.battles)} battles` : ""}. `
        : ""}
      {flip ? `The support's switch round was tested for ${flip.options} options at ${flip.rounds} settings each (${count(flip.battles)} battles). ` : ""}
      {missing ? "The support search's count of teams and battles was not recorded on this run; it is added at the next re-sim." : ""}
    </p>
  );
}

function OptionPanel({ option, place, family }: { option: SupportOption; place: number; family: FamilyRow }) {
  const two = option.support.length > 1;
  return (
    <section className="flex flex-col gap-3 rounded-3xl border-2 border-gold/50 bg-parchment-deep/30 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-display text-xs font-extrabold tracking-widest text-chrome/70">{option.source ? `Full team ${place}` : option.snappyRoom ? `Support party ${place}` : `Support option ${place}`}</p>
          <h3 className="font-display text-xl font-extrabold text-chrome">
            <SupportName option={option} />
            {option.popular ? <PopularTag /> : null}
            {option.source ? <SourceTag searched={option.source.searched} /> : null}
            {option.banePair ? <BanePairTag /> : null}
          </h3>
          <p className="text-sm font-bold text-chrome">
            {option.snappyRoom
              ? `${millions(option.damage)}* room damage with two Snappy Comeback teams and one ${option.snappyRoom.regular.map((id) => monster(id).name).join(" + ")} party${winText(option)} · Team Bonus ×${option.bonus.toFixed(1)}`
              : option.room
                ? `${millions(option.room.own)}* from this party, ${millions(option.damage)} room damage with two Snappy Comeback parties and a Michelos party${winText(option)} · Team Bonus ×${option.bonus.toFixed(1)}`
                : `${millions(option.damage)}* room damage, all four parties (about ${millions(option.damage / 4)} from one party)${winText(option)} · Team Bonus ×${option.bonus.toFixed(1)}`}
          </p>
          {option.snappyRoom ? (
            <p className="mt-1 text-xs font-bold text-chrome">
              {`A support party for rooms with Snappy Comeback teams. It brings no Attacker: it heals, revives other parties with Kazing, and stays up (${option.wipes.toFixed(2)} wipes a battle). Set Kazing and Omniheal to high priority: it revives a fallen party at once, heals any party below about 30% HP, and spends its other turns on buffs and debuffs. Prezing and Kerplunk Dance stay off: a party that falls under Prezing comes back without its Snappy Comeback hits, and Kerplunk Dance knocks the caster out. Kabuff, Insulatle, Buffer Zone and the boss debuffs that cut his damage stay off too, so nothing softens the hits that knock the Snappy parties out. In the simulator they mostly fall to their own Frenzy critical hits, which ignore defence, so turning those on changes little: ${millions(option.snappyRoom.cutsOn.damage)}${option.snappyRoom.cutsOn.winRound ? `, winning in round ${option.snappyRoom.cutsOn.winRound}` : ""}.${option.snappyRoom.trooper ? " Four small monsters with Tactical Trooper (sometimes two actions; Tactical Commander is large only): more heals, revives, buffs and debuffs a round. Omniheal heals every party, so its heals also keep the Snappy parties up a little longer." : ""}`}
            </p>
          ) : null}
          {option.snappyRoom?.pure ? (
            <p className="mt-1 text-xs font-bold text-chrome">
              {`Buffs, debuffs and heals only: its damage skills are turned off too, so it never attacks the boss. The simulator gives each attack that hits the boss Team Bonus points, fitted to real Robbin' 'Ood rooms though the game's tables give attacks none, and that is where the other support parties get their lead. If attacks don't add to the Team Bonus, this party comes out ahead: ${millions(option.snappyRoom.pure.damage)} (Team Bonus ×${option.snappyRoom.pure.bonus.toFixed(1)}${option.snappyRoom.pure.winRound ? `, winning in round ${option.snappyRoom.pure.winRound}` : ""}) against ${millions(option.snappyRoom.pure.top)} for the top support party.`}
            </p>
          ) : null}

          {SHOW_SWITCH && option.flip ? (
            <p className="mt-1 text-sm font-extrabold text-chrome">{`Support tactic: ${flipText(option.flip.from)}.`}</p>
          ) : null}
          {option.source ? (
            <p className="mt-1 text-xs font-bold text-chrome">
              {option.source.url ? (
                <>
                  {"From "}
                  <a href={option.source.url} target="_blank" rel="noreferrer" className={underline}>
                    this video
                  </a>
                  {". "}
                </>
              ) : null}
              {"A complete team of its own: it doesn't use the Attacker picked above. "}
              {option.source.swapped
                ? `This copy puts Sugarstar Slime in the ${monster(option.source.swapped).name}'s place, with the same skills and gear. `
                : null}
              {option.source.searched
                ? option.source.note ?? "Found by a simulator search."
                : option.source.seen || !option.source.url
                  ? "The skills and personalities are a real player's, from observed battles. Crowns and workshop traits weren't observed, so they were tuned in the simulator."
                  : "Personality, crowns, and workshop traits were not given, so they were tuned in the simulator the same way as the other teams."}
            </p>
          ) : null}
          {option.banePair ? (
            <p className="mt-1 text-xs font-bold text-chrome">
              Both monsters carry the family's Über bane, so the support's attacks get the same ×3 as the Attacker's.
            </p>
          ) : null}
          {option.support.some((m) => m.id === option.attacker.id) ? (
            <p className="mt-1 text-xs font-bold text-chrome">
              The support is a second copy of the Attacker. It carries the same Über bane, so this is really two attackers.
            </p>
          ) : null}
        </div>
        <Link
          to="/team"
          search={plannerSearch(option)}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border-2 border-gold bg-chrome px-4 font-display text-sm font-extrabold text-gold shadow-[0_4px_0_rgb(0_0_0_/0.25)] transition hover:-translate-y-0.5 hover:bg-chrome-hi"
        >
          <Users className="size-4" strokeWidth={3} aria-hidden />
          Open in team planner
        </Link>
      </div>
      <div className={cn("grid gap-4", option.support.length > 2 ? "md:grid-cols-2 xl:grid-cols-4" : two ? "lg:grid-cols-3" : "md:grid-cols-2")}>
        {option.snappyRoom
          ? [...option.support, option.attacker].map((member, index) => (
              <MemberCard key={`${member.id}-${index}`} member={member} role={`Support ${index + 1}`} />
            ))
          : null}
        {option.snappyRoom
          ? null
          : option.support.map((member, index) => (
              <MemberCard key={`${member.id}-${index}`} member={member} role={two ? `Support ${index + 1}` : "Support"} />
            ))}
        {option.snappyRoom ? null : (
          <MemberCard member={option.attacker} role={option.attackerRole ?? `Attacker · ${TRAITS[family.bane]?.name ?? ""}`} attacker />
        )}
      </div>
      {option.lineageDamage ? <LineageNote damage={option.lineageDamage} /> : null}
      {option.snappyRoom && !option.lineageDamage && [...option.support, option.attacker].every((m) => m.lineage) ? (
        <p className="text-xs font-bold text-chrome">
          Lineages and personalities: the most HP + MP each member can be built with (Visionary adds 200 MP and lowers nothing), so the party stays up and keeps casting. The figures above are simulated with them.
        </p>
      ) : null}
      {SHOW_SWITCH ? <FlipTable option={option} /> : null}
    </section>
  );
}

function LineageNote({ damage }: { damage: NonNullable<SupportOption["lineageDamage"]> }) {
  const gain = damage.even > 0 ? (damage.tuned / damage.even - 1) * 100 : 0;
  return (
    <p className="text-xs font-bold text-chrome">
      {gain >= 0.5
        ? `Lineages: each member's lineage was picked by simulating this team against the boss. They deal ${gain.toFixed(1)}% more room damage than the most even lineage on every member (${damage.seeds} runs each).`
        : `Lineages: each member's lineage was tested by simulating this team against the boss. The lineages shown and the most even lineage on every member deal about the same damage, within 0.5% (${damage.seeds} runs each).`}
    </p>
  );
}

function farmPlanner(supports: FarmMember[], burster: FarmMember) {
  return { main: [...supports, burster].map((m) => `${m.id}~`).join(","), reserve: "" };
}

/** The footnote behind every starred damage figure. */
const MAX_BUILD_NOTE = "Modeled with max stats and the maximum + on every monster.";

function thousands(value: number) {
  return value.toLocaleString("en-US");
}

/** The farming burster: "universal" (no bane) or a boss family (its plain bane plus one other trait). */
type BursterPick = "universal" | Family;

function BursterSwitch({ pick, onPick }: { pick: BursterPick; onPick: (pick: BursterPick) => void }) {
  const button = (key: BursterPick, label: string, icon: Family | null) => {
    const on = key === pick;
    return (
      <button
        key={key}
        type="button"
        aria-pressed={on}
        onClick={() => onPick(key)}
        className={cn(
          "inline-flex min-h-11 items-center gap-2 rounded-lg border-2 px-3 font-display text-sm font-extrabold transition",
          on ? "border-chrome bg-chrome text-gold" : "border-chrome/40 bg-parchment text-chrome hover:border-chrome",
        )}
      >
        {icon ? <FamilyIcon family={icon} size="sm" /> : null}
        {label}
      </button>
    );
  };
  return (
    <div role="group" aria-label="Boss family you are fighting" className="mt-1.5 flex flex-wrap gap-1.5">
      {button("universal", "Universal (any boss)", null)}
      {FARM.families.map((row) => button(row.family, familyLabel(row.family), row.family))}
    </div>
  );
}

/** A skill and the Team Bonus buffs it teaches. */
function SkillWithBuffs({ tree, buffs, first }: { tree: string; buffs: string[]; first?: string }) {
  const reach = FARM.buffReach ?? {};
  const room = buffs.filter((b) => (reach[b] ?? "room") === "room").length;
  const ordered = [...buffs].sort((x, y) => (x === first ? -1 : y === first ? 1 : 0));
  return (
    <span>
      <Link to="/skills" search={{ skill: tree }} className={cn("font-bold", underline)}>
        {SKILLS[tree]?.name ?? tree}
      </Link>
      <span className="text-chrome/70">
        {buffs.length ? ` · ${room} of ${buffs.length} buff${buffs.length === 1 ? "" : "s"} reach the room` : first ? ` · casts ${first}, no Team Bonus buffs` : " · no Team Bonus buffs"}
        {ordered.length ? ": " : ""}
        {ordered.map((b, index) => (
          <span key={b}>
            {index > 0 ? ", " : null}
            <span className={(reach[b] ?? "room") === "room" ? "font-bold text-chrome" : undefined}>{b}</span>
            {reach[b] === "single" ? " (one ally)" : reach[b] === "self" ? " (own party)" : ""}
          </span>
        ))}
      </span>
    </span>
  );
}

/**
 * Support skills. Each support casts one buff before the burst, and a monster never recasts a buff that is already
 * up, so a skill with more buffs to fall back on is safer in a room of teams like this one.
 */
function SupportSkills({ supports, buckets }: { supports: FarmMember[]; buckets: NonNullable<typeof FARM.skillBuckets> }) {
  const bucketOf = (tree: string) => buckets.find((b) => b.trees.includes(tree));
  const others = buckets.filter((b) => !supports.some((m) => bucketOf(m.skills[0]) === b)).slice(0, 10);
  return (
    <section className="flex flex-col gap-3 rounded-2xl border-2 border-gold/40 bg-parchment-deep/40 p-4 text-sm text-chrome">
      <div>
        <h2 className="font-display text-xl font-extrabold">Support skills</h2>
        <p className="mt-1 text-xs leading-relaxed">
          Only buffs earn Team Bonus. Each support casts one before the burst, and in a room where every party runs a
          team like this, the buff it wants first is often already up. A monster never recasts a buff that is up: it
          casts another buff from its skill, or attacks and earns nothing. So a skill wants many buffs to fall back on,
          and above all buffs that reach the whole room: a room-wide buff earns Team Bonus from every party it lands
          on, while a buff on one ally or on the caster earns it once. Room-wide buffs are in bold. That is why
          Smarty-Pants, with four room-wide buffs, beats Mouth Guard's seven, three of which reach one ally or the
          caster (about 9% more burst). Black Light earns no Team Bonus, but it lowers every enemy resistance a stage
          (25 points), and Magic Burst hits harder for it. Any skill with the same first move works in its place.
        </p>
      </div>
      <div className="grid gap-2 md:grid-cols-3">
        {supports.map((m) => {
          const tree = m.skills[0];
          const bucket = bucketOf(tree);
          const alternatives = bucket ? bucket.trees.filter((t) => t !== tree).slice(0, 4) : [];
          return (
            <div key={m.id} className="rounded-xl border-2 border-chrome bg-gold/30 p-3 text-xs leading-relaxed">
              <p className="font-display text-sm font-extrabold">
                <MonsterName id={m.id} />
              </p>
              <p className="mt-1">
                <SkillWithBuffs tree={tree} buffs={bucket?.buffs[tree] ?? []} first={bucket?.move} />
              </p>
              {bucket ? (
                <p className="mt-1 font-bold">
                  First move: {bucket.move}
                </p>
              ) : null}
              {alternatives.length ? (
                <>
                  <p className="mt-2 font-display font-extrabold">Same first move, also fine</p>
                  <ul className="flex flex-col gap-0.5">
                    {alternatives.map((t) => (
                      <li key={t}>
                        <SkillWithBuffs tree={t} buffs={bucket?.buffs[t] ?? []} first={bucket?.move} />
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
            </div>
          );
        })}
      </div>
      {others.length ? (
        <div className="overflow-x-auto">
          <p className="font-display text-sm font-extrabold">Other first moves</p>
          <p className="text-xs text-chrome/70">
            The burst with that move's widest skill on one of the recommended supports, in place of its own.
          </p>
          <table className="mt-1 w-full min-w-[30rem] border-collapse text-left text-xs">
            <thead className="font-display font-extrabold tracking-wide text-chrome/70">
              <tr>
                <th className="py-1 pr-2">First move</th>
                <th className="py-1 pr-2">Widest skill</th>
                <th className="py-1 pr-2 text-right">Skills</th>
                <th className="py-1 text-right">Burst</th>
              </tr>
            </thead>
            <tbody>
              {others.map((b) => (
                <tr key={b.move} className="border-t border-gold/40">
                  <td className="py-1 pr-2 font-bold">{b.move}</td>
                  <td className="py-1 pr-2">
                    <SkillWithBuffs tree={b.trees[0]} buffs={b.buffs[b.trees[0]] ?? []} first={b.move} />
                  </td>
                  <td className="py-1 pr-2 text-right tabular-nums">{b.trees.length}</td>
                  <td className="py-1 text-right tabular-nums">{thousands(b.burst)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}

function FarmingBattle() {
  const [pick, setPick] = useState<BursterPick>("universal");
  const familyRow = pick === "universal" ? null : FARM.families.find((row) => row.family === pick);
  const bursterMember = familyRow?.burster ?? FARM.burster;
  const burster = monster(bursterMember.id);
  const craftLabel = (key: string) => TRAITS[key]?.name ?? key;
  const supports = FARM.supports;
  const ranking = FARM.ranking;
  // Trees whose first move is Black Light: a support in that slot is a −Res Support.
  const blackLightTrees = new Set(FARM.skillBuckets?.find((b) => b.move === "Black Light")?.trees ?? []);
  return (
    <>
      <section className="rounded-2xl border-2 border-gold/40 bg-parchment-deep/40 p-4 text-sm leading-relaxed text-chrome">
        <p className="font-display text-xs font-extrabold tracking-widest text-chrome/70">Online · joint battle</p>
        <h1 className="mt-1 font-display text-2xl font-extrabold text-chrome md:text-3xl">Farming battles: one Magic Burst</h1>
        <p className="mt-2">
          A party in a joint battle shares one MP gauge. Four small monsters fill it: on the first round three supports buff the room for
          Team Bonus or lower the boss's resistances, then the burster spends the whole gauge on Magic Burst. Every
          member is small and carries MP Booster IV and III. The three supports are the same for every boss: the best
          three small supports the simulator found, each with a different first move. Only the burster's accessory changes: the Universal
          burster carries no bane, so it fits every boss family. When you know the boss's family, pick it under "Which boss are you fighting?": the
          burster wears that family's bane plus one other trait. One accessory can't carry the same trait twice.
        </p>
        <h2 className="mt-3 font-display text-xs font-extrabold tracking-widest text-chrome/70">Which boss are you fighting?</h2>
        <p className="mt-1 text-xs">
          Pick the family of the boss in your farming battle. The burster's accessory changes to that family's bane.
          Pick Universal if you don't know the family, or the boss changes from battle to battle.
        </p>
        <BursterSwitch pick={pick} onPick={setPick} />
        <p className="mt-3 font-display text-base font-extrabold">
          {familyRow
            ? `${thousands(familyRow.burst)}* Magic Burst damage on a ${familyLabel(familyRow.family)} boss · Universal does ${thousands(familyRow.universal)}* on the same boss · ${familyRow.burster.accessoryTraits.map(craftLabel).join(" + ")} on the accessory`
            : `${thousands(FARM.burst)}* Magic Burst damage on average · ${thousands(FARM.partyMp)} MP in the gauge · Team Bonus ×${FARM.bonus.toFixed(1)}`}
        </p>
        <p className="mt-1 text-xs">
          {`* ${MAX_BUILD_NOTE} Magic Burst has a single-hit limit of 60,000 in game, but this sim hits a target dummy with no limit, so real damage varies with the boss's resistances.`}
        </p>
        {familyRow?.runnersUp?.length ? (
          <p className="mt-1 text-sm">
            {"Next best bursters with the bane: "}
            {familyRow.runnersUp.slice(0, 2).map((r, index) => (
              <span key={r.id}>
                {index > 0 ? ", " : null}
                <MonsterName id={r.id} /> {thousands(r.burst)}
              </span>
            ))}
            .
          </p>
        ) : null}
      </section>

      <section className="flex flex-col gap-3 rounded-3xl border-2 border-gold/50 bg-parchment-deep/30 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-display text-xs font-extrabold tracking-widest text-chrome/70">Recommended team</p>
            <h2 className="font-display text-xl font-extrabold text-chrome">
              {supports.map((m, index) => (
                <span key={m.id}>
                  {index > 0 ? " + " : null}
                  <MonsterName id={m.id} />
                </span>
              ))}
              {" + "}
              <MonsterName id={burster.id} />
            </h2>
          </div>
          <Link
            to="/team"
            search={farmPlanner(supports, bursterMember)}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border-2 border-gold bg-chrome px-4 font-display text-sm font-extrabold text-gold shadow-[0_4px_0_rgb(0_0_0_/0.25)] transition hover:-translate-y-0.5 hover:bg-chrome-hi"
          >
            <Users className="size-4" strokeWidth={3} aria-hidden />
            Open in team planner
          </Link>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {supports.map((member, index) => (
            <MemberCard key={member.id} member={member} role={`Support ${index + 1}`} lineageLabel="Lineage (most MP)" />
          ))}
          <MemberCard
            lineageLabel="Lineage (most MP)"
            member={bursterMember}
            role={familyRow ? `Burster · ${familyLabel(familyRow.family)} bosses` : "Burster · Universal"}
            attacker
          />
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            title: "Burster goes after the buffs",
            body: "A party casts all its buffs and debuffs before any of its attacks, so the burst always follows its own supports. It casts nothing but Magic Burst.",
          },
          {
            title: "Why Gangleclaw",
            body: "Magic Burst is a light spell. Gangleclaw has Sizzmeister (×1.15 light damage; Magic Burst still spends every MP), Ultra Crafty Sizzer for more light damage, and Big Bully (×1.2 on large bosses). Small monsters have no Über bane, so Gangleclaw stays the burster for every family and only its accessory changes.",
          },
          {
            title: "One skill each",
            body: "Each support casts one buff before the burst. The other two skill slots are MP Booster IV and III, and every crown is the Crown of Magic.",
          },
          {
            title: "Two traits on every crown",
            body: "Each Accessory Workshop trait upgrades the accessory a level: the Crown of Magic gives 50 MP, then 75, then 100 with two traits. One accessory can't carry the same trait twice, but two different traits both count. Every support wears Auto-Cadabra, which refills the shared gauge after every monster has acted, ready for a second burst if the boss survives. The Black Light caster adds Crafty Debilitator: it lowers the boss's debuff resistance, and the game's battle tables roll Black Light against that same resistance, so Black Light lands more often (Jester Slime's own Ultra Crafty Debilitator is why it beats Gem Slime there). The other two add Auto-Restora.",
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

      {FARM.skillBuckets?.length ? <SupportSkills supports={supports} buckets={FARM.skillBuckets} /> : null}

      <section className="flex flex-col gap-2 rounded-2xl border-2 border-gold/40 bg-parchment-deep/40 p-4 text-sm text-chrome">
        <h2 className="font-display text-xl font-extrabold">Top supports</h2>
        <p className="text-xs">
          Each monster takes one slot of the recommended team in turn and keeps that slot's build (skill, personality,
          crown, and traits), so this compares the monsters alone. Its best burst with the Universal burster is listed.
          The list shows the best 25, every recommended support, and always Metal Slime, Metal King Slime, Liquid Metal
          Slime, Gem Slime, Fuzzy, and The Darkling, with . . . where ranks in between are left out. 💀 marks a −Res Support: its best slot is the Black
          Light caster's, lowering the boss's resistances before the burst. ★ marks Tactical Trooper: the monster
          sometimes acts twice in a turn, so it can cast a second buff.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[24rem] border-collapse text-left">
            <thead className="font-display text-xs font-extrabold tracking-wide text-chrome/70">
              <tr>
                <th className="py-1.5 pr-2">#</th>
                <th className="py-1.5 pr-2">Support</th>
                <th className="py-1.5 pr-2 text-center" title="−Res Support: casts Black Light to lower the boss's resistances">
                  −Res Support
                </th>
                <th className="py-1.5 pr-2 text-center" title="Tactical Trooper: sometimes acts twice in a turn">
                  Tactical Trooper
                </th>
                <th className="py-1.5 pr-2 text-right">HP</th>
                <th className="py-1.5 pr-2 text-right">MP</th>
                <th className="py-1.5 text-right">Burst</th>
              </tr>
            </thead>
            <tbody>
              {ranking.map((row, index) => {
                const m = monster(row.id);
                const pick = supports.some((s) => s.id === row.id);
                // Tactical Trooper (行動回数１から２) on a small monster: sometimes two actions, so two buffs.
                const trooper = m.traits.some((t) => t.key === "行動回数１から２" && !t.largeOnly);
                const negRes = blackLightTrees.has(row.skills[0]);
                const rank = row.rank ?? index + 1;
                const previous = index > 0 ? (ranking[index - 1].rank ?? index) : 0;
                return (
                  <Fragment key={row.id}>
                  {rank > previous + 1 ? (
                    <tr className="border-t border-gold/40" aria-label="ranks left out">
                      <td colSpan={7} className="py-1 text-center font-display font-extrabold tracking-[0.5em] text-chrome/60">
                        . . .
                      </td>
                    </tr>
                  ) : null}
                  <tr className={cn("border-t border-gold/40", pick ? "bg-gold/40" : null)}>
                    <td className="py-1.5 pr-2 font-display font-extrabold">{rank}</td>
                    <td className="py-1.5 pr-2">
                      <Link to="/monster" search={{ monster: m.id }} className="flex items-center gap-2 font-display font-extrabold hover:underline">
                        <MonsterSprite id={m.id} family={m.family} size={32} alt="" />
                        <span>
                          <MonsterName id={m.id} />
                        </span>
                      </Link>
                    </td>
                    <td className="py-1.5 pr-2 text-center text-lg leading-none">
                      {negRes ? <span title="−Res Support: casts Black Light">💀</span> : null}
                    </td>
                    <td className="py-1.5 pr-2 text-center text-lg leading-none text-rank">
                      {trooper ? <span title="Tactical Trooper: sometimes acts twice">★</span> : null}
                    </td>
                    <td className="py-1.5 pr-2 text-right tabular-nums">{thousands(row.hp)}</td>
                    <td className="py-1.5 pr-2 text-right tabular-nums">{thousands(row.mp)}</td>
                    <td className="py-1.5 text-right tabular-nums">{thousands(row.burst)}</td>
                  </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs">
          The highlighted rows are the recommended team. The Time Being always stays in: with Tactical Trooper it can
          act twice in a turn, and two buffs, with two chances to find one that is not already up, build Team Bonus
          faster in a room of four teams. Any other monster joins only when it clearly beats the one it replaces on the
          same battles; a few points either way is a tie.
        </p>
      </section>

      <p className="rounded-2xl border-2 border-gold/40 bg-parchment-deep/40 p-4 text-xs leading-relaxed text-chrome">
        {`These come from the battle simulator: the first round only, ${FARM.seeds} runs on each arena class from G to A. Every room holds four parties running this same team. The parties act in agility order, and each casts its buffs and debuffs before its burster attacks, so a party that goes first bursts before the others have buffed. Trait chances use the online figures, and resistance breaks and stages follow the game's battle tables. A family figure uses that family's stand-in boss (the Category S boss with Robbin' 'Ood's resistances), which is why every family shows the same burst. One accessory can't carry the same trait twice, and each Accessory Workshop trait upgrades the accessory a level. `}
        The simulator leaves Magic Burst's caps off, including the 60,000 single-hit limit, because the boss is a target
        dummy. The burst is the MP it spends × 1.5, times Team Bonus and the boss's light resistance.
        {FARM.searched
          ? ` The support search tried ${count(FARM.searched.species)} species and ${count(FARM.searched.trees)} skill trees: ${count(FARM.searched.teams)} teams over ${count(FARM.searched.battles)} battles.${FARM.searched.bursters ? ` The burster search tried ${FARM.searched.bursters.bursters} bursters with ${FARM.searched.bursters.traits} workshop traits over ${count(FARM.searched.bursters.battles)} battles.` : ""}`
          : " How many combinations the farming search tested isn't recorded yet; the count is added at the next farming re-sim."}
      </p>
    </>
  );
}

const MODES: { key: Mode; label: string; body: string }[] = [
  { key: "challenge", label: "Challenge Battles", body: "Long fights: a large Attacker and its supports." },
  { key: "farm", label: "Farming Battles", body: "Quick clears: one Magic Burst on the first round." },
];

function ModeSwitch({ mode, onPick }: { mode: Mode; onPick: (mode: Mode) => void }) {
  return (
    <div role="group" aria-label="Battle type" className="grid gap-1.5 sm:grid-cols-2">
      {MODES.map((item) => {
        const on = item.key === mode;
        return (
          <button
            key={item.key}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(item.key)}
            className={cn(
              "flex min-h-11 flex-col rounded-xl border-2 px-4 py-2 text-left transition",
              on ? "border-gold bg-chrome text-gold" : "border-gold/50 bg-parchment text-chrome hover:border-gold",
            )}
          >
            <span className="font-display text-lg font-extrabold leading-tight">{item.label}</span>
            <span className="text-xs font-bold opacity-80">{item.body}</span>
          </button>
        );
      })}
    </div>
  );
}

const BANE_CHOICES: { key: BaneChoice; label: string; body: string }[] = [
  { key: "two", label: "All banes", body: "On every accessory that can take one" },
  { key: "attacker", label: "One, on the Attacker", body: "Only the Attacker's accessory" },
  { key: "none", label: "None", body: "No bane on any accessory" },
];

function JointBattle() {
  const search = Route.useSearch();
  const { family, mode = "challenge" } = search;
  const navigate = useNavigate({ from: "/joint" });
  const pickMode = (next: Mode) =>
    void navigate({ search: (prev) => (next === "farm" ? { ...prev, mode: "farm" } : { family: prev.family ?? family }), replace: true, resetScroll: false });
  const current = FAMILIES.find((row) => row.key === family) ?? FAMILIES[0];
  const bane: BaneChoice = search.bane ?? "two";
  /** A family's options for one Attacker under a bane choice, best first. Families not yet re-simmed keep two banes. */
  const shown = (row: FamilyRow, id: string, choice = bane) =>
    optionsFor(row, id)
      .map((option) => withBanes(option, row.options.every((o) => o.banes) ? choice : "two", row))
      .sort((a, b) => scoreOf(b) - scoreOf(a));
  const fresh = (row: FamilyRow, attacker = defaultAttacker(row), choice = bane) => ({
    family: row.key,
    attacker,
    places: defaultPlaces(shown(row, attacker, choice)),
  });
  // The picked Attacker, bane choice, and ticked teams live in the URL, so a comparison can be shared as a link.
  const attacker = search.attacker && attackerChoices(current).some((c) => c.key === search.attacker) ? search.attacker : defaultAttacker(current);
  const listed = shown(current, attacker);
  const fromLink = (search.show ?? "")
    .split(",")
    .map((n) => Number(n) - 1)
    .filter((n) => Number.isInteger(n) && n >= 0 && n < listed.length);
  const places = search.show != null && fromLink.length ? [...new Set(fromLink)].sort((a, b) => a - b) : fresh(current, attacker).places;
  const setSearch = (next: Partial<ChallengeSearch>) =>
    void navigate({
      search: (prev) => {
        const merged = { ...prev, ...next } as Record<string, unknown>;
        for (const k of Object.keys(merged)) if (merged[k] === undefined) delete merged[k];
        return merged as ChallengeSearch;
      },
      replace: true,
      resetScroll: false,
    });
  const hasBanes = current.options.every((option) => option.banes);
  const choice: BaneChoice = hasBanes ? bane : "two";
  const options = shown(current, attacker);
  const pickBane = (next: BaneChoice) => setSearch({ bane: next === "two" ? undefined : next, show: undefined });
  const pick = (key: string) =>
    void navigate({ search: { family: key, ...(mode === "farm" ? { mode } : {}) }, replace: true, resetScroll: false });
  const pickAttacker = (id: string) => setSearch({ attacker: id, show: undefined });
  const toggle = (place: number) => {
    const next = places.includes(place) ? places.filter((p) => p !== place) : [...places, place].sort((a, b) => a - b);
    setSearch({ show: next.map((n) => n + 1).join(",") });
  };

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
        <div className="mx-auto flex max-w-5xl flex-col gap-4">
          <ModeSwitch mode={mode} onPick={pickMode} />
          {mode === "farm" ? (
            <FarmingBattle />
          ) : (
          <>
          <section className="rounded-2xl border-2 border-gold/40 bg-parchment-deep/40 p-4 text-sm leading-relaxed text-chrome">
            <p className="font-display text-xs font-extrabold tracking-widest text-chrome/70">Online · joint battle</p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-chrome md:text-3xl">Joint battle: Support + Attacker</h1>
            <p className="mt-2">
              Two monsters fill the four party slots: a large Attacker, and one large support or two small ones. The
              Attacker is the large monster whose Über …bane trait matches the boss's family. When two monsters carry
              that bane, pick either one. Pick one or more supports to compare them: the
              three best the simulator found, and Archeagle Michelos, the support most players use, tuned the same way.{" "}
              {current.healRule
                ? "Every support knows Omniheal and Zing or Kazing. "
                : "This family is searched again soon so that every support knows Omniheal and Zing or Kazing; its current picks may lack them. "}
              {current.key === "unknown"
                ? "Malroth isn't in the game files online, so the simulator uses his stats read from a battle and the moves he was seen using, in the order he used them: Super Moreheal on himself (about 90,000 HP, even at full HP), Super Sleep Attack, Doomstare, Super Hellitosis, Super Kazammle, Lightning Storm and Super Kasizzle. His attacks on a party hit every monster in it. "
                : current.key === "dragon"
                  ? current.code
                    ? "The True Dragonlord isn't in the game files, so the simulator uses his stats and resistances read from a battle and the five moves he was seen using (Super Black Light, Super Hellitosis, Super Flamesplitter, Super Scathing Comet, Super Hold Fire). His attacks hit every monster in each party: a room whose supports cast no breath barrier was wiped by round 3. "
                    : "The True Dragonlord isn't in the game files. His stats above were read from a battle, but these teams still fight the Dragon stand-in (the Category S arena boss with Dragon family resistances) until the Dragon family is simulated again with them. "
                  : current.key === "robbin-ood"
                    ? `Robbin' 'Ood isn't in the game files, so the simulator used his stats and the moves he was seen using (Super Flame Slash, Super Helm Splitter, Falcon Slash, Hatchet Man) from observed battles. His attacks on a party hit every monster in it. ${current.retiredNote ?? ""} `
                    : ""}
              Compare the teams by damage, not by how much HP they lose.{" "}
              <strong className="font-extrabold">
                Keep the supports on heals and buffs until the Team Bonus is high, then switch them to attacking.
              </strong>
            </p>
            {current.bossRules?.massacre ? (
              <p className="mt-2">
                {`This family's boss also uses Massacre: once each time it is enraged at rage level ${current.bossRules.massacre.level} or higher, it hits every party for ${current.bossRules.massacre.damage.toLocaleString("en-US")} damage. That comes from observed battles, since the move isn't in the game files. Teams that fall to it sit out until they come back, and monsters with Snappy Comeback hit the boss back as they fall.`}
              </p>
            ) : null}
            {[
              { title: "Challenge boss", rows: FAMILIES.filter((row) => !RETIRED_BOSSES.has(row.key)) },
              { title: "Gone (teams kept for reference)", rows: FAMILIES.filter((row) => RETIRED_BOSSES.has(row.key)) },
            ]
              .filter((group) => group.rows.length)
              .map((group) => (
                <div key={group.title}>
                  <h2 className="mt-3 font-display text-xs font-extrabold tracking-widest text-chrome/70">{group.title}</h2>
                  <div role="group" aria-label={group.title} className="mt-1.5 flex flex-wrap gap-1.5">
                    {group.rows.map((row) => {
                      const on = row.key === current.key;
                      const retired = RETIRED_BOSSES.has(row.key);
                      return (
                        <button
                          key={row.key}
                          type="button"
                          aria-pressed={on}
                          onClick={() => pick(row.key)}
                          title={retired ? "No longer in the game" : undefined}
                          className={cn(
                            "inline-flex min-h-11 items-center gap-2 rounded-lg border-2 px-3 font-display text-sm font-extrabold transition",
                            on ? "border-chrome bg-chrome text-gold" : "border-chrome/40 bg-parchment text-chrome hover:border-chrome",
                            retired && !on && "opacity-60 grayscale",
                          )}
                        >
                          <FamilyIcon family={familyOf(row)} size="sm" />
                          {BOSS_NAMES[row.key] ?? row.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            <BossTile familyKey={current.key} />
            <h2 className="mt-3 font-display text-xs font-extrabold tracking-widest text-chrome/70">
              {`${TRAITS[plainBane(current)]?.name ?? "Bane"} on the accessories`}
            </h2>
            {hasBanes ? (
              <>
                <div role="group" aria-label="Bane on the accessories" className="mt-1.5 grid gap-1.5 sm:grid-cols-3">
                  {BANE_CHOICES.map((item) => {
                    const on = item.key === choice;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        aria-pressed={on}
                        onClick={() => pickBane(item.key)}
                        className={cn(
                          "flex min-h-11 flex-col justify-center rounded-lg border-2 px-3 py-2 text-left transition",
                          on ? "border-chrome bg-chrome text-gold" : "border-chrome/40 bg-parchment text-chrome hover:border-chrome",
                        )}
                      >
                        <span className="font-display text-sm font-extrabold leading-tight">{item.label}</span>
                        <span className="text-xs font-bold opacity-80">{item.body}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-xs">
                  The materials for a bane are hard to get. The teams were searched with the bane on every accessory and
                  replayed with it taken off, keeping each accessory's other trait.
                </p>
              </>
            ) : (
              <p className="mt-1.5 text-xs">
                These teams wear the bane on every accessory. The Attacker-only and no-bane figures come with this family's next re-sim.
              </p>
            )}
            {attackerChoices(current).length > 1 ? (
              <>
                <h2 className="mt-3 font-display text-xs font-extrabold tracking-widest text-chrome/70">Attacker</h2>
                <div role="group" aria-label="Attacker" className="mt-1.5 grid gap-1.5 sm:grid-cols-3">
                  {attackerChoices(current).map(({ key: id, role }) => {
                    const on = id === attacker;
                    const best = shown(current, id)[0];
                    // A full-team plan shows its last member (the card it calls the Snappy Comeback one).
                    const row = monster(role ? (best?.attacker.id ?? current.attackers[0]) : id);
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => pickAttacker(id)}
                        className={cn(
                          "flex min-h-11 items-center gap-2 rounded-lg border-2 px-3 py-2 text-left transition",
                          on ? "border-chrome bg-chrome text-gold" : "border-chrome/40 bg-parchment text-chrome hover:border-chrome",
                        )}
                      >
                        <MonsterSprite id={row.id} family={row.family} size={36} alt="" />
                        <span className="min-w-0">
                          <span className="block font-display text-sm font-extrabold leading-tight">
                            {role ? role : <MonsterName id={row.id} />}
                          </span>
                          <span className="block text-xs font-bold opacity-80">
                            {role
                              ? `${best?.group ? "Teams" : "Full teams"} · best ${best ? millions(scoreOf(best)) : "—"}`
                              : `Rank ${row.rank} · best ${best ? millions(scoreOf(best)) : "—"}`}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-xs">
                  {`The supports were searched with ${monster(current.attackers[0]).name} and replayed with ${current.attackers.length > 2 ? "the others" : "the other"} on the same seeds. Full teams from observed battles have their own choice.`}
                  {current.options.some((o) => o.group === "Two Über banes")
                    ? " Two Über banes: both monsters carry the family's Über bane, and one of them supports."
                    : ""}
                  {current.options.some((o) => o.group === "Kazing + Prezing")
                    ? " Kazing + Prezing: the support knows both, so a party can bring a fallen monster back and keep an auto-revive up against a boss that wipes parties."
                    : ""}
                  {current.options.some((o) => o.snappyRoom)
                    ? " Snappy support: a whole party with no Attacker, for rooms with Snappy Comeback teams. It keeps itself up and revives the Snappy parties, and casts nothing that softens the boss's hits."
                    : ""}
                </p>
              </>
            ) : null}
            <h2 className="mt-3 font-display text-xs font-extrabold tracking-widest text-chrome/70">
              Supports to show (pick any)
            </h2>
            <div role="group" aria-label="Supports to show" className="mt-1.5 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
              {options.map((option, place) => {
                const on = places.includes(place);
                return (
                  <button
                    key={place}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(place)}
                    className={cn(
                      "flex min-h-11 items-center gap-2 rounded-lg border-2 px-3 py-2 text-left transition",
                      on ? "border-chrome bg-chrome text-gold" : "border-chrome/40 bg-parchment text-chrome hover:border-chrome",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-5 shrink-0 items-center justify-center rounded border-2",
                        on ? "border-gold bg-gold text-chrome" : "border-chrome/50",
                      )}
                      aria-hidden
                    >
                      {on ? <Check className="size-3.5" strokeWidth={4} /> : null}
                    </span>
                    <span className="min-w-0">
                      <span className="block font-display text-sm font-extrabold leading-tight">
                        {`${place + 1}. `}
                        <SupportName option={option} />
                        {option.popular ? <PopularTag /> : null}
                        {option.banePair ? <BanePairTag /> : null}
                        {option.source ? <SourceTag searched={option.source.searched} /> : null}
                      </span>
                      <span className="block text-xs font-bold opacity-80">{`${option.room ? `${millions(option.room.own)}* from this party` : `${millions(option.damage)}* room damage`}${winText(option, true)}${option.source ? " · full team" : ""}`}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-xs">{`* ${MAX_BUILD_NOTE}`}</p>
          </section>

          {places.length === 0 ? (
            <p className="rounded-2xl border-2 border-gold/40 bg-parchment-deep/40 p-4 text-center font-display font-extrabold text-chrome">
              Pick a support above to see its build.
            </p>
          ) : (
            places
              .filter((place) => options[place])
              .map((place) => <OptionPanel key={`${current.key}-${attacker}-${place}`} option={options[place]} place={place + 1} family={current} />)
          )}

          <section className="grid gap-3 sm:grid-cols-3">
            {(attacker === roleKey("Snappy Comeback") || attacker === roleKey("Snappy support")
              ? [
                  {
                    title: "Frenzy on purpose",
                    body: "A Snappy Comeback party uses Frenzy to knock itself out. A Small monster's Frenzy hits the boss 5 times in 8 and its own party 3 in 8, never another player's party. When it hits its own party it strikes all four monsters, and every point past 0 HP is stored. Each time the party's HP runs out, every Snappy Comeback member hits the boss for 50-150% of everything stored so far, with the Team Bonus on top. So attack on the Frenzy users is what makes the comebacks big.",
                  },
                  {
                    title: "Let them fall",
                    body: "The party must fall to hit back. In a room with Snappy parties, turn off Prezing (a party under Prezing comes back without hitting back) and Kerplunk Dance, and leave out Kabuff, Insulatle, Buffer Zone and the boss debuffs that cut his damage.",
                  },
                  {
                    title: "Kazing brings them back",
                    body: "A fallen party sits out two rounds. A support with Kazing brings it back at once, so it can fall and hit again sooner.",
                  },
                ]
              : [
              {
                title: "Spam Critical Gambit",
                body: "Never Frenzy. It can hit your own support, and in a two-monster party it often does.",
              },
              {
                title: "Bane on the accessory",
                body: "The plain bane for the boss's family is the biggest single jump in damage, on the Attacker first. Use the switch above to see what each one adds.",
              },
              {
                title: "Heal and revive",
                body: "Give the support Omniheal and Zing or Kazing, so the party can recover whatever the live boss does. The re-simmed families require both.",
              },
            ]
            ).map((tip) => (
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
            <h2 className="font-display text-xl font-extrabold text-chrome">Every boss family</h2>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {FAMILIES.flatMap((row) => row.attackers.map((id) => ({ row, id }))).map(({ row, id }) => {
                const on = row.key === current.key && id === attacker;
                const attackerRow = monster(id);
                const top = shown(row, id)[0];
                return (
                  <li key={`${row.key}-${id}`}>
                    <button
                      type="button"
                      onClick={() =>
                        void navigate({ search: { family: row.key, attacker: id }, replace: true, resetScroll: false })
                      }
                      aria-pressed={on}
                      aria-label={`Show the ${row.label} teams with ${attackerRow.name}`}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-xl border-2 p-2 text-left text-chrome transition",
                        on ? "border-chrome bg-gold/70" : "border-gold/40 bg-parchment-deep/40 hover:border-chrome",
                      )}
                    >
                      <MonsterSprite id={attackerRow.id} family={attackerRow.family} size={32} alt="" />
                      <span className="min-w-0">
                        <span className="flex items-center gap-1 font-display text-xs font-extrabold">
                          <FamilyIcon family={familyOf(row)} size="sm" />
                          {row.label}
                        </span>
                        <span className="block truncate font-display text-sm font-extrabold leading-tight">
                          <MonsterName id={attackerRow.id} />
                        </span>
                        <span className="block text-xs font-bold">{top ? `best ${millions(top.damage)}` : ""}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <p className="rounded-2xl border-2 border-gold/40 bg-parchment-deep/40 p-4 text-xs leading-relaxed text-chrome">
            {`These come from the battle simulator, ${DATA.rounds} rounds, ${DATA.seeds} runs each, in a room like the real ones: the team, two Snappy Comeback parties (the two builds seen most in real rooms) and one Archeagle Michelos party. A room of four copies of one team built a Team Bonus several times higher than real rooms reach. The partners are the same for every team, so differences in room damage come from the team itself. `}
            {current.options.some((o) => o.winShare != null)
              ? "The boss refills when he falls so every team plays all 10 rounds; \"wins in round N\" is the median round the room first deals his full HP. A real room mixes different parties, so it wins sooner or later than that. "
              : ""}
            {current.code ? (
              <>
                The online boss is not in the game files, so the simulator plays the Category S arena boss with this
                boss's stats, resistances and observed moves. Damage follows the game's own battle code, as on the PvP
                page: level 99 builds, its damage formulas, critical hits and dodges, and only the strongest bane on a
                monster. An Über bane (×3) is not raised by a plain bane on the same monster's accessory, so the plain
                bane only pays on monsters without an Über bane. A monster can carry Attack Booster III and Attack
                Booster IV at the same time. An accessory can't carry the same trait twice.
              </>
            ) : (
              <>
                The online bosses are not in the game files, so each family uses a stand-in: the Category S arena boss
                with that family and Robbin' 'Ood's resistances. The game's trait table marks banes as not merged, so the
                simulator multiplies them: an innate Über ×3 and a plain bane at ×2 on the accessory make ×6. If they
                only add up in game, the plain bane is worth less. A monster can carry Attack Booster III and Attack
                Booster IV at the same time. An accessory can't carry the same trait twice, though two different banes
                fit, and an accessory bane stacks with the monster's own.
              </>
            )}
            {current.turnOrder === "steps"
              ? ` Turn order (${current.label}): each round the teams act in agility order (every party and the boss is a team). Within a team, all buffs, debuffs and heals go first, then all attacks, then HP/MP restoration and leech, each step in agility order.`
              : ` Turn order (${current.label}): this family still uses the older model, where every monster acts in its own agility order. It moves to the team-by-team order at its next re-sim.`}
            {current.chanceColumn === "network"
              ? " Online joint battles are network battles, so trait and skill chances use the game's online figures, which are often far higher than offline (Poisonous Touch 40% instead of 4%)."
              : ""}
            {current.rules === "retail"
              ? " Buff, debuff and status lengths, resistance break and ward sizes, resistance stages (25 points each), and the large-size resistance bonus follow the game's battle tables."
              : ""}
          </p>
          <SearchScale searched={current.searched} label={current.label} />
          </>
          )}
        </div>
      </main>
      <p className="bg-chrome px-3 pt-2 text-center text-xs font-bold text-parchment/80">
        Challenge bosses' stats and moves, players' builds, and the Team Bonus curve come from observed battles.
      </p>
      <SiteFooter />
    </div>
  );
}
