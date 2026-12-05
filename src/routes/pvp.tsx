import { createFileRoute, Link } from "@tanstack/react-router";
import pvpData from "@/data/dqm4/PvpTeams.json";
import { MonsterName } from "@/components/monster-name";
import { MonsterSprite } from "@/components/monster-sprite";
import { SiteFooter } from "@/components/site-footer";
import { SynthlineWordmark } from "@/components/synthline-wordmark";
import { ACCESSORIES } from "@/lib/accessories";
import { monster, SKILLS } from "@/lib/monsters";

type PvpMember = {
  id: string;
  size: string;
  variant: string | null;
  boosters: string[];
  accessory: string | null;
  stats: { hp: number; mp: number; attack: number; defence: number; agility: number; wisdom: number };
  actionsPerTurn: { min: number; max: number };
  topActions: { name: string; share: number }[];
};
type PvpTeam = {
  rank: number;
  score: number;
  robin: { rate: number; games: number; rounds: number };
  field: { rate: number; games: number } | null;
  members: PvpMember[];
};
const PVP = pvpData as { generated: string | null; eligible: number | null; seeds: number | null; teams: PvpTeam[] };

/** Not linked from the home page: the simulator's PvP ranking is still experimental. */
export const Route = createFileRoute("/pvp")({
  component: PvpGuide,
});

const percent = (value: number) => `${(value * 100).toFixed(1)}%`;

function MemberLine({ member }: { member: PvpMember }) {
  const m = monster(member.id);
  const accessory = member.accessory ? ACCESSORIES.find((a) => a.id === member.accessory)?.name : null;
  return (
    <li className="flex items-start gap-2">
      <MonsterSprite id={m.id} family={m.family} size={40} alt="" />
      <div className="min-w-0">
        <Link to="/monster" search={{ monster: m.id }} className="font-display font-extrabold hover:underline">
          <MonsterName id={m.id} />
        </Link>
        <span className="ml-1 text-xs font-bold text-chrome/70">
          {member.size === "L" ? "Large" : "Small"}
          {member.actionsPerTurn.max > 1
            ? ` · ${member.actionsPerTurn.min === member.actionsPerTurn.max ? member.actionsPerTurn.max : `${member.actionsPerTurn.min}–${member.actionsPerTurn.max}`} actions`
            : ""}
          {member.variant === "selfless" ? " · Selfless only" : member.variant ? ` · ${member.variant}` : ""}
        </span>
        <p className="text-xs">
          {member.boosters.length ? member.boosters.map((b) => SKILLS[b]?.name ?? b).join(", ") : "Own skill only"}
          {accessory ? ` · ${accessory}` : ""}
        </p>
        {member.topActions.length ? (
          <p className="text-xs text-chrome/70">
            Uses most: {member.topActions.map((a) => `${a.name} ${Math.round(a.share * 100)}%`).join(", ")}
          </p>
        ) : null}
      </div>
    </li>
  );
}

function PvpGuide() {
  return (
    <div className="flex min-h-screen flex-col bg-chrome text-ink">
      <header className="chrome-bar flex min-h-14 flex-wrap items-center gap-2 px-3 py-2">
        <Link to="/" className="shrink-0 hover:brightness-110" aria-label="Synthline home">
          <SynthlineWordmark className="h-7" />
        </Link>
      </header>
      <main className="stage-field min-h-0 flex-1 overflow-auto px-4 py-4">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 text-chrome">
          <section className="rounded-2xl border-2 border-gold/40 bg-parchment-deep/40 p-4 text-sm leading-relaxed">
            <p className="font-display text-xs font-extrabold tracking-widest text-chrome/70">Experimental</p>
            <h1 className="mt-1 font-display text-2xl font-extrabold md:text-3xl">PvP teams from the battle simulator</h1>
            <p className="mt-2">
              Every team here came out of the battle simulator, not from real matches, so treat it as a starting point.
              {` Every monster was eligible${PVP.eligible ? ` (${PVP.eligible} species)` : ""}. `}
              Teams are ranked by a score: 70% their win rate in a round robin against the other finalists
              {PVP.seeds ? ` (${PVP.seeds} games a pairing)` : ""} and 30% their win rate against a wider field.
              {PVP.teams.some((t) => t.members.some((m) => m.accessory))
                ? " Accessories count as fully upgraded."
                : " Each monster plays its own skill at level 100, with no extra skills or accessory."}
            </p>
            <p className="mt-2">
              Chiron is likely overrated. The simulator rolls Weedy Touch (steal a stat stage) on every hit of every
              target, and Chiron hits every enemy up to six times, two or three times a turn. If the game rolls it once
              an action, the teams with Chiron drop.
            </p>
          </section>
          <ol className="flex flex-col gap-3">
            {PVP.teams.map((team) => (
              <li key={team.rank} className="rounded-2xl border-2 border-gold/50 bg-parchment-deep/30 p-3 sm:p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-display text-lg font-extrabold">
                    #{team.rank}{" "}
                    {team.members.map((m, index) => (
                      <span key={`${m.id}-${index}`}>
                        {index > 0 ? " + " : null}
                        <MonsterName id={m.id} />
                      </span>
                    ))}
                  </h2>
                  <p className="font-display text-sm font-extrabold">
                    Score {percent(team.score)} · round robin {percent(team.robin.rate)}
                    {team.field ? ` · field ${percent(team.field.rate)}` : ""}
                    {` · ${team.robin.rounds} rounds a game`}
                  </p>
                </div>
                <ul className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {team.members.map((m, index) => (
                    <MemberLine key={`${m.id}-${index}`} member={m} />
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
