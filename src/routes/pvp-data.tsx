import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { FamilyIcon } from "@/components/family-icon";
import { MonsterName } from "@/components/monster-name";
import { MonsterSprite } from "@/components/monster-sprite";
import { PvpNav } from "@/components/pvp-nav";
import { RankBadge } from "@/components/rank-badge";
import { SiteFooter } from "@/components/site-footer";
import { SynthlineWordmark } from "@/components/synthline-wordmark";
import { monster } from "@/lib/monsters";
import { cn, publicAsset } from "@/lib/utils";

/** A monster as recorded (species absent: not identified). size: worked out from its base HP. talents: [name, points]. */
type Mon = { species?: string; size?: "S" | "L"; plus?: number; personality?: string; talents?: [string, number][]; accessory?: string; traits?: string[] };
/** [seconds from the battle's start, "m" move | "t" trait, name, side, monster when only one of theirs knows it] */
type BattleEvent = [number, "m" | "t", string, "ours" | "theirs" | "both" | "?", string?];
type Battle = {
  time: string;
  result: "win" | "loss" | "draw";
  ourRank?: string | null;
  ourPoints?: number | null;
  ours: Mon[];
  theirs: Mon[];
  /** tier: 0-27, Rookie IV to Legendary I. */
  opponent?: { rank?: string; tier?: number; position?: number; points?: number };
  rounds?: number;
  events?: BattleEvent[];
};
type BattleFile = { generated: string; note: string; battles: Battle[] };

const DATA_PATH = "data/pvp-battles.json";
const PAGE = 50;

/** Not linked from the home page, like the other PvP pages. */
/** Filters, in the URL so other pages can link to them. team / ours: a team's species ids, sorted, joined by ","
 *  (the PvP seen page's key). rank: the lowest opponent tier (0-27). result: win or loss. */
type DataSearch = { team?: string; ours?: string; rank?: number; result?: "win" | "loss" };

export const Route = createFileRoute("/pvp-data")({
  head: () => ({ meta: [{ title: "PvP battle data · Synthline" }] }),
  validateSearch: (search: Record<string, unknown>): DataSearch => {
    const out: DataSearch = {};
    if (typeof search.team === "string" && search.team) out.team = search.team;
    if (typeof search.ours === "string" && search.ours) out.ours = search.ours;
    const rank = Number(search.rank);
    if (Number.isInteger(rank) && rank >= 0 && rank < 28) out.rank = rank;
    if (search.result === "win" || search.result === "loss") out.result = search.result;
    return out;
  },
  component: PvpData,
});

/** A team's key as the PvP seen page writes it: its species ids, sorted, joined by ",". Null when one isn't identified. */
const keyOf = (mons: Mon[]) => (mons.every((m) => m.species) ? mons.map((m) => m.species as string).sort((a, b) => a.localeCompare(b)).join(",") : null);
const namesOf = (key: string) => key.split(",").map((id) => monster(id).name).join(" + ");

const TIERS = ["Rookie", "Bronze", "Silver", "Gold", "Platinum", "Diamond", "Legendary"];
const DIVS = ["IV", "III", "II", "I"];
/** Rank filter choices, best first: each keeps the battles against that rank or higher. */
const RANK_CHOICES = [...Array(28).keys()]
  .reverse()
  .filter((t) => t >= 8)
  .map((t) => ({ tier: t, label: `${TIERS[Math.floor(t / 4)]} ${DIVS[t % 4]}${t === 27 ? "" : " and higher"}` }));

const num = (value: number) => value.toLocaleString("en-US");

function Team({ mons }: { mons: Mon[] }) {
  return (
    <span className="flex items-center gap-0.5">
      {mons.map((m, i) =>
        m.species ? (
          <MonsterSprite key={`${m.species}-${i}`} id={m.species} family={monster(m.species).family} size={32} alt={monster(m.species).name} />
        ) : (
          <span key={`unknown-${i}`} title="Monster not identified" className="flex size-8 items-center justify-center rounded border border-gold/60 font-display text-sm font-extrabold">
            ?
          </span>
        ),
      )}
    </span>
  );
}

function ResultTag({ result }: { result: Battle["result"] }) {
  const label = result === "win" ? "Won" : result === "loss" ? "Lost" : "Draw";
  return (
    <span
      className={cn(
        "inline-block w-12 rounded-md px-1.5 py-0.5 text-center font-display text-xs font-extrabold",
        result === "win" ? "bg-emerald-700 text-white" : result === "loss" ? "bg-red-700 text-white" : "bg-chrome/60 text-parchment",
      )}
    >
      {label}
    </span>
  );
}

function TeamTable({ title, mons }: { title: string; mons: Mon[] }) {
  return (
    <div>
      <h3 className="mb-1 font-display text-xs font-extrabold tracking-widest text-chrome/70">{title}</h3>
      <ul className="grid gap-1.5">
        {mons.map((m, i) => (
          <li key={`${m.species ?? "unknown"}-${i}`} className="rounded-lg border border-gold/40 bg-parchment px-2 py-1.5 text-xs">
            <span className="flex flex-wrap items-center gap-1.5">
              {m.species ? <MonsterSprite id={m.species} family={monster(m.species).family} size={28} alt="" /> : null}
              <span className="font-display text-sm font-extrabold">{m.species ? <MonsterName id={m.species} /> : "Unknown monster"}</span>
              {m.size ? (
                <span className="rounded bg-size-badge px-1 font-display text-[10px] font-extrabold text-white" title={m.size === "L" ? "Large" : "Small"}>
                  {m.size}
                </span>
              ) : null}
              {m.species ? <FamilyIcon family={monster(m.species).family} size="sm" /> : null}
              {m.species ? <RankBadge rank={monster(m.species).rank} /> : null}
              {m.plus != null ? <span className="font-bold">+{m.plus}</span> : null}
              {m.personality ? <span className="font-bold text-muted">{m.personality}</span> : null}
            </span>
            {m.talents?.length ? <span className="mt-0.5 block">{m.talents.map(([n]) => n).join(" · ")}</span> : null}
            {m.accessory ? (
              <span className="mt-0.5 block text-muted">
                {m.accessory}
                {m.traits?.length ? `: ${m.traits.join(", ")}` : ""}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

const SIDE_LABEL: Record<string, string> = { ours: "Ours", theirs: "Theirs", both: "Either team", "?": "Unknown" };

function Events({ events }: { events: BattleEvent[] }) {
  return (
    <div>
      <h3 className="mb-1 font-display text-xs font-extrabold tracking-widest text-chrome/70">
        {`Moves and traits seen, in order (${num(events.length)})`}
      </h3>
      <ol className="max-h-96 overflow-y-auto rounded-lg border border-gold/40 bg-parchment text-xs">
        {events.map(([t, kind, name, side, mon], i) => (
          <li key={i} className="grid grid-cols-[3.5rem_1fr_7rem] gap-2 border-b border-gold/20 px-2 py-0.5 last:border-b-0">
            <span className="tabular-nums text-muted">{`${t.toFixed(1)} s`}</span>
            <span className={kind === "t" ? "italic" : "font-bold"}>{kind === "t" ? `${name} (trait)` : name}</span>
            <span className="text-muted">{mon ? `${SIDE_LABEL[side]}: ${mon}` : SIDE_LABEL[side]}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function BattleRow({ battle }: { battle: Battle }) {
  const [open, setOpen] = useState(false);
  const op = battle.opponent;
  const theirKey = keyOf(battle.theirs);
  return (
    <li className="rounded-xl border-2 border-gold/40 bg-parchment-deep/30">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="grid w-full grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1 px-3 py-2 text-left sm:grid-cols-[9.5rem_3.5rem_11rem_1fr_auto]"
      >
        <span className="text-xs font-bold tabular-nums">{battle.time}</span>
        <ResultTag result={battle.result} />
        <span className="text-xs font-bold">
          {op?.rank ?? "Rank not read"}
          {op?.points != null ? ` · ${num(op.points)} pts` : ""}
          {op?.position != null ? ` · #${num(op.position)}` : ""}
        </span>
        <span className="flex flex-wrap items-center gap-2">
          <Team mons={battle.theirs} />
          <span className="text-xs font-bold text-muted">vs us</span>
          <Team mons={battle.ours} />
        </span>
        <span className="text-xs font-bold text-muted">{open ? "hide" : "show"}</span>
      </button>
      {open ? (
        <div className="grid gap-3 border-t-2 border-gold/30 px-3 py-3 lg:grid-cols-3">
          <TeamTable title="Their team" mons={battle.theirs} />
          <TeamTable title="Our team" mons={battle.ours} />
          <div className="grid content-start gap-2">
            {theirKey ? (
              <p className="flex flex-wrap gap-1.5">
                <Link
                  to="/pvp-data"
                  search={{ team: theirKey }}
                  className="rounded-lg border-2 border-chrome/40 bg-parchment px-2 py-1 font-display text-xs font-extrabold text-chrome hover:border-chrome"
                >
                  All battles against this team
                </Link>
                <Link
                  to="/pvp-seen"
                  search={{ team: theirKey }}
                  className="rounded-lg border-2 border-chrome/40 bg-parchment px-2 py-1 font-display text-xs font-extrabold text-chrome hover:border-chrome"
                >
                  This team on Teams seen
                </Link>
              </p>
            ) : null}
            <p className="text-xs font-bold">
              {`${battle.result === "win" ? "We won" : battle.result === "loss" ? "They won" : "Draw"}${battle.rounds ? ` in ${battle.rounds} rounds` : ""}. Our rank after it: ${battle.ourRank ?? "not read"}${battle.ourPoints != null ? `, ${num(battle.ourPoints)} pts` : ""}.`}
            </p>
            {battle.events?.length ? <Events events={battle.events} /> : <p className="text-xs text-muted">No move order was recorded for this battle.</p>}
          </div>
        </div>
      ) : null}
    </li>
  );
}

function Choice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { key: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="font-display text-xs font-extrabold tracking-widest text-chrome/70">{label}</span>
      {options.map((o) => (
        <button
          key={String(o.key)}
          type="button"
          aria-pressed={o.key === value}
          onClick={() => onChange(o.key)}
          className={cn(
            "min-h-9 rounded-lg border-2 px-2.5 font-display text-xs font-extrabold",
            o.key === value ? "border-chrome bg-chrome text-gold" : "border-chrome/40 bg-parchment text-chrome hover:border-chrome",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function PvpData() {
  const [data, setData] = useState<BattleFile | null>(null);
  const [failed, setFailed] = useState(false);
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/pvp-data" });
  const minTier = search.rank ?? -1;
  const result = search.result ?? "all";
  const set = (next: Partial<DataSearch>) =>
    void navigate({ search: (prev) => ({ ...prev, ...next }), replace: true, resetScroll: false });
  const setMinTier = (t: number) => set({ rank: t < 0 ? undefined : t });
  const setResult = (r: "all" | "win" | "loss") => set({ result: r === "all" ? undefined : r });
  const [shown, setShown] = useState(PAGE);
  useEffect(() => {
    let live = true;
    fetch(publicAsset(DATA_PATH))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: BattleFile) => live && setData(d))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => setShown(PAGE), [minTier, result, search.team, search.ours]);
  /** Our teams in the data, most recently used first, with how many battles each played. */
  const ourTeams = useMemo(() => {
    const seen = new Map<string, { last: string; n: number }>();
    for (const b of data?.battles ?? []) {
      const k = keyOf(b.ours);
      if (!k) continue;
      const e = seen.get(k) ?? { last: b.time, n: 0 };
      e.n += 1;
      if (b.time > e.last) e.last = b.time;
      seen.set(k, e);
    }
    return [...seen].sort((a, b) => b[1].last.localeCompare(a[1].last));
  }, [data]);
  const list = useMemo(() => {
    if (!data) return [];
    return data.battles
      .filter((b) => (minTier < 0 ? true : (b.opponent?.tier ?? -1) >= minTier))
      .filter((b) => (result === "all" ? true : b.result === result))
      .filter((b) => (search.team ? keyOf(b.theirs) === search.team : true))
      .filter((b) => (search.ours ? keyOf(b.ours) === search.ours : true))
      .sort((a, b) => b.time.localeCompare(a.time));
  }, [data, minTier, result, search.team, search.ours]);
  const wins = list.filter((b) => b.result === "win").length;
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
          <h1 className="mt-1 font-display text-3xl font-extrabold leading-tight text-gold md:text-5xl">PvP battle data</h1>
          <p className="mt-3 max-w-3xl rounded-xl border-2 border-gold/60 bg-chrome-hi/40 px-3 py-2 text-sm font-bold leading-relaxed md:text-base">
            Best-effort data, collected from our own ranked battles: names can be misread and some details are missing.
            Newer battles hold more data than older ones: the move order starts on 12-09 and the opponent's rank and points
            on 12-12.
          </p>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed md:text-base">
            {data ? `${num(data.battles.length)} battles, updated ${data.generated}. ` : ""}
            Every battle lists both teams, who won, the opponent's rank and points when they were read, and the moves and traits
            seen, in order. Players' names, IDs and monsters' nicknames are left out.{" "}
            <a href={publicAsset(DATA_PATH)} className="underline decoration-gold decoration-2 underline-offset-2 hover:text-gold">
              Download the JSON
            </a>
            .
          </p>
        </div>
      </section>
      <main className="stage-field flex-1 px-3 py-5">
        <div className="mx-auto grid max-w-6xl gap-3">
          <div className="grid gap-2 rounded-xl border-2 border-gold/40 bg-parchment p-3">
            <label className="flex flex-wrap items-center gap-2">
              <span className="font-display text-xs font-extrabold tracking-widest text-chrome/70">OPPONENT RANK</span>
              <select
                value={minTier}
                onChange={(e) => setMinTier(Number(e.target.value))}
                className="min-h-9 rounded-lg border-2 border-chrome/40 bg-parchment px-2 font-display text-xs font-extrabold text-chrome"
              >
                <option value={-1}>Any rank (including not read)</option>
                {RANK_CHOICES.map((c) => (
                  <option key={c.tier} value={c.tier}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-wrap items-center gap-2">
              <span className="font-display text-xs font-extrabold tracking-widest text-chrome/70">OUR TEAM</span>
              <select
                value={search.ours ?? ""}
                onChange={(e) => set({ ours: e.target.value || undefined })}
                className="min-h-9 max-w-full rounded-lg border-2 border-chrome/40 bg-parchment px-2 font-display text-xs font-extrabold text-chrome"
              >
                <option value="">All our teams</option>
                {ourTeams.map(([k, e]) => (
                  <option key={k} value={k}>
                    {`${namesOf(k)} (${num(e.n)})`}
                  </option>
                ))}
              </select>
            </label>
            {search.team ? (
              <p className="flex flex-wrap items-center gap-2 text-xs font-bold">
                <span className="font-display font-extrabold tracking-widest text-chrome/70">THEIR TEAM</span>
                <Team mons={search.team.split(",").map((species) => ({ species }))} />
                <span>{namesOf(search.team)}</span>
                <button
                  type="button"
                  onClick={() => set({ team: undefined })}
                  className="rounded-lg border-2 border-chrome/40 bg-parchment px-2 py-0.5 font-display font-extrabold text-chrome hover:border-chrome"
                >
                  Any team
                </button>
              </p>
            ) : null}
            <Choice
              label="RESULT"
              value={result}
              onChange={setResult}
              options={[
                { key: "all", label: "All" },
                { key: "win", label: "We won" },
                { key: "loss", label: "We lost" },
              ]}
            />
          </div>
          {failed ? <p className="font-bold text-parchment">The battle data didn't load. Try reloading the page.</p> : null}
          {!data && !failed ? <p className="font-bold text-parchment">Loading the battles…</p> : null}
          {data ? (
            <>
              <p className="text-xs font-bold text-parchment">
                {`${num(list.length)} battles, newest first · ${num(wins)} won, ${num(list.length - wins)} not won`}
              </p>
              <ol className="grid gap-1.5">
                {list.slice(0, shown).map((b, i) => (
                  <BattleRow key={`${b.time}-${i}`} battle={b} />
                ))}
              </ol>
              {shown < list.length ? (
                <button
                  type="button"
                  onClick={() => setShown((n) => n + PAGE)}
                  className="mx-auto min-h-11 rounded-lg border-2 border-gold bg-parchment px-4 font-display text-sm font-extrabold text-chrome hover:bg-parchment-deep"
                >
                  {`Show ${num(Math.min(PAGE, list.length - shown))} more`}
                </button>
              ) : null}
            </>
          ) : null}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
