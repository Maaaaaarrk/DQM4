import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { SiteFooter } from "@/components/site-footer";
import { SynthlineWordmark } from "@/components/synthline-wordmark";

/** One card on a hub page: a link to another page, with the same look as the home page tiles. */
export type HubLink = {
  to: string;
  search?: Record<string, string>;
  kicker: string;
  title: string;
  body: string;
};

/** A landing page that only lists links to related pages (PvP, campaign guide, monster data). */
export function HubPage({ kicker, title, intro, links }: { kicker: string; title: string; intro: ReactNode; links: readonly HubLink[] }) {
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
            <p className="font-display text-xs font-extrabold tracking-widest text-chrome/70">{kicker}</p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-chrome">{title}</h1>
            <p className="mt-2">{intro}</p>
          </section>
          <ul className="flex flex-col gap-3">
            {links.map((link) => (
              <li key={link.to}>
                <Link
                  // Hub links name routes as plain strings; the router checks them at runtime.
                  to={link.to as "/"}
                  search={(link.search ?? {}) as never}
                  className="block rounded-2xl border-2 border-gold bg-chrome px-5 py-4 text-left shadow-[0_6px_0_rgb(0_0_0_/0.25)] transition hover:-translate-y-0.5 hover:bg-chrome-hi"
                >
                  <span className="font-display text-xs font-extrabold tracking-widest text-gold/70">{link.kicker}</span>
                  <h2 className="mt-1 font-display text-2xl font-extrabold leading-tight text-gold">{link.title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-parchment">{link.body}</p>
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
