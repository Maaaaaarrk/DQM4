import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { MonsterName } from "@/components/monster-name";
import { MonsterSprite } from "@/components/monster-sprite";
import { SiteFooter } from "@/components/site-footer";
import { SynthlineWordmark } from "@/components/synthline-wordmark";
import pathData from "@/data/dqm4/CampaignPath.json";
import { gateById, type Gate } from "@/lib/gates";
import { monster } from "@/lib/monsters";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/campaign")({
  head: () => ({ meta: [{ title: "Campaign path · Synthline" }] }),
  component: CampaignPage,
});

type PathMember = { id: string; size: string; talents?: string[]; skillFrom?: string | null; route?: string[]; role?: string };
type Step = {
  gate: string;
  clear: number;
  perMatch: number[];
  members: PathMember[];
  swap?: { clear: number; perMatch: number[]; members: PathMember[] } | null;
};
type Variant = { healers: string[]; early: Step[]; later: Step[]; all: number };
type PathData = {
  plain: Variant;
  metal: Variant;
  alternates: { members: PathMember[]; gates: { gate: string; clear: number }[]; all: number }[];
  trees: { id: string; recipes: string[][] }[];
};
const DATA = pathData as PathData;

const pct = (x: number) => `${Math.round(x * 100)}%`;
const nameOf = (id: string) => monster(id).name;

function gateLabel(gate: Gate): string {
  if (gate.arena) return gate.kicker ?? `Category ${gate.category}`;
  if (gate.story) return gate.kicker ?? "Story battle";
  return `Teleportal ${gate.portal} · Category ${gate.category}`;
}

function gateName(gate: Gate): string {
  return gate.arena || gate.story ? gate.title : gate.destination;
}

function matchLine(gate: Gate, perMatch: number[]): string {
  return perMatch.map((rate, i) => `${gate.story ? "Form" : "Match"} ${i + 1}: ${pct(rate)}`).join(" · ");
}

function MonsterLink({ id }: { id: string }) {
  return (
    <Link to="/monster" search={{ monster: id }} className="font-bold hover:underline">
      <MonsterName id={id} name={nameOf(id)} />
    </Link>
  );
}

function MemberCard({ member, note }: { member: PathMember; note?: string }) {
  const info = monster(member.id);
  return (
    <Link
      to="/monster"
      search={{ monster: member.id }}
      className="flex min-h-11 items-center gap-2 rounded-lg border-2 border-gold/40 bg-chrome/10 px-2 py-1 text-chrome hover:border-gold"
    >
      <MonsterSprite id={member.id} family={info.family} size={40} alt="" />
      <span className="min-w-0">
        <span className="block font-display text-sm font-extrabold leading-tight">
          <MonsterName id={member.id} name={info.name} />
        </span>
        <span className="block text-xs leading-tight">{`${info.rank} rank${member.size === "L" ? " · large, two slots" : ""}`}</span>
        {member.talents ? <span className="block text-xs leading-tight">{member.talents.join(" · ")}</span> : null}
        {note ? <span className="block text-xs leading-tight">{note}</span> : null}
      </span>
    </Link>
  );
}

function memberNote(member: PathMember): string | undefined {
  const notes: string[] = [];
  if (member.role === "healer") notes.push("Healer");
  if (member.skillFrom) notes.push(`Parent skill from a ${nameOf(member.skillFrom)} parent`);
  if (member.route && member.route.length > 0) notes.push(`Feeds ${member.route.map(nameOf).join(" → ")}`);
  return notes.length ? notes.join(" · ") : undefined;
}

function GateCard({ id, children }: { id: string; children: React.ReactNode }) {
  const gate = gateById(id);
  if (!gate) return null;
  return (
    <article className="rounded-2xl border-2 border-gold/40 bg-parchment-deep/40 p-4 text-sm text-chrome">
      <p className="font-display text-xs font-extrabold tracking-widest text-chrome/70">{gateLabel(gate)}</p>
      <h3 className="mt-1 font-display text-lg font-extrabold">
        <Link to="/gates/$gate" params={{ gate: id }} className="hover:underline">
          {gateName(gate)}
        </Link>
      </h3>
      {children}
    </article>
  );
}

function StepCard({ step, kind }: { step: Step; kind: string }) {
  const gate = gateById(step.gate);
  if (!gate) return null;
  return (
    <GateCard id={step.gate}>
      <p className="mt-1">{`${kind} · clears ${pct(step.clear)}`}</p>
      <p className="text-xs">{matchLine(gate, step.perMatch)}</p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {step.members.map((member) => (
          <li key={member.id}>
            <MemberCard member={member} note={memberNote(member)} />
          </li>
        ))}
      </ul>
      {step.swap ? (
        <div className="mt-3">
          <p>{`If this fight gives you trouble: this team with ${nameOf("gracos")} clears ${pct(step.swap.clear)} (from the gate page).`}</p>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {step.swap.members.map((member) => (
              <li key={member.id}>
                <MemberCard member={member} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </GateCard>
  );
}

function CampaignPage() {
  const [metal, setMetal] = useState(false);
  const v = metal ? DATA.metal : DATA.plain;
  const core = v.later[v.later.length - 1].members;
  const healerLine = metal
    ? "The healer is Slime Knight at the first teleportal, then Metal Slime Knight from the second teleportal on."
    : "The healer is Slime Knight at the first teleportal, Ewwnicorn through the fourth teleportal, then Phoenix from Thespidor on.";
  return (
    <div className="flex min-h-screen flex-col bg-chrome text-ink">
      <header className="chrome-bar flex min-h-14 flex-wrap items-center gap-3 px-3 py-2">
        <Link to="/" className="shrink-0 hover:brightness-110" aria-label="Synthline home">
          <SynthlineWordmark className="h-7" />
        </Link>
        <Link to="/gates" className="font-display text-sm font-extrabold text-gold hover:underline">
          Campaign gates
        </Link>
      </header>
      <main className="stage-field min-h-0 flex-1 overflow-auto px-4 py-4">
        <div className="mx-auto flex max-w-3xl flex-col gap-3">
          <section className="rounded-2xl border-2 border-gold/40 bg-parchment-deep/40 p-4 text-sm leading-relaxed text-chrome">
            <p className="font-display text-xs font-extrabold tracking-widest text-chrome/70">Campaign</p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-chrome">Campaign path</h1>
            <div className="mt-3 inline-flex max-w-full flex-wrap rounded-md border-2 border-chrome p-0.5" role="group" aria-label="Metal Slime">
              {([false, true] as const).map((mode) => (
                <button
                  key={String(mode)}
                  type="button"
                  aria-pressed={metal === mode}
                  onClick={() => setMetal(mode)}
                  className={cn(
                    "min-h-11 rounded px-3 font-display text-sm font-extrabold",
                    metal === mode ? "bg-chrome text-gold" : "text-chrome hover:bg-chrome/10",
                  )}
                >
                  {mode ? "Metal Slime" : "No Metal Slime"}
                </button>
              ))}
            </div>
            <p className="mt-3">
              One core of Gracos and Crystal Harmonyx, with a healer, carries you from the fourth teleportal to
              Category S. The first three teleportals use teams that already hold monsters you will synthesize into
              the core, so each fight builds toward the end battles.
            </p>
            <p className="mt-2">{healerLine}</p>
            <p className="mt-2">
              These are examples from the battle simulator, not the only way through. Each gate&apos;s own page lists
              many more teams that beat it.
            </p>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="font-display text-xl font-extrabold text-gold">The core team</h2>
            <article className="rounded-2xl border-2 border-gold/40 bg-parchment-deep/40 p-4 text-sm leading-relaxed text-chrome">
              <ul className="grid gap-2 sm:grid-cols-2">
                {core.map((member) => (
                  <li key={member.id}>
                    <MemberCard member={member} note={memberNote(member)} />
                  </li>
                ))}
              </ul>
              <p className="mt-3">
                {`In the simulator it beats every gate from the fourth teleportal to Category S in one try ${pct(v.all)} of the time, and each gate on its own far more often (below). A loss can be retried.${metal ? " Lucifus is fought at level 100, since Metal Slimes make levelling quick." : " Lucifus is fought at level 80."}`}
              </p>
              <ul className="mt-3 flex flex-col gap-1">
                {DATA.trees
                  .filter((tree) => core.some((m) => m.id === tree.id) || (!metal && tree.id === "ewwnicorn"))
                  .map((tree) => (
                    <li key={tree.id}>
                      <MonsterLink id={tree.id} />
                      {tree.recipes.length ? " = " : " is scouted"}
                      {tree.recipes.map((pair, i) => (
                        <span key={pair.join("+")}>
                          {i > 0 ? ", or " : ""}
                          <MonsterLink id={pair[0]} />
                          {" + "}
                          <MonsterLink id={pair[1]} />
                        </span>
                      ))}
                    </li>
                  ))}
              </ul>
              <p className="mt-3">
                Open a monster for its full family tree. Talents are what the simulator gave each monster at the
                story bosses and Category S: its own skill or a parent&apos;s skill, with one stat&apos;s Booster IV and
                III. At the teleportals and at Categories B and A the boosters are left off, like those gates&apos;
                pages; a skill inherited from a parent stays.
              </p>
            </article>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="font-display text-xl font-extrabold text-gold">Gate by gate</h2>
            {v.early.map((step) => (
              <StepCard key={step.gate} step={step} kind="Feeder team" />
            ))}
            {v.later.map((step) => (
              <StepCard key={step.gate} step={step} kind="Core team" />
            ))}
          </section>

          {DATA.alternates.length ? (
            <section className="flex flex-col gap-3">
              <h2 className="font-display text-xl font-extrabold text-gold">Other cores</h2>
              <p className="text-sm leading-relaxed text-chrome">
                Without Metal Slime, the simulator rates these cores higher than the one with Phoenix. They have
                no fixed healer.
              </p>
              {DATA.alternates.map((alt) => (
                <article key={alt.members.map((m) => m.id).join("-")} className="rounded-2xl border-2 border-gold/40 bg-parchment-deep/40 p-4 text-sm text-chrome">
                  <p>
                    {`All gates in one try: ${pct(alt.all)} · `}
                    {alt.gates.map((g) => `${gateById(g.gate) ? gateName(gateById(g.gate) as Gate) : g.gate} ${pct(g.clear)}`).join(" · ")}
                  </p>
                  <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                    {alt.members.map((member) => (
                      <li key={member.id}>
                        <MemberCard member={member} note={memberNote(member)} />
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </section>
          ) : null}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
