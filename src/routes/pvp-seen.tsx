import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import seenData from "@/data/dqm4/PvpSeen.json";
import { FamilyIcon } from "@/components/family-icon";
import { MonsterName } from "@/components/monster-name";
import { MonsterSprite } from "@/components/monster-sprite";
import { RankBadge } from "@/components/rank-badge";
import { PvpNav } from "@/components/pvp-nav";
import { SiteFooter } from "@/components/site-footer";
import { SynthlineWordmark } from "@/components/synthline-wordmark";
import { monster, SKILLS } from "@/lib/monsters";
import { cn } from "@/lib/utils";

type SeenMember = { id: string; size?: string; skills: { name: string; share: number }[] };
/** vs: per team of ours (its species, sorted, joined by ","): [times met, times it beat us]. */
type SeenTeam = {
  species: string[];
  seen: number;
  beatUs: number;
  vs: { [ourKey: string]: [number, number] };
  members: SeenMember[];
};
type OurMember = {
  id: string;
  /** Known for the current party only. */
  size?: string;
  plus: number;
  personality: string;
  skills: string[];
  /** The current party's crown and workshop traits; earlier teams' weren't recorded. */
  accessory?: string;
  traits?: string[];
};
/** peak: the highest rank the team reached. build: its main skill set. off: moves set never to be used in game. */
type OurTeam = {
  key: string;
  current: boolean;
  wins: number;
  losses: number;
  peak?: string | null;
  build?: string | null;
  off?: string[];
  members: OurMember[];
};
type Seen = {
  matches: number;
  teams: number;
  from: string;
  to: string;
  /** Our own teams, shown first (the current party, then earlier ones), each with its record in the observed battles. */
  ours?: OurTeam[];
  list: SeenTeam[];
};

const SEEN = seenData as unknown as Seen;

/** Not linked from the home page, like the PvP list. */
export const Route = createFileRoute("/pvp-seen")({
  head: () => ({ meta: [{ title: "PvP teams seen · Synthline" }] }),
  /** team: a team's species ids, sorted, joined by "," (the PvP rank page links here): that row opens and scrolls into view. */
  validateSearch: (search: Record<string, unknown>): { team?: string } =>
    typeof search.team === "string" && search.team ? { team: search.team } : {},
  component: PvpSeen,
});

const num = (value: number) => value.toLocaleString("en-US");
const pct = (value: number) => `${Math.round(value * 100)}%`;

/** English skill set name → its key, for the Skills page's ?skill= link. */
const SKILL_KEY_BY_NAME = new Map(Object.entries(SKILLS).map(([key, s]) => [s.name, key]));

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

function MemberChip({ id, size }: { id: string; size?: string }) {
  const m = monster(id);
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-lg bg-parchment-deep/70 py-1.5 pl-1.5 pr-2">
      <MonsterSprite id={m.id} family={m.family} size={40} alt="" />
      <div className="min-w-0">
        <p className="font-display text-sm font-extrabold leading-tight">
          <MonsterName id={m.id} />
        </p>
        <p className="mt-1 flex items-center gap-1.5">
          {size ? (
            <span className="rounded bg-size-badge px-1 font-display text-[10px] font-extrabold text-white" title={size === "L" ? "Large" : "Small"}>
              {size}
            </span>
          ) : null}
          <FamilyIcon family={m.family} size="sm" />
          <RankBadge rank={m.rank} />
        </p>
      </div>
    </div>
  );
}

/** Each skill set seen on this monster, with the share of sightings that had it. */
function MemberSkills({ member }: { member: SeenMember }) {
  return (
    <div className="rounded-xl border-2 border-gold/40 bg-parchment/70 p-3 text-xs leading-relaxed">
      <Link to="/monster" search={{ monster: member.id }} className="font-display text-sm font-extrabold hover:underline">
        <MonsterName id={member.id} />
      </Link>
      <p className="mt-1 font-display font-extrabold">Skill sets seen</p>
      <ul className="mt-0.5 grid gap-0.5">
        {member.skills.map((s) => (
          <li key={s.name} className="grid grid-cols-[1fr_3rem] items-center gap-2">
            <span className="relative overflow-hidden rounded bg-parchment-deep/60 px-1.5 py-px">
              <span
                className="absolute inset-y-0 left-0 bg-gold/40"
                style={{ width: `${Math.round(s.share * 100)}%` }}
                aria-hidden
              />
              <span className="relative">
                <SkillLink name={s.name} />
              </span>
            </span>
            <span className="text-right font-bold tabular-nums">{pct(s.share)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A link to the PvP battle data page, filtered to one team's battles (their team, or ours). */
function BattlesLink({ search, label }: { search: { team?: string; ours?: string }; label: string }) {
  return (
    <p className="mt-2">
      <Link
        to="/pvp-data"
        search={search}
        className="inline-block rounded-lg border-2 border-chrome/40 bg-parchment px-2.5 py-1 font-display text-xs font-extrabold text-chrome hover:border-chrome"
      >
        {label}
      </Link>
    </p>
  );
}

/** A win-rate bar: green for our teams' wins, red for an observed team's wins against us. */
function WinBar({ share, tone }: { share: number; tone: "ours" | "theirs" }) {
  return (
    <div className="flex items-center gap-2">
      <div className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-parchment-deep">
        <div
          className={cn("absolute inset-y-0 left-0", tone === "ours" ? "bg-emerald-600" : "bg-red-600")}
          style={{ width: `${share * 100}%` }}
        />
      </div>
      <span className="w-14 shrink-0 whitespace-nowrap text-right font-display text-xs font-extrabold tabular-nums">{pct(share)} W</span>
    </div>
  );
}

/** With "All" picked, our teams fold into one bar; it opens to each team's row. */
function OursBar({ teams }: { teams: OurTeam[] }) {
  const [open, setOpen] = useState(false);
  const wins = teams.reduce((n, t) => n + t.wins, 0);
  const losses = teams.reduce((n, t) => n + t.losses, 0);
  return (
    <>
      <li>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex w-full flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-gold bg-parchment-deep/50 px-3 py-2.5 text-left"
        >
          <span className="font-display text-lg font-extrabold">Our teams ({num(teams.length)})</span>
          <span className="text-xs font-bold text-muted">
            {num(wins)}W {num(losses)}L · {open ? "hide" : "expand to see"}
          </span>
        </button>
      </li>
      {open ? teams.map((t) => <OurRow key={t.key} ours={t} />) : null}
    </>
  );
}

/** One of our own teams: its record and each member's build. */
function OurRow({ ours }: { ours: OurTeam }) {
  const [open, setOpen] = useState(false);
  const games = ours.wins + ours.losses;
  return (
    <li className="rounded-2xl border-2 border-gold bg-parchment-deep/50 p-2.5 sm:p-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="grid w-full grid-cols-[2.5rem_1fr] items-center gap-2 text-left lg:grid-cols-[2.5rem_1fr_11rem]"
      >
        <span className="text-center font-display text-2xl font-extrabold text-rank">-</span>
        <span className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-4">
          {ours.members.map((m, i) => (
            <MemberChip key={`${m.id}-${i}`} id={m.id} size={m.size} />
          ))}
        </span>
        <span className="col-span-2 flex flex-col gap-0.5 lg:col-span-1">
          <span className="font-display text-lg font-extrabold">{ours.current ? "Our team" : "Our earlier team"}</span>
          {ours.build ? <span className="text-[11px] font-bold">{ours.build} build</span> : null}
          <WinBar share={games ? ours.wins / games : 0} tone="ours" />
          {ours.peak ? <span className="text-[11px] font-bold">Highest rank: {ours.peak}</span> : null}
          <span className="text-[11px] font-bold text-muted">
            {num(ours.wins)}W {num(ours.losses)}L · {open ? "hide" : "show"}
          </span>
        </span>
      </button>
      {open && ours.off?.length ? (
        <p className="mt-2 text-xs leading-relaxed">
          <span className="font-display font-extrabold">Moves set to never use: </span>
          {ours.off.map((name, i) => (
            <span key={name}>
              {i ? ", " : ""}
              <SkillLink name={name} />
            </span>
          ))}
        </p>
      ) : null}
      {open ? (
        <BattlesLink search={{ ours: ours.key.split("#")[0] }} label="Battles with this team" />
      ) : null}
      {open ? (
        <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {ours.members.map((m, i) => (
            <div key={`${m.id}-${i}`} className="rounded-xl border-2 border-gold/40 bg-parchment/70 p-3 text-xs leading-relaxed">
              <Link to="/monster" search={{ monster: m.id }} className="font-display text-sm font-extrabold hover:underline">
                <MonsterName id={m.id} />
              </Link>
              <p className="text-muted">
                {m.size ? `${m.size === "L" ? "Large" : "Small"} · ` : ""}+{m.plus} · {m.personality}
              </p>
              <p className="mt-1 font-display font-extrabold">Skill sets</p>
              <ol className="list-decimal pl-4">
                {m.skills.map((name) => (
                  <li key={name}>
                    <SkillLink name={name} />
                  </li>
                ))}
              </ol>
              {m.accessory ? (
                <p className="mt-1">
                  <span className="font-display font-extrabold">Accessory: </span>
                  {m.accessory}
                  {m.traits?.length ? ` {${m.traits.join(", ")}}` : ""}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </li>
  );
}

function TeamRow({ team, place, target }: { team: SeenTeam; place: number; target?: boolean }) {
  const [open, setOpen] = useState(Boolean(target));
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (!target) return;
    // after the router's own scroll to the top on navigation
    const t = window.setTimeout(() => ref.current?.scrollIntoView({ block: "center" }), 100);
    return () => window.clearTimeout(t);
  }, [target]);
  return (
    <li
      ref={ref}
      className={cn("rounded-2xl border-2 bg-parchment-deep/30 p-2.5 sm:p-3", target ? "border-chrome" : "border-gold/40")}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="grid w-full grid-cols-[2.5rem_1fr] items-center gap-2 text-left lg:grid-cols-[2.5rem_1fr_11rem]"
      >
        <span className="text-center font-display text-2xl font-extrabold text-rank">{place}</span>
        <span className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-4">
          {team.species.map((id, i) => (
            <MemberChip key={`${id}-${i}`} id={id} size={team.members[i]?.id === id ? team.members[i].size : undefined} />
          ))}
        </span>
        <span className="col-span-2 flex flex-col gap-0.5 lg:col-span-1">
          <span className="font-display text-lg font-extrabold">
            Seen {num(team.seen)} {team.seen === 1 ? "time" : "times"}
          </span>
          <WinBar share={team.beatUs / team.seen} tone="theirs" />
          <span className="text-[11px] font-bold text-muted">
            Beat us {num(team.beatUs)} of {num(team.seen)} · {open ? "hide" : "show"}
          </span>
        </span>
      </button>
      {open ? (
        <BattlesLink search={{ team: [...team.species].sort((a, b) => a.localeCompare(b)).join(",") }} label="Battles against this team" />
      ) : null}
      {open ? (
        <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {team.members.map((m, i) => (
            <MemberSkills key={`${m.id}-${i}`} member={m} />
          ))}
        </div>
      ) : null}
    </li>
  );
}

type Sort = "seen" | "beat";

/** A segmented control in the PvP list's style. */
function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  /** label: text or icons; name: the accessible name when the label is icons. */
  options: { key: T; label: React.ReactNode; name?: string }[];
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
          aria-label={o.name}
          title={o.name}
          onClick={() => onChange(o.key)}
          className={cn(
            "rounded-lg border-2 px-3 py-1.5 font-display text-sm font-extrabold",
            value === o.key
              ? "border-chrome bg-chrome text-gold"
              : "border-gold bg-parchment text-chrome hover:bg-parchment-deep",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function PvpSeen() {
  const { team: targetTeam } = Route.useSearch();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("seen");
  const [ourTeam, setOurTeam] = useState<string>("all");
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    // With one of our teams picked: only the teams it met, counted from its own matches.
    const teams = SEEN.list
      .map((team) => {
        if (ourTeam === "all") return team;
        const v = team.vs[ourTeam];
        return v ? { ...team, seen: v[0], beatUs: v[1] } : null;
      })
      .filter((t): t is SeenTeam => t !== null)
      .sort((a, b) =>
        sort === "beat"
          ? b.beatUs / b.seen - a.beatUs / a.seen || b.seen - a.seen
          : b.seen - a.seen || b.beatUs / b.seen - a.beatUs / a.seen,
      )
      .map((team, i) => ({ team, place: i + 1 }));
    if (!q) return teams;
    return teams.filter(({ team }) => team.species.some((id) => monster(id).name.toLowerCase().includes(q)));
  }, [query, sort, ourTeam]);
  const total = ourTeam === "all" ? SEEN.teams : SEEN.list.filter((t) => t.vs[ourTeam]).length;
  const ourRows = (SEEN.ours ?? []).filter((t) => ourTeam === "all" || t.key === ourTeam);
  const teamOptions = [
    { key: "all", label: "All" },
    ...(SEEN.ours ?? []).map((t) => ({
      key: t.key,
      name: `${t.members.map((m) => monster(m.id).name).join(" + ")}${t.build ? ` (${t.build} build)` : ""}`,
      label: (
        <span className="flex items-center gap-0.5">
          {t.members.map((m, i) => (
            <MonsterSprite key={`${m.id}-${i}`} id={m.id} family={monster(m.id).family} size={28} alt="" />
          ))}
          {t.build ? <span className="ml-1 text-[10px] font-bold">{t.build}</span> : null}
        </span>
      ),
    })),
  ];
  return (
    <div className="flex min-h-screen flex-col bg-chrome text-ink">
      <header className="chrome-bar flex min-h-14 flex-wrap items-center gap-2 px-3 py-2">
        <Link to="/" className="shrink-0 hover:brightness-110" aria-label="Synthline home">
          <SynthlineWordmark className="h-7" />
        </Link>
        <PvpNav />
      </header>
      <section className="border-b-4 border-gold bg-chrome px-4 py-6 text-parchment md:py-8">
        <div className="mx-auto max-w-6xl">
          <p className="font-display text-xs font-extrabold tracking-widest text-gold/80">Ranked · observed battles</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold leading-tight text-gold md:text-5xl">PvP teams seen</h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed md:text-base">
            {`Every opposing team from ${num(SEEN.matches)} observed ranked battles: ${num(SEEN.teams)} different lineups, most seen first. A team is its monsters; the same monsters with different skills count as one team. Open a team for each monster's skill sets and how often each was seen on it.`}
          </p>
        </div>
      </section>
      <main className="stage-field flex-1 px-3 py-5">
        <div className="mx-auto max-w-6xl">
          <label className="mb-3 flex max-w-sm items-center gap-2 rounded-xl border-2 border-gold/60 bg-parchment px-3 py-1.5">
            <span className="font-display text-xs font-extrabold tracking-widest text-muted">MONSTER</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by monster"
              className={cn("w-full bg-transparent text-sm font-bold outline-none")}
            />
          </label>
          <div className="mb-3 grid gap-2">
            <Choice
              label="Sort"
              value={sort}
              onChange={setSort}
              options={[
                { key: "seen", label: "Seen" },
                { key: "beat", label: "% win vs us" },
              ]}
            />
            <Choice label="Our team" value={ourTeam} onChange={setOurTeam} options={teamOptions} />
          </div>
          <p className="mb-2 text-xs font-bold text-muted">
            {num(shown.length)} of {num(total)} teams
          </p>
          <ol className="grid gap-2">
            {query.trim() ? null : ourTeam === "all" && ourRows.length > 1 ? (
              <OursBar teams={ourRows} />
            ) : (
              ourRows.map((t) => <OurRow key={t.key} ours={t} />)
            )}
            {shown.map(({ team, place }) => (
              <TeamRow key={team.species.join(",")} team={team} place={place} target={team.species.join(",") === targetTeam} />
            ))}
          </ol>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
