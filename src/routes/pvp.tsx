import { createFileRoute } from "@tanstack/react-router";
import { HubPage } from "@/components/hub-page";

/** PvP landing: the only PvP link on the home page. */
export const Route = createFileRoute("/pvp")({ component: PvpLanding });

const LINKS = [
  {
    to: "/pvp-sim",
    kicker: "Simulator",
    title: "Top PvP teams",
    body: "Every team seen in live ranked matches, played against every other team in the battle simulator and ranked by win rate.",
  },
  {
    to: "/pvp-seen",
    kicker: "Observed",
    title: "PvP teams seen",
    body: "Every opposing team from the observed ranked battles, most seen first, with each monster's skill sets and how often each was used.",
  },
  {
    to: "/pvp-rank",
    kicker: "Leaderboard",
    title: "PvP teams by rank",
    body: "The teams seen at each leaderboard position, from #1 down.",
  },
] as const;

function PvpLanding() {
  return <HubPage kicker="Online" title="PvP" intro="Ranked PvP teams: what people run, where they sit on the leaderboard, and how they fare in the battle simulator." links={LINKS} />;
}
