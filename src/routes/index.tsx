import { ChartColumn } from "lucide-react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteFooter } from "@/components/site-footer";
import { SynthlineWordmark } from "@/components/synthline-wordmark";

export const Route = createFileRoute("/")({ component: Landing });

const GUIDES = [
  {
    to: "/get",
    search: {},
    kicker: "Pedigree",
    title: "How do I get this monster",
    body: "Pick the monster you want. Walk back through its parents, and stop when you reach one you can scout.",
    icon: false,
  },
  {
    to: "/build",
    search: {},
    kicker: "Climb",
    title: "What can I build from this monster",
    body: "Lock a monster you already have. Each step shows the syntheses it can lead to — you choose which one to climb.",
    icon: false,
  },
  {
    to: "/four-way",
    search: {},
    kicker: "Grandparents",
    title: "Four-way synthesis",
    body: "Every monster that needs four named grandparents, easiest first. Tick off the ones you have made.",
    icon: false,
  },
  {
    to: "/monsters",
    search: {},
    kicker: "Index",
    title: "Monster list",
    body: "Browse every monster and narrow the list by rank and family.",
    icon: false,
  },
  {
    to: "/monster",
    search: { monster: "slime" },
    kicker: "Details",
    title: "Monster details",
    body: "Caps, traits, skill, and drops for one monster, then open How to get.",
    icon: true,
  },
  {
    to: "/skills",
    search: { skill: "" },
    kicker: "Talents",
    title: "Skills",
    body: "Every skill, the talent points it costs, and the traits and abilities it teaches.",
    icon: false,
  },
  {
    to: "/personalities",
    search: { personality: "" },
    kicker: "Growth",
    title: "Personalities",
    body: "Every personality, and how it raises or lowers growth in HP, MP, attack, defence, agility, and wisdom.",
    icon: false,
  },
  {
    to: "/accessories",
    search: { item: "" },
    kicker: "Gear",
    title: "Accessories",
    body: "Every accessory, the bonus at each upgrade, the chests and shop list, and the traits you can add at the Accessory Workshop.",
    icon: false,
  },
  {
    to: "/team",
    search: {},
    kicker: "Party",
    title: "Team planner",
    body: "Fill four main slots and four reserve slots. Large monsters take two. Your lineup stays on this device, and the link shares only the party.",
    icon: false,
  },
  {
    to: "/joint",
    search: { family: "unknown" },
    kicker: "Online",
    title: "Joint battle duo",
    body: "Online joint battle teams. Challenge Battles: a large Attacker matched to the boss's family, with its supports. Farming Battles: three supports and one Magic Burst on the first round.",
    icon: false,
  },
  {
    to: "/maps",
    search: { map: "", area: "", monsters: "" },
    kicker: "Places",
    title: "Maps",
    body: "Every field, dungeon, and town map. Open one to see where each monster stands.",
    icon: false,
  },
  {
    to: "/gates",
    search: {},
    kicker: "Campaign",
    title: "Campaign gates",
    body: "The four teleportals, then the battles with Thespidor and Lucifus, then Category B, Category A, and Category S. Each gate has its own page, with teams you can reach before that fight.",
    icon: false,
  },
  {
    to: "/campaign",
    search: {},
    kicker: "Campaign",
    title: "Campaign path",
    body: "One core team, Gracos and Crystal Harmonyx with a healer, from the fourth teleportal to Category S, and early teams that feed into it.",
    icon: false,
  },
] as const;

function Landing() {
  return (
    <div className="flex min-h-screen flex-col bg-chrome text-ink">
      <header className="chrome-bar px-4 py-6 text-center">
        <p className="font-display text-sm font-extrabold tracking-[0.2em] text-gold/80">
          Scout. Synth. Repeat.
        </p>
        <h1 className="mt-3 flex justify-center">
          <SynthlineWordmark className="h-14 md:h-16" />
        </h1>
      </header>
      <main className="stage-field flex flex-1 items-center px-4 py-8">
        <ul className="mx-auto grid w-full max-w-5xl gap-4 sm:grid-cols-2">
          {GUIDES.map((guide) => (
            <li key={guide.to}>
              <Link
                to={guide.to}
                search={guide.search}
                className="flex h-full flex-col rounded-2xl border-2 border-gold bg-chrome px-5 py-5 text-left shadow-[0_6px_0_rgb(0_0_0_/0.25)] transition hover:-translate-y-0.5 hover:bg-chrome-hi"
              >
                <span className="flex items-center gap-2 font-display text-xs font-extrabold tracking-widest text-gold/70">
                  {guide.icon ? (
                    <ChartColumn className="size-4 text-gold" strokeWidth={2.6} aria-hidden />
                  ) : null}
                  {guide.kicker}
                </span>
                <h2 className="mt-2 font-display text-2xl font-extrabold leading-tight text-gold">
                  {guide.title}
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-parchment">{guide.body}</p>
              </Link>
            </li>
          ))}
        </ul>
      </main>
      <SiteFooter />
    </div>
  );
}
