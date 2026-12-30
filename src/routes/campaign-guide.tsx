import { createFileRoute } from "@tanstack/react-router";
import { HubPage } from "@/components/hub-page";

export const Route = createFileRoute("/campaign-guide")({
  head: () => ({ meta: [{ title: "Campaign guide · Synthline" }] }),
  component: CampaignGuide,
});

const LINKS = [
  {
    to: "/campaign",
    kicker: "Whole campaign",
    title: "Campaign path",
    body: "One core team, Gracos and Crystal Harmonyx with a healer, from the fourth teleportal to Category S, and early teams that feed into it.",
  },
  {
    to: "/gates",
    kicker: "Gates",
    title: "Campaign gates",
    body: "The four teleportals, then the battles with Thespidor and Lucifus, then Category B, Category A, and Category S. Each gate has its own page, with teams you can reach before that fight.",
  },
  {
    to: "/four-way",
    kicker: "Grandparents",
    title: "Four-way synthesis",
    body: "Every monster that needs four named grandparents, easiest first. Tick off the ones you have made.",
  },
  {
    to: "/team",
    kicker: "Party",
    title: "Team planner",
    body: "Fill four main slots and four reserve slots. Large monsters take two. Your lineup stays on this device, and the link shares only the party.",
  },
] as const;

function CampaignGuide() {
  return <HubPage kicker="Campaign" title="Campaign guide" intro="Plan your way through the story: the gates, a team that carries the whole campaign, four-way syntheses, and a party planner." links={LINKS} />;
}
