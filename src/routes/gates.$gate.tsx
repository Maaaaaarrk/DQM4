import { useEffect, useState } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { MonsterSprite } from "@/components/monster-sprite";
import { SiteFooter } from "@/components/site-footer";
import { SynthlineWordmark } from "@/components/synthline-wordmark";
import { gateById, gateRoster, type Gate, type GateMember, type GateTeam } from "@/lib/gates";
import { monster, RANK_ORDER, type Monster, type Rank } from "@/lib/monsters";
import { cn, publicAsset } from "@/lib/utils";
import { MonsterName } from "@/components/monster-name";

export const Route = createFileRoute("/gates/$gate")({
  loader: ({ params }) => {
    const gate = gateById(params.gate);
    if (!gate) throw notFound();
    return gate;
  },
  head: ({ params }) => ({ meta: [{ title: `${gateById(params.gate)?.title ?? "Campaign gate"} · Synthline` }] }),
  component: GatePage,
});

function placeList(areas: string[]): string {
  if (areas.length === 1) return areas[0] ?? "";
  return `${areas.slice(0, -1).join(", ")} and ${areas.at(-1)}`;
}

function stepLimit(gate: Gate): number {
  return gate.order * 2;
}

function talentLine(gate: Gate): string {
  if (gate.order === 1) {
    return `It spends ${gate.talentPoints} talent points on its own skill and has no second skill. Those points are the three-point skill growth at this level, plus 50 percent for the synthesis bonus, kept as a whole number.`;
  }
  if (gate.order === 2) {
    return `It spends ${gate.talentPoints} talent points on its own skill and has no second skill. Those points are the three-point skill growth at this level, plus 75 percent for the synthesis bonus, kept as a whole number.`;
  }
  return `Its own skill is fully unlocked, and it has no second skill. The search allows ${gate.talentPoints} talent points, which reaches the last row of every innate skill in this pool.`;
}

function levelLine(gate: Gate, metal: boolean): string {
  const bonus = Math.max(5, Math.floor(gate.wildLevel / 10));
  const uncapped = gate.wildLevel + bonus;
  const stopped = gate.playerLevel < uncapped;
  const basis = gate.arena
    ? stopped
      ? `That is the highest enemy level in this class, leaving out the unused fourth slot, plus the larger of five levels and ten percent of that level. A monster cannot go past level ${gate.playerLevel}, so the teams stop there.`
      : `That is the highest enemy level in this class, leaving out the unused fourth slot, plus the larger of five levels and ten percent of that level, kept as a whole number.`
    : `That is the wild level plus the larger of five levels and ten percent of the wild level, kept as a whole number.`;
  const simLevel = (metal ? gate.simMetalLevel : undefined) ?? gate.simLevel;
  const level = simLevel
    ? `The suggested level is ${gate.playerLevel}. ${basis} The ten teams are level ${simLevel}, ${metal && gate.simMetalLevel ? "since Metal Slimes make levelling quick" : "a little past that, since this fight is hard at the suggested level"}.`
    : `The ten teams are level ${gate.playerLevel}. ${basis}`;
  const size = gate.simSizes === "both" ? "Each monster can be small or large, and is Professional, which changes no stat." : "Each monster is its default size and Professional, which changes no stat.";
  const talents = gate.simBoosters
    ? `Each monster has three talents, listed with it: its own skill (fully unlocked, ${gate.talentPoints} points) with one stat's Booster IV and III, its own skill with a parent's skill and a Booster IV, or a parent's skill with a Booster IV and III. A parent's skill comes from a recipe parent named as a species and found in this gate's pool. The booster is HP, Attack, Wisdom or Agility.`
    : talentLine(gate);
  return `${level} ${size} ${talents} Stats are the species cap multiplied by that stat's growth-table step at this level, then divided by the last step of the same table.`;
}

function poolLine(gate: Gate, pool: number, metal: boolean): string {
  if (gate.openRoster) {
    const metalNote = metal
      ? " The band's Metal Slime is included, and syntheses that start from it are included."
      : " The band's Metal Slime is left out, and so are syntheses that need it.";
    return `The search uses ${pool} monsters. Every monster is unlocked for this class.${metalNote} A monster with no innate skill is left out.`;
  }
  const steps = stepLimit(gate);
  const reach = steps === 2 ? "in one or two steps" : `in at most ${steps} steps`;
  const metalNote = metal
    ? " The band's Metal Slime is included, and syntheses that start from it are included."
    : "";
  const ladder = gate.arena || gate.story
    ? "The first gate stops at two steps, and each gate after that allows two more."
    : "The first teleportal stops at two steps, and each teleportal after that allows two more.";
  return `The search uses ${pool} monsters: ones you can scout in the areas below, and ones you can synthesize ${reach} from those scouts.${metalNote} ${ladder} A zone boss is not a scout. A four-parent result is left out. A recipe that needs a plus total is left out. Wild metal slimes stay out of the catch list.`;
}

function ringLine(gate: Gate, metal: boolean): string {
  if (gate.order === 1) {
    return "The band that metallicises monsters turns on when Soleil Sands is reported finished, if that downloadable content is installed. This tournament is before that report.";
  }
  const choice = metal
    ? "These teams include that band's Metal Slime, and later syntheses can use that Metal Slime."
    : "These teams leave that band out. Including it adds a Metal Slime, and later syntheses can use that Metal Slime.";
  return `Soleil Sands has been reported finished, so the band that metallicises monsters is available if that downloadable content is installed. ${choice}`;
}

function wildLine(gate: Gate): string {
  if (gate.arena) {
    return `The highest monster in this class, leaving out the unused fourth slot, is level ${gate.wildLevel}.`;
  }
  const groups = new Map<string, string[]>();
  for (const spot of gate.wildSpots) {
    const areas = groups.get(spot.monster) ?? [];
    areas.push(spot.area);
    groups.set(spot.monster, areas);
  }
  const parts = [...groups.entries()].map(
    ([monster, areas]) => `a level ${gate.wildLevel} ${monster} in ${placeList(areas)}`,
  );
  const listed = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
  const event = gate.story ? "battle" : "tournament";
  return `The highest ordinary wild monster in the areas open before this ${event} is ${listed}. Large monsters in those areas are left out of that count.`;
}

function MetalToggle({ value, onChange }: { value: boolean; onChange: (next: boolean) => void }) {
  return (
    <div role="group" aria-label="Metal Slime" className="inline-flex max-w-full flex-wrap rounded-md border-2 border-chrome p-0.5">
      {(
        [
          [false, "No Metal Slime"],
          [true, "Metal Slime"],
        ] as const
      ).map(([mode, label]) => {
        const on = value === mode;
        return (
          <button
            key={label}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(mode)}
            className={cn(
              "min-h-11 rounded px-3 font-display text-sm font-extrabold",
              on ? "bg-chrome text-gold" : "text-chrome",
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

function rosterGroups(ids: string[]): { rank: Rank; monsters: Monster[] }[] {
  const buckets = new Map<Rank, Monster[]>();
  for (const id of ids) {
    const row = monster(id);
    const list = buckets.get(row.rank) ?? [];
    list.push(row);
    buckets.set(row.rank, list);
  }
  return RANK_ORDER.filter((rank) => buckets.has(rank)).map((rank) => ({
    rank,
    monsters: (buckets.get(rank) ?? []).sort((a, b) => a.name.localeCompare(b.name)),
  }));
}

/** A team row in public/gates/*.json: members carry only id, size and talents; the rest comes from the roster. */
type FullTeam = { clear: number; perMatch?: number[]; members: { id: string; size: "S" | "L"; talents?: string[] }[] };

function expandTeams(rows: FullTeam[]): GateTeam[] {
  return rows.flatMap((row) => {
    try {
      const members = row.members.map((m) => {
        const info = monster(m.id);
        return { ...m, name: info.name, family: info.family, rank: info.rank };
      });
      return [{ score: row.clear, wins: row.clear, clear: row.clear, perMatch: row.perMatch, members }];
    } catch {
      return [];
    }
  });
}

function Member({ member }: { member: GateMember }) {
  return (
    <Link
      to="/monster"
      search={{ monster: member.id }}
      className="flex min-h-11 items-center gap-2 rounded-lg border-2 border-gold/40 bg-chrome/10 px-2 py-1 text-chrome hover:border-gold"
    >
      <MonsterSprite id={member.id} family={member.family} size={40} alt="" />
      <span className="min-w-0">
        <span className="block font-display text-sm font-extrabold leading-tight"><MonsterName id={member.id} name={member.name} /></span>
        <span className="block text-xs leading-tight">
          {`${member.rank} rank${member.size === "L" ? " · large, two slots" : ""}`}
        </span>
        {member.talents ? <span className="block text-xs leading-tight">{member.talents.join(" · ")}</span> : null}
      </span>
    </Link>
  );
}

function GatePage() {
  const gate = Route.useLoaderData();
  const [metalFor, setMetalFor] = useState<string | null>(null);
  const includeMetal = metalFor === gate.id;
  const metalReady = gate.order > 1 && gate.metalTeams != null && gate.metalPool != null;
  const showMetal = metalReady && includeMetal;
  const topTeams: GateTeam[] = showMetal ? (gate.metalTeams ?? []) : gate.teams;
  const pool = showMetal ? (gate.metalPool ?? gate.pool) : gate.pool;
  const roster = gateRoster(gate.id);
  const rosterIds = showMetal ? (roster?.metalMonsters ?? []) : (roster?.monsters ?? []);
  const setMetal = (next: boolean) => setMetalFor(next ? gate.id : null);
  // Every team that beats this gate lives in public/gates/<id>[-metal].json; the ten in Gate.json show until it loads.
  const listKey = `${gate.id}:${showMetal ? "metal" : "plain"}`;
  const [full, setFull] = useState<{ list: string; teams: GateTeam[] } | null>(null);
  useEffect(() => {
    let live = true;
    fetch(publicAsset(`gates/${gate.id}${showMetal ? "-metal" : ""}.json`))
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { teams: FullTeam[] } | null) => {
        if (live && data) setFull({ list: listKey, teams: expandTeams(data.teams) });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [gate.id, showMetal, listKey]);
  const teams: GateTeam[] = full?.list === listKey ? full.teams : topTeams;
  // Monster filter and page length: kept per gate and list, so they reset when either changes.
  const [filter, setFilter] = useState<{ list: string; id: string } | null>(null);
  const filterId = filter?.list === listKey ? filter.id : "";
  const [more, setMore] = useState<{ key: string; count: number } | null>(null);
  const viewKey = `${listKey}:${filterId}`;
  const limit = more?.key === viewKey ? more.count : 10;
  const teamMonsters = [...new Map(teams.flatMap((team) => team.members).map((member) => [member.id, member.name])).entries()].sort((a, b) =>
    a[1].localeCompare(b[1]),
  );
  const ranked = teams.map((team, index) => ({ team, place: index + 1 }));
  const matching = filterId ? ranked.filter(({ team }) => team.members.some((member) => member.id === filterId)) : ranked;
  const shown = matching.slice(0, limit);
  const beating = teams.filter((team) => (team.clear ?? team.wins) >= 0.5).length;
  return (
    <div className="flex min-h-screen flex-col bg-chrome text-ink">
      <header className="chrome-bar flex min-h-14 flex-wrap items-center gap-3 px-3 py-2">
        <Link to="/" className="shrink-0 hover:brightness-110" aria-label="Synthline home">
          <SynthlineWordmark className="h-7" />
        </Link>
        <Link to="/gates" className="font-display text-sm font-extrabold text-gold hover:underline">
          All gates
        </Link>
        <Link to="/campaign" className="font-display text-sm font-extrabold text-gold hover:underline">
          Campaign path
        </Link>
      </header>
      <main className="stage-field min-h-0 flex-1 overflow-auto px-4 py-4">
        <div className="mx-auto flex max-w-3xl flex-col gap-3">
          <section className="rounded-2xl border-2 border-gold/40 bg-parchment-deep/40 p-4 text-sm leading-relaxed text-chrome">
            <p className="font-display text-xs font-extrabold tracking-widest text-chrome/70">
              {gate.arena
                ? (gate.kicker ?? `Category ${gate.category}`)
                : gate.story
                  ? (gate.kicker ?? "Story battle")
                  : `Zone ${gate.zone} · teleportal ${gate.portal} · Category ${gate.category}`}
            </p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-chrome">{gate.title}</h1>
            {metalReady ? (
              <div className="mt-3">
                <MetalToggle value={includeMetal} onChange={setMetal} />
              </div>
            ) : null}
            <p className="mt-2">{gate.requirement}</p>
            <p className="mt-2">{gate.arena || gate.story ? gate.opens : `It opens ${gate.opens}.`}</p>
            <p className="mt-2">{wildLine(gate)}</p>
            <p className="mt-2">{levelLine(gate, showMetal)}</p>
            <p className="mt-2">{poolLine(gate, pool, showMetal)}</p>
            <p className="mt-2">{ringLine(gate, showMetal)}</p>
            <p className="mt-2">{gate.areas.join(" · ")}</p>
          </section>

          <section className="flex flex-col gap-3">
            <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-extrabold text-gold">
                {teams.some((team) => team.clear != null) ? `Example teams that beat it (${beating})` : "Ten teams"}
              </h2>
              {metalReady ? <MetalToggle value={includeMetal} onChange={setMetal} /> : null}
            </div>
            {teamMonsters.length > 0 ? (
              <label className="flex min-h-11 flex-wrap items-center gap-2 text-sm text-chrome">
                <span className="font-display font-extrabold">Monster</span>
                <select
                  value={filterId}
                  onChange={(event) => setFilter(event.target.value ? { list: listKey, id: event.target.value } : null)}
                  className="min-h-11 max-w-full rounded-lg border-2 border-gold bg-chrome px-2 py-1 font-display text-sm font-bold text-gold"
                >
                  <option value="">Any monster</option>
                  {teamMonsters.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
                <span className="text-xs">
                  {filterId ? `${matching.length} of ${teams.length} teams have it.` : `${teams.length} teams.`}
                </span>
              </label>
            ) : null}
            {teams.some((team) => team.clear != null) ? (
              <p className="text-sm leading-relaxed text-chrome">
                {`These are not all the teams that can win, only examples the simulator's search found; many other teams can beat this ${gate.story ? "fight" : "gate"} too. Each team fought this gate's own ${gate.story ? "forms" : "matches"} in the battle simulator, at full health every time, with the opponents' real move tables. The rate is the chance to win them all. ${gate.simBoosters ? `Members are level ${(showMetal ? gate.simMetalLevel : undefined) ?? gate.simLevel ?? gate.playerLevel} with the three talents listed, small or large, and no accessory.` : `Members are level ${gate.playerLevel} with their own talent only (${gate.talentPoints} points), no other talents and no accessory.`}`}
              </p>
            ) : null}
            <p className="text-sm leading-relaxed text-chrome">
              {"For one team that carries you from the fourth teleportal to Category S, see the "}
              <Link to="/campaign" className="font-bold underline hover:text-gold">
                campaign path
              </Link>
              .
            </p>
            {teams.length === 0 ? (
              <p className="rounded-2xl border-2 border-gold/40 bg-parchment-deep/40 p-4 text-sm text-chrome">
                The team list for this gate is not in yet.
              </p>
            ) : (
              shown.map(({ team, place: index1 }) => (
                <article key={`${index1}-${team.members.map((member) => member.id).join("-")}`} className="rounded-2xl border-2 border-gold/40 bg-parchment-deep/40 p-4">
                  <h3 className="font-display text-lg font-extrabold text-chrome">
                    {team.clear != null
                      ? `${index1}. Clears ${Math.round(team.clear * 100)}% of the time`
                      : `${index1}. Wins ${Math.round(team.wins * 100)}% of the searched team fights`}
                  </h3>
                  {team.perMatch ? (
                    <p className="mt-1 text-sm text-chrome">
                      {team.perMatch
                        .map((rate, i) => `${gate.story ? "Form" : "Match"} ${i + 1}: ${Math.round(rate * 100)}%`)
                        .join(" · ")}
                    </p>
                  ) : null}
                  <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                    {team.members.map((member, memberIndex) => (
                      <li key={`${memberIndex}-${member.id}`}>
                        <Member member={member} />
                      </li>
                    ))}
                  </ul>
                </article>
              ))
            )}
            {matching.length > shown.length ? (
              <button
                type="button"
                onClick={() => setMore({ key: viewKey, count: limit + 20 })}
                className="min-h-11 self-start rounded-lg border-2 border-gold bg-chrome px-3 py-1 font-display text-sm font-bold text-gold hover:bg-gold/10"
              >
                {`Show ${Math.min(20, matching.length - shown.length)} more (${matching.length - shown.length} left)`}
              </button>
            ) : null}
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="font-display text-xl font-extrabold text-gold">
              {gate.arena ? `Category ${gate.category} matches` : gate.story ? "The battle" : `Category ${gate.category} matches`}
            </h2>
            <p className="text-sm leading-relaxed text-chrome">
              {gate.arena
                ? "These are the three teams in the tournament. The numbers are the stats stored for that match. The unused fourth slot is left out."
                : gate.story
                  ? "These are the two forms in this battle. The numbers are the stats stored for each form."
                  : "These are the three teams in the tournament. The numbers are the stats stored for that match."}
            </p>
            {gate.matches.map((match) => (
              <article key={match.match} className="rounded-2xl border-2 border-gold/40 bg-parchment-deep/40 p-4 text-sm text-chrome">
                <h3 className="font-display text-lg font-extrabold">
                  {gate.arena ? `Match ${match.match}` : gate.story ? `Form ${match.match}` : `Match ${match.match}`}
                </h3>
                <ul className="mt-2 flex flex-col gap-2">
                  {match.monsters.map((monster, monsterIndex) => (
                    <li key={`${match.match}-${monsterIndex}-${monster.id ?? monster.name}`} className="leading-relaxed">
                      {monster.id ? (
                        <Link to="/monster" search={{ monster: monster.id }} className="font-display font-extrabold hover:underline">
                          <MonsterName id={monster.id} name={monster.name} />
                        </Link>
                      ) : (
                        <span className="font-display font-extrabold">{monster.name}</span>
                      )}
                      {` · level ${monster.level} · HP ${monster.hp} · MP ${monster.mp} · Attack ${monster.attack} · Defence ${monster.defence} · Agility ${monster.agility} · Wisdom ${monster.wisdom}`}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </section>

          <section className="flex flex-col gap-3" aria-labelledby="usable-monsters">
            <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
              <h2 id="usable-monsters" className="font-display text-xl font-extrabold text-gold">
                Usable monsters
              </h2>
              {metalReady ? <MetalToggle value={includeMetal} onChange={setMetal} /> : null}
            </div>
            <p className="text-sm leading-relaxed text-chrome">
              {rosterIds.length > 0
                ? `These ${rosterIds.length} monsters were in the search.`
                : "The monster list for this gate is not in yet."}
            </p>
            {rosterGroups(rosterIds).map((group) => (
              <div key={group.rank} className="flex flex-col gap-2">
                <h3 className="font-display text-lg font-extrabold text-chrome">{`${group.rank} rank`}</h3>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {group.monsters.map((row) => (
                    <li key={row.id}>
                      <Member
                        member={{
                          id: row.id,
                          name: row.name,
                          family: row.family,
                          rank: row.rank,
                          size: row.large ? "L" : "S",
                        }}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
