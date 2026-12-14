import { Link } from "@tanstack/react-router";

const PAGES = [
  { to: "/pvp", label: "Top teams" },
  { to: "/pvp-seen", label: "Teams seen" },
  { to: "/pvp-rank", label: "By rank" },
] as const;

/** The three PvP pages, linked from each one's header bar. */
export function PvpNav() {
  return (
    <nav aria-label="PvP pages" className="flex flex-wrap items-center gap-1.5">
      {PAGES.map((p) => (
        <Link
          key={p.to}
          to={p.to}
          activeOptions={{ exact: true, includeSearch: false }}
          className="rounded-lg border-2 border-gold/60 px-2.5 py-1 font-display text-xs font-extrabold text-gold hover:bg-chrome-hi"
          activeProps={{ className: "bg-gold !text-chrome", "aria-current": "page" }}
        >
          {p.label}
        </Link>
      ))}
    </nav>
  );
}
