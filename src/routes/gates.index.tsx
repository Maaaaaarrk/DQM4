import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteFooter } from "@/components/site-footer";
import { SynthlineWordmark } from "@/components/synthline-wordmark";
import { GATES } from "@/lib/gates";

export const Route = createFileRoute("/gates/")({
  head: () => ({ meta: [{ title: "Campaign gates · Synthline" }] }),
  component: GateIndex,
});

function GateIndex() {
  return (
    <div className="flex min-h-screen flex-col bg-chrome text-ink">
      <header className="chrome-bar flex min-h-14 items-center px-3 py-2">
        <Link to="/" className="shrink-0 hover:brightness-110" aria-label="Synthline home">
          <SynthlineWordmark className="h-7" />
        </Link>
      </header>
      <main className="stage-field min-h-0 flex-1 overflow-auto px-4 py-4">
        <div className="mx-auto flex max-w-3xl flex-col gap-3">
          <section className="rounded-2xl border-2 border-gold/40 bg-parchment-deep/40 p-4 text-sm leading-relaxed text-chrome">
            <h1 className="font-display text-2xl font-extrabold text-chrome">Campaign gates</h1>
            <p className="mt-2">
              Four teleportals open the next region. Each one waits on an arena category. Two story battles
              follow them: Thespidor in the Cornucopion, then Lucifus at the end of Lament's Roost. After
              Lucifus, Category B, Category A, and Category S are on this list. The page for a gate lists
              teams built from monsters you can reach by then.
            </p>
          </section>
          <Link
            to="/campaign"
            className="block rounded-2xl border-2 border-gold bg-chrome px-5 py-4 text-left shadow-[0_6px_0_rgb(0_0_0_/0.25)] transition hover:-translate-y-0.5 hover:bg-chrome-hi"
          >
            <span className="font-display text-xs font-extrabold tracking-widest text-gold/70">Whole campaign</span>
            <h2 className="mt-1 font-display text-2xl font-extrabold leading-tight text-gold">Campaign path</h2>
            <p className="mt-2 text-sm leading-relaxed text-parchment">
              One core team from the fourth teleportal to Category S, with early teams that feed into it.
            </p>
          </Link>
          <ul className="flex flex-col gap-3">
            {GATES.map((gate) => (
              <li key={gate.id}>
                <Link
                  to="/gates/$gate"
                  params={{ gate: gate.id }}
                  className="block rounded-2xl border-2 border-gold bg-chrome px-5 py-4 text-left shadow-[0_6px_0_rgb(0_0_0_/0.25)] transition hover:-translate-y-0.5 hover:bg-chrome-hi"
                >
                  <span className="font-display text-xs font-extrabold tracking-widest text-gold/70">
                    {gate.arena
                      ? (gate.kicker ?? `Category ${gate.category}`)
                      : gate.story
                        ? (gate.kicker ?? "Story battle")
                        : `Teleportal ${gate.portal} · Category ${gate.category}`}
                  </span>
                  <h2 className="mt-1 font-display text-2xl font-extrabold leading-tight text-gold">
                    {gate.arena || gate.story ? gate.title : gate.destination}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-parchment">{gate.card ?? gate.opens}</p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
