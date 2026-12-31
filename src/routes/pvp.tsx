import { createFileRoute } from "@tanstack/react-router";
import { HubPage } from "@/components/hub-page";

/** PvP landing: the only PvP link on the home page. */
export const Route = createFileRoute("/pvp")({
  head: () => ({ meta: [{ title: "PvP · Synthline" }] }),
  component: PvpLanding,
});

const LINKS = [
  {
    to: "/pvp-sim",
    kicker: "Simulator",
    title: "Top PvP teams",
    body: "Every team seen in live ranked matches, played against every other team in the battle simulator with the skills, crowns and workshop traits it was seen with, then ranked by win rate: against every team equally, or weighted by how often each opponent turns up. Open a team for each monster's build.",
  },
  {
    to: "/pvp-seen",
    kicker: "Observed",
    title: "PvP teams seen",
    body: "Every opposing team from our ranked battles, most seen first, with each monster's skill sets and how often each was used. Sort by how often a team beats us, pick one of our teams to see its record against each opponent, and jump to every battle against a team.",
  },
  {
    to: "/pvp-rank",
    kicker: "Leaderboard",
    title: "PvP teams by rank",
    body: "The teams seen at each leaderboard position, from #1 down, so you can see what the top of the ladder actually runs. Our own team is marked at the position it holds.",
  },
  {
    to: "/pvp-data",
    kicker: "Battle data",
    title: "PvP battle data",
    body: "Every ranked battle we've recorded, newest first: both teams, who won, the opponent's rank and points, and the moves and traits seen in the order they happened. Filter by opponent rank, result, our team or theirs, and download the whole set as JSON.",
  },
  {
    to: "/pvp-test",
    kicker: "Your team",
    title: "Test a PvP team",
    body: "Build your own ranked team, with each monster's size, talents, personality, plus, accessory, workshop traits, strategy and a family tree for its lineage, or start from any team seen. Then play it against every team seen in ranked matches, a few times each, right in your browser: see its win rate, where it would place among the top teams, and the matchups that beat it. The team lives in the link, so you can share it.",
  },
] as const;

function PvpLanding() {
  return (
    <HubPage
      kicker="Online"
      title="PvP"
      intro={
        <>
          Ranked PvP for Dragon Quest Monsters: The Withered World, built from thousands of our own ranked battles. See what people
          actually run and where they sit on the leaderboard, how each team holds up when every team plays every other in the
          battle simulator, and the battles themselves, move by move. Every page links to the others, so you can go from a team
          at the top of the ladder to its skill sets, its record against us, and each battle we played against it.
        </>
      }
      links={LINKS}
    />
  );
}
