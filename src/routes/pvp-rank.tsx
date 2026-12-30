import { createFileRoute, Link } from "@tanstack/react-router";
import rankData from "@/data/dqm4/PvpRank.json";
import { MonsterSprite } from "@/components/monster-sprite";
import { PvpNav } from "@/components/pvp-nav";
import { SiteFooter } from "@/components/site-footer";
import { SynthlineWordmark } from "@/components/synthline-wordmark";
import { monster } from "@/lib/monsters";

/**
 * teams: each team seen at that leaderboard position, as its species ids (sorted, joined by ","), most seen first.
 * ours: our own current team, at the position we hold.
 */
type Rank = { matches: number; ranks: { position: number; teams: string[]; ours?: string }[] };

const RANK = rankData as Rank;

/** Not linked from the home page, like the other PvP pages. */
export const Route = createFileRoute("/pvp-rank")({
  head: () => ({ meta: [{ title: "PvP teams by rank · Synthline" }] }),
  component: PvpRank,
});

const num = (value: number) => value.toLocaleString("en-US");

/** A team's monster icons, linking to that team on the PvP seen page. */
function TeamLink({ teamKey, ours }: { teamKey: string; ours?: boolean }) {
  const ids = teamKey.split(",");
  const name = `${ours ? "Our team: " : ""}${ids.map((id) => monster(id).name).join(" + ")}`;
  return (
    <Link
      to="/pvp-seen"
      search={ours ? {} : { team: teamKey }}
      title={name}
      aria-label={name}
      className={
        ours
          ? "flex items-center gap-0.5 rounded-lg border-2 border-emerald-600 bg-parchment px-1.5 py-1 hover:border-chrome hover:bg-parchment-deep"
          : "flex items-center gap-0.5 rounded-lg border-2 border-gold/60 bg-parchment px-1.5 py-1 hover:border-chrome hover:bg-parchment-deep"
      }
    >
      {ours ? <span className="mr-1 font-display text-[11px] font-extrabold text-emerald-700">Us</span> : null}
      {ids.map((id, i) => (
        <MonsterSprite key={`${id}-${i}`} id={id} family={monster(id).family} size={36} alt="" />
      ))}
    </Link>
  );
}

function PvpRank() {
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
          <h1 className="mt-1 font-display text-3xl font-extrabold leading-tight text-gold md:text-5xl">PvP teams by rank</h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed md:text-base">
            {`The teams seen at each leaderboard position, from #1 down, in ${num(RANK.matches)} observed ranked battles. Open a team for its skill sets on the `}
            <Link to="/pvp-seen" className="underline decoration-gold decoration-2 underline-offset-2 hover:text-gold">
              PvP teams seen
            </Link>
            {" page."}
          </p>
        </div>
      </section>
      <main className="stage-field flex-1 px-3 py-5">
        <ol className="mx-auto grid max-w-6xl gap-1.5">
          {RANK.ranks.map((r) => (
            <li
              key={r.position}
              className="grid grid-cols-[4rem_1fr] items-center gap-2 rounded-2xl border-2 border-gold/40 bg-parchment-deep/30 p-2"
            >
              <span className="text-center font-display text-xl font-extrabold text-rank">#{num(r.position)}</span>
              <span className="flex flex-wrap gap-1.5">
                {r.ours ? <TeamLink teamKey={r.ours} ours /> : null}
                {r.teams.map((key) => (
                  <TeamLink key={key} teamKey={key} />
                ))}
              </span>
            </li>
          ))}
        </ol>
      </main>
      <SiteFooter />
    </div>
  );
}
