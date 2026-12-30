import { createFileRoute } from "@tanstack/react-router";
import { HubPage } from "@/components/hub-page";

export const Route = createFileRoute("/monster-data")({
  head: () => ({ meta: [{ title: "Monster data · Synthline" }] }),
  component: MonsterData,
});

const LINKS = [
  {
    to: "/skills",
    search: { skill: "" },
    kicker: "Talents",
    title: "Skills",
    body: "Every skill, the talent points it costs, and the traits and abilities it teaches.",
  },
  {
    to: "/personalities",
    search: { personality: "" },
    kicker: "Growth",
    title: "Personalities",
    body: "Every personality, and how it raises or lowers growth in HP, MP, attack, defence, agility, and wisdom.",
  },
  {
    to: "/accessories",
    search: { item: "" },
    kicker: "Gear",
    title: "Accessories",
    body: "Every accessory, the bonus at each upgrade, the chests and shop list, and the traits you can add at the Accessory Workshop.",
  },
] as const;

function MonsterData() {
  return <HubPage kicker="Reference" title="Monster data" intro="Reference tables for building monsters: skills, personalities, and accessories." links={LINKS} />;
}
