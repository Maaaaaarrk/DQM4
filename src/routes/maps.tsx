import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { PuzzleNote } from "@/components/puzzle-overlay";
import { BushNumber, GrassIcon, MapMarkToggle, MapView, PuzzleHintToggle, type MapMarks, type MapPin } from "@/components/zone-map";
import { MapZoom } from "@/components/map-zoom";
import { SiteFooter } from "@/components/site-footer";
import { SynthlineWordmark } from "@/components/synthline-wordmark";
import { GAME_MAPS, mapById } from "@/lib/game-maps";
import { puzzleForMap } from "@/lib/puzzles";
import { MONSTERS } from "@/lib/monsters";
import { BUSH_SPOTS, bushGroupLine, type BushSpot } from "@/lib/bush-spots";
import { anchorDetail, followerDetail, pointInvolves, SCOUT_POINTS, type ScoutFollower, type ScoutPoint } from "@/lib/scout-points";
import { cn } from "@/lib/utils";
import { MonsterName } from "@/components/monster-name";

const AREAS = new Set(SCOUT_POINTS.map((point) => point.area));
const MAPS_WITH_SPAWNS = new Set(SCOUT_POINTS.map((point) => point.map));

export const Route = createFileRoute("/maps")({
  head: () => ({ meta: [{ title: "Maps · Synthline" }] }),
  validateSearch: (search: Record<string, unknown>) => {
    const map = typeof search.map === "string" ? search.map : "";
    const area = typeof search.area === "string" ? search.area : "";
    const monsters = typeof search.monsters === "string" ? search.monsters : "";
    return {
      map: mapById(map) ? map : "",
      area: AREAS.has(area) ? area : "",
      monsters: monsters
        .split(",")
        .map((id) => id.trim())
        .filter((id) => id in MONSTERS)
        .join(","),
    };
  },
  component: MapsPage,
});

function emptySearch() {
  return { map: "", area: "", monsters: "" };
}

type When = "all" | "day" | "night";

type MapSpot = {
  monsterId: number;
  id: string;
  name: string;
  area: string;
  time: ScoutPoint["time"];
  where: string | null;
  boss: boolean;
  bush: boolean;
  map: string;
  x: number;
  y: number;
  followers: ScoutFollower[];
  find?: BushSpot["find"];
};

/** Day and night include scouts with no time limit. */
function passesWhen(point: MapSpot, when: When): boolean {
  if (when === "all") return true;
  if (when === "day") return point.time !== "Night";
  return point.time !== "Day";
}

function sameSpot(a: MapSpot, b: MapSpot): boolean {
  return a.map === b.map && a.x === b.x && a.y === b.y;
}

function spotsOn(mapId: string): MapSpot[] {
  const scouts: MapSpot[] = SCOUT_POINTS.filter((point) => point.map === mapId).map((point) => ({
    ...point,
    bush: false,
  }));
  const bushes: MapSpot[] = BUSH_SPOTS.filter((spot) => spot.map === mapId).map((spot) => ({
    monsterId: spot.monsterId,
    id: spot.id,
    name: spot.name,
    area: spot.area,
    time: null,
    where: null,
    boss: false,
    bush: true,
    map: spot.map,
    x: spot.x,
    y: spot.y,
    find: spot.find,
    followers: spot.members.map((member) => ({
      monsterId: member.monsterId,
      id: member.id,
      name: member.name,
      share: member.share,
    })),
  }));
  return [...scouts, ...bushes];
}

function withKeys(spots: readonly MapSpot[]): { spot: MapSpot; key: string }[] {
  const seen = new Map<string, number>();
  return spots.map((spot) => {
    const base = `${spot.bush ? "bush" : "scout"}-${spot.monsterId}-${spot.x}-${spot.y}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return { spot, key: count === 0 ? base : `${base}-${count}` };
  });
}

function memberLine(spot: MapSpot, follower: ScoutFollower): string {
  if (follower.share) return `${follower.share}. ${spot.area} · Bush.`;
  return followerDetail(spot, follower);
}

function toPin(
  row: { spot: MapSpot; key: string },
  active: ReadonlySet<string>,
  selectedId: string | null,
  selectedKey: string | null,
  nightRow?: { spot: MapSpot; key: string },
): MapPin {
  const { spot, key } = row;
  const shown = spot.bush ? spot.followers.filter((follower) => active.has(follower.id)) : spot.followers;
  const party = shown.map((follower, index) => ({
    key: `${follower.id}@${key}-f${index}`,
    id: follower.id,
    family: MONSTERS[follower.id].family,
    name: follower.name,
    detail: memberLine(spot, follower),
    picked: follower.id === selectedId && active.has(follower.id),
    hot: active.has(follower.id),
  }));
  const night = nightRow?.spot;
  return {
    key,
    id: spot.id,
    family: MONSTERS[spot.id].family,
    x: spot.x,
    y: spot.y,
    hot: spot.bush ? shown.length > 0 : active.has(spot.id),
    boss: spot.boss,
    bush: spot.bush,
    picked: spot.bush ? key === selectedKey : spot.id === selectedId && active.has(spot.id),
    name: spot.bush ? "Bush" : spot.name,
    detail: spot.bush ? bushGroupLine(spot.area, shown) : anchorDetail(spot),
    party: party.length ? party : undefined,
    night: night
      ? {
          key: nightRow.key,
          id: night.id,
          family: MONSTERS[night.id].family,
          name: night.name,
          detail: anchorDetail(night),
          picked: night.id === selectedId && active.has(night.id),
          hot: active.has(night.id),
        }
      : undefined,
  };
}

function pinsFor(
  rows: readonly { spot: MapSpot; key: string }[],
  active: ReadonlySet<string>,
  selectedId: string | null,
  selectedKey: string | null,
  when: When,
): MapPin[] {
  if (when !== "all") return rows.map((row) => toPin(row, active, selectedId, selectedKey));
  return rows.flatMap((row) => {
    if (row.spot.time === "Night" && rows.some((day) => day.spot.time === "Day" && sameSpot(day.spot, row.spot))) return [];
    const night =
      row.spot.time === "Day"
        ? rows.find((other) => other.spot.time === "Night" && sameSpot(other.spot, row.spot))
        : undefined;
    return [toPin(row, active, selectedId, selectedKey, night)];
  });
}

/** Settings every map shares, kept in the browser: the filters panel open or folded, and monsters all or none. */
type MapSettings = { panel?: boolean; none?: boolean };
const SETTINGS_KEY = "synthline-map-settings";
function loadMapSettings(): MapSettings {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(SETTINGS_KEY) ?? "{}") as MapSettings;
  } catch {
    return {};
  }
}
function saveMapSettings(patch: MapSettings) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...loadMapSettings(), ...patch }));
  } catch {
    /* storage off: the settings last this visit only */
  }
}

function MapsPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const router = useRouter();

  function goBack() {
    if (router.history.canGoBack()) {
      router.history.back();
      return;
    }
    void navigate({ search: emptySearch(), replace: true });
  }
  const open = mapById(search.map);
  const puzzle = open ? puzzleForMap(open.id) : null;
  const requested = useMemo(
    () => search.monsters.split(",").filter((id) => id in MONSTERS),
    [search.monsters],
  );
  const [selectedId, setSelectedId] = useState<string | null>(requested.length === 1 ? requested[0] : null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [marks, setMarks] = useState<MapMarks>("portrait");
  const [hints, setHints] = useState(true);
  // The key and filters above the map: open on wide screens, folded on phones so the map gets the room.
  const [panel, setPanelState] = useState(
    () => loadMapSettings().panel ?? (typeof window === "undefined" || window.matchMedia("(min-width: 1024px)").matches),
  );
  const setPanel = (update: (open: boolean) => boolean) =>
    setPanelState((open) => {
      const next = update(open);
      saveMapSettings({ panel: next });
      return next;
    });
  const [shown, setShownState] = useState<Set<string> | null>(null);
  // Every map carries the monsters choice over: none stays none; all, or any partial pick, opens the next map on all.
  const setShown = (next: Set<string> | null) => {
    setShownState(next);
    saveMapSettings({ none: next !== null && next.size === 0 });
  };
  const [when, setWhen] = useState<When>("all");
  const [scoutsOnly, setScoutsOnly] = useState(true);

  useEffect(() => {
    setSelectedId(requested.length === 1 ? requested[0] : null);
    setSelectedKey(null);
    // A map opened for particular monsters shows them; otherwise the shared monsters choice applies.
    setShownState(!requested.length && loadMapSettings().none ? new Set() : null);
    setWhen("all");
  }, [search.map, search.area, search.monsters, requested]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") goBack();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, navigate, router]);

  const keyed = useMemo(() => (open ? withKeys(spotsOn(open.id)) : []), [open]);
  const mapPoints = useMemo(() => keyed.map((row) => row.spot), [keyed]);

  const chips = [
    ...new Map(
      mapPoints.flatMap((point) => [point.id, ...point.followers.map((follower) => follower.id)]).map((id) => [id, MONSTERS[id]]),
    ).values(),
  ]
    .filter((monster) => monster)
    .sort((a, b) => a.name.localeCompare(b.name));
  const chipIds = chips.map((monster) => monster.id);
  const hasTime = mapPoints.some(
    (point) => (!search.area || point.area === search.area) && (point.time === "Day" || point.time === "Night"),
  );
  const shownWhen = hasTime ? when : "all";
  /** Bush or elite border only when every mark for this monster on the view is that kind. */
  function chipKind(id: string): "bush" | "elite" | null {
    const points = mapPoints.filter(
      (point) => (!search.area || point.area === search.area) && pointInvolves(point, id),
    );
    if (!points.length) return null;
    if (points.every((point) => point.bush)) return "bush";
    if (points.every((point) => point.boss && point.id === id)) return "elite";
    return null;
  }
  const defaultIds = requested.length ? requested.filter((id) => chipIds.includes(id)) : chipIds;
  const active = shown ?? new Set(defaultIds);

  function spotCount(id: string): number {
    return mapPoints.filter(
      (point) => pointInvolves(point, id) && (!search.area || point.area === search.area) && passesWhen(point, shownWhen),
    ).length;
  }

  const allOn = chipIds.length > 0 && chipIds.every((id) => active.has(id));
  const noneOn = chipIds.length > 0 && chipIds.every((id) => !active.has(id));
  const matchedRows = keyed.filter(
    (row) =>
      (!search.area || row.spot.area === search.area) &&
      passesWhen(row.spot, shownWhen) &&
      (active.has(row.spot.id) || row.spot.followers.some((follower) => active.has(follower.id))),
  );
  const visibleRows = matchedRows;
  const chosenRow = visibleRows.find((row) => row.key === selectedKey);
  const chosen = chosenRow?.spot ?? null;
  const hotCount = selectedId ? spotCount(selectedId) : 0;
  const selectedName = selectedId ? MONSTERS[selectedId]?.name : "";
  const missing = requested.filter((id) => !mapPoints.some((point) => pointInvolves(point, id)));
  const bushGroups: { area: string; rows: typeof visibleRows }[] = [];
  for (const row of visibleRows) {
    if (!row.spot.bush || !row.spot.followers.some((member) => active.has(member.id))) continue;
    const found = bushGroups.find((group) => group.area === row.spot.area);
    if (found) found.rows.push(row);
    else bushGroups.push({ area: row.spot.area, rows: [row] });
  }
  const bushNumbers = new Map<string, number>();
  for (const group of bushGroups) {
    for (const row of group.rows) bushNumbers.set(row.key, bushNumbers.size + 1);
  }
  const pins = (open ? pinsFor(visibleRows, active, selectedId, selectedKey, shownWhen) : []).map((pin) => {
    const mark = bushNumbers.get(pin.key);
    return mark ? { ...pin, mark } : pin;
  });
  const caption = (() => {
    if (noneOn) return "No monsters selected.";
    const chosenMember = chosenRow
      ? undefined
      : pins.find((pin) => pin.party?.some((member) => member.key === selectedKey))?.party?.find((member) => member.key === selectedKey);
    if (chosenMember) return `${chosenMember.name}. ${chosenMember.detail}`;
    if (chosen?.bush && chosenRow) {
      const line = bushGroupLine(chosen.area, chosen.followers.filter((member) => active.has(member.id)));
      const items = chosen.find?.items.map((item) => `${item.name} ${item.share}`).join(", ");
      const mark = bushNumbers.get(chosenRow.key);
      const body = items ? `${line.replace(/\.$/, "")}. ${items}.` : line;
      return mark ? `${mark}. ${body}` : body;
    }
    if (selectedId && selectedName && hotCount > 0 && active.has(selectedId)) {
      return chosen
        ? `${selectedName}. ${anchorDetail(chosen)}`
        : `${selectedName} · ${hotCount} ${hotCount === 1 ? "spot" : "spots"}`;
    }
    if (shownWhen === "day") return "Scouts you can find in the day.";
    if (shownWhen === "night") return "Scouts you can find at night.";
    if (requested.length || search.area) {
      return marks === "portrait" ? "Portraits are the scouts for this stop." : "Gold marks are the scouts for this stop.";
    }
    if (!allOn) return marks === "portrait" ? "Portraits are the monsters you picked." : "Gold marks are the monsters you picked.";
    return "Every scout spot on this map.";
  })();

  return (
    <div className="flex min-h-screen flex-col bg-chrome text-ink">
      <header className="chrome-bar flex min-h-14 flex-wrap items-center gap-2 px-3 py-2">
        <Link to="/" className="shrink-0 hover:brightness-110" aria-label="Synthline home">
          <SynthlineWordmark className="h-7" />
        </Link>
        <Link
          to="/team"
          search={{ main: "", reserve: "" }}
          className="ml-auto rounded-lg border-2 border-gold px-3 py-1 font-display text-sm font-extrabold text-gold"
        >
          Team planner
        </Link>
      </header>
      <main className="stage-field min-h-0 flex-1 overflow-auto px-4 py-4">
        <div className="mx-auto mb-3 flex w-full max-w-5xl flex-wrap items-center justify-between gap-2">
          <div role="group" aria-label="Maps" className="inline-flex rounded-md border-2 border-chrome p-0.5">
            <button
              type="button"
              aria-pressed={scoutsOnly}
              onClick={() => setScoutsOnly(true)}
              className={cn(
                "rounded px-2 py-0.5 font-display text-xs font-extrabold",
                scoutsOnly ? "bg-chrome text-gold" : "text-chrome",
              )}
            >
              With scouts
            </button>
            <button
              type="button"
              aria-pressed={!scoutsOnly}
              onClick={() => setScoutsOnly(false)}
              className={cn(
                "rounded px-2 py-0.5 font-display text-xs font-extrabold",
                scoutsOnly ? "text-chrome" : "bg-chrome text-gold",
              )}
            >
              All maps
            </button>
          </div>
          <MapMarkToggle value={marks} onChange={setMarks} tone="chrome" />
          <PuzzleHintToggle value={hints} onChange={setHints} tone="chrome" />
        </div>
        <ul className="mx-auto grid w-full max-w-5xl grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-4">
          {GAME_MAPS.filter((map) => !scoutsOnly || MAPS_WITH_SPAWNS.has(map.id)).map((map) => (
            <li key={map.id}>
              <button
                type="button"
                onClick={() => void navigate({ search: { map: map.id, area: "", monsters: "" } })}
                className="flex h-full w-full flex-col text-left"
              >
                <span className="mb-2 font-display text-sm font-extrabold leading-tight text-chrome">
                  {map.title}
                </span>
                <MapView src={map.src} markers={map.markers} labels={map.labels} compact />
              </button>
            </li>
          ))}
        </ul>
      </main>
      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={search.area || open.title}
          className="fixed inset-0 z-50 flex flex-col gap-2 bg-chrome p-2 sm:p-3"
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="min-w-0 font-display text-sm font-extrabold leading-tight text-gold sm:text-base">{search.area || open.title}</h2>
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  aria-expanded={panel}
                  aria-controls="map-panel"
                  onClick={() => setPanel((v) => !v)}
                  className={cn(
                    "shrink-0 rounded-lg border-2 border-gold px-3 py-1 font-display text-sm font-extrabold",
                    panel ? "bg-gold text-chrome" : "text-gold",
                  )}
                >
                  {panel ? "Hide filters" : "Filters"}
                </button>
                {panel ? null : (
                  // With the filters folded: one tap clears every pin for the bare map, and brings them all back.
                  <button
                    type="button"
                    aria-pressed={noneOn}
                    onClick={() => {
                      if (noneOn) setShown(new Set(chipIds));
                      else {
                        setShown(new Set());
                        setSelectedId(null);
                        setSelectedKey(null);
                      }
                    }}
                    className={cn(
                      "shrink-0 rounded-lg border-2 border-gold px-3 py-1 font-display text-sm font-extrabold",
                      noneOn ? "bg-gold text-chrome" : "text-gold",
                    )}
                  >
                    {noneOn ? "Show monsters" : "No monsters"}
                  </button>
                )}
                <MapMarkToggle value={marks} onChange={setMarks} />
                <PuzzleHintToggle value={hints} onChange={setHints} />
                <button
                  type="button"
                  autoFocus
                  onClick={goBack}
                  className="shrink-0 rounded-lg border-2 border-gold bg-gold px-3 py-1 font-display text-sm font-extrabold text-chrome"
                >
                  Close
                </button>
              </div>
            </div>
            {panel ? (
            <div id="map-panel" className="flex max-h-[45vh] min-h-0 shrink-0 flex-col gap-2 overflow-auto">
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold text-parchment">
              <span className="inline-flex items-center gap-1">
                <GrassIcon className="size-4" />
                Green mark: a bush. Its number matches the list. Portraits beside it have a green border and are the monsters in that bush.
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-flex items-end gap-0.5">
                  <span className="size-3.5 rounded-sm border-2 border-gold-ring bg-parchment" />
                  <span className="size-2 rounded-sm border-2 border-gold-ring bg-parchment" />
                </span>
                The larger mark leads. Smaller marks beside it follow that leader.
              </span>
              {hasTime ? (
                <span>One portrait holds both: day on the left of the yellow slash, night on the right.</span>
              ) : null}
              <span className="inline-flex items-center gap-1">
                <span className="size-3 rounded-sm border-2 border-elite bg-parchment" />
                Red border and a large portrait: an elite.
              </span>
              {puzzle && hints ? (
                <span className="basis-full">
                  <PuzzleNote puzzle={puzzle} />
                </span>
              ) : null}
              {bushGroups.length ? (
                <span>
                  Each numbered row is one bush. That number is on its grass. The figures on the row add up to the whole bush. Items are the outcomes that are not a monster.
                </span>
              ) : null}
            </p>
            <div className="min-h-0">
              <div className="flex flex-wrap items-center gap-2">
                <div role="group" aria-label="Monsters" className="inline-flex rounded-md border-2 border-gold p-0.5">
                  <button
                    type="button"
                    aria-pressed={allOn}
                    onClick={() => setShown(new Set(chipIds))}
                    className={cn(
                      "rounded px-2 py-0.5 font-display text-xs font-extrabold",
                      allOn ? "bg-gold text-chrome" : "text-gold",
                    )}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    aria-pressed={noneOn}
                    onClick={() => {
                      setShown(new Set());
                      setSelectedId(null);
                      setSelectedKey(null);
                    }}
                    className={cn(
                      "rounded px-2 py-0.5 font-display text-xs font-extrabold",
                      noneOn ? "bg-gold text-chrome" : "text-gold",
                    )}
                  >
                    None
                  </button>
                </div>
                {hasTime ? (
                  <div role="group" aria-label="When they appear" className="inline-flex flex-wrap rounded-md border-2 border-gold p-0.5">
                    {(
                      [
                        ["all", "All"],
                        ["day", "Day"],
                        ["night", "Night"],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={when === id}
                        onClick={() => {
                          setWhen(id);
                          setSelectedKey(null);
                        }}
                        className={cn(
                          "rounded px-2 py-0.5 font-display text-xs font-extrabold",
                          when === id ? "bg-gold text-chrome" : "text-gold",
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              {chips.length ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {chips.map((monster) => {
                    const count = spotCount(monster.id);
                    const inSet = active.has(monster.id);
                    const focused = selectedId === monster.id && inSet && count > 0;
                    const kind = chipKind(monster.id);
                    return (
                      <button
                        key={monster.id}
                        type="button"
                        disabled={count === 0}
                        aria-pressed={inSet && count > 0}
                        onClick={() => {
                          setSelectedKey(null);
                          const next = new Set(active);
                          if (next.has(monster.id)) {
                            next.delete(monster.id);
                            if (selectedId === monster.id) setSelectedId(null);
                          } else {
                            next.add(monster.id);
                            setSelectedId(monster.id);
                          }
                          setShown(next);
                        }}
                        className={cn(
                          "rounded-md border-2 px-2 py-0.5 font-display text-xs font-extrabold",
                          kind === "bush" ? "border-bush" : kind === "elite" ? "border-elite" : "border-gold",
                          focused ? "bg-gold text-chrome" : "text-gold",
                          !inSet && "opacity-50",
                        )}
                      >
                        <MonsterName id={monster.id} />
                      </button>
                    );
                  })}
                </div>
              ) : null}
              {bushGroups.length ? (
                <ul aria-label="Bushes" className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1 md:grid-cols-2 xl:grid-cols-3">
                  {bushGroups.map((group) => (
                    <li key={group.area}>
                      <p className="font-display text-xs font-extrabold text-gold">{group.area}</p>
                      <ul className="mt-0.5 flex flex-col gap-0.5">
                        {group.rows.map((row) => {
                          const members = row.spot.followers.filter((member) => active.has(member.id));
                          const mark = bushNumbers.get(row.key);
                          const find = row.spot.find;
                          return (
                            <li key={row.key} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <span className="inline-flex items-center gap-1">
                                {mark != null ? <BushNumber n={mark} className="shrink-0" /> : null}
                                <GrassIcon className="size-4 shrink-0" />
                              </span>
                              {find?.items.length ? (
                                <span className="text-xs font-bold text-parchment">
                                  {find.items.map((item) => `${item.name} ${item.share}`).join(", ")}
                                </span>
                              ) : null}
                              {members.map((member) => (
                                <span key={member.id} className="font-display text-xs font-extrabold text-gold">
                                  <MonsterName id={member.id} /> <span className="text-parchment">{member.share}</span>
                                </span>
                              ))}
                            </li>
                          );
                        })}
                      </ul>
                    </li>
                  ))}
                </ul>
              ) : null}
              <p className="mt-2 text-sm font-bold text-parchment">{caption}</p>
              {missing.length ? (
                <p className="mt-1 text-xs font-bold text-parchment">
                  {missing.map((id) => MONSTERS[id].name).join(", ")} {missing.length === 1 ? "has" : "have"} no
                  marked spot.
                </p>
              ) : null}
            </div>
            </div>
            ) : null}
            <div className="relative min-h-0 min-w-0 flex-1" style={{ containerType: "size" }}>
              <MapZoom>
              {(zoom) => (
              <MapView
                zoom={zoom}
                src={open.src}
                markers={open.markers}
                labels={open.labels}
                pins={pins}
                marks={marks}
                hints={hints}
                fit
                onPick={(key) => {
                  const row = keyed.find((item) => item.key === key);
                  const member = pins.flatMap((pin) => pin.party ?? []).find((item) => item.key === key);
                  const id = row?.spot.id ?? member?.id;
                  if (!id) return;
                  setSelectedKey(key);
                  setSelectedId(id);
                }}
              />
              )}
              </MapZoom>
            </div>
        </div>
      ) : null}
      <SiteFooter />
    </div>
  );
}
