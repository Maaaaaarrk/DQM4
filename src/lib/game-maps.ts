import extraMarkerRows from "@/data/dqm4/MapMarker.json";
import { FIELD_MARKERS, SHRINE_2_MARKERS, SHRINE_3_MARKERS, SHRINE_MARKERS, SPELUNK_MARKERS, type MapMarker } from "@/lib/map-markers";

export type MapLabel = { name: string; x: number; y: number };

type MarkerRow = {
  Map: string;
  Kind: MapMarker["kind"];
  X: number;
  Y: number;
  Short?: string;
  Side?: "left" | "right";
};

const EXTRA_MARKERS = new Map<string, MapMarker[]>();
for (const row of extraMarkerRows as MarkerRow[]) {
  const marker: MapMarker = { kind: row.Kind, x: row.X, y: row.Y };
  if (row.Short) marker.short = row.Short;
  if (row.Side) marker.side = row.Side;
  const list = EXTRA_MARKERS.get(row.Map);
  if (list) list.push(marker);
  else EXTRA_MARKERS.set(row.Map, [marker]);
}

export type GameMap = {
  id: string;
  title: string;
  src: string;
  markers: readonly MapMarker[];
  labels: readonly MapLabel[];
};

const FIELD_LABELS: MapLabel[] = [
  { name: "The Sogswamp", x: 30, y: 15 },
  { name: "Witherwood Plains", x: 40, y: 50 },
  { name: "The Parchland", x: 36, y: 73.5 },
];

const FIELD_TITLE = "The Parchland, Witherwood Plains, The Sogswamp";
const SHRINE = "Shrine of Serenity, Interior";

const GAME_MAP_LIST: GameMap[] = [
  { id: "field", title: FIELD_TITLE, src: "maps/field.png", markers: FIELD_MARKERS, labels: FIELD_LABELS },
  { id: "spelunk", title: "The Spelunk", src: "maps/spelunk.png", markers: SPELUNK_MARKERS, labels: [] },
  { id: "shrine-1", title: SHRINE, src: "maps/shrine-1.png", markers: SHRINE_MARKERS, labels: [] },
  { id: "shrine-2", title: SHRINE, src: "maps/shrine-2.png", markers: SHRINE_2_MARKERS, labels: [] },
  { id: "shrine-3", title: SHRINE, src: "maps/shrine-3.png", markers: SHRINE_3_MARKERS, labels: [] },
  { id: "town", title: "Town", src: "maps/town.png", markers: [], labels: [] },
  { id: "castle-00", title: "Castle", src: "maps/castle-00.png", markers: [], labels: [] },
  { id: "castle-01", title: "Castle", src: "maps/castle-01.png", markers: [], labels: [] },
  { id: "castle-02", title: "Castle", src: "maps/castle-02.png", markers: [], labels: [] },
  { id: "castle-03", title: "Castle", src: "maps/castle-03.png", markers: [], labels: [] },
  { id: "house-00", title: "House", src: "maps/house-00.png", markers: [], labels: [] },
  { id: "house-01", title: "House", src: "maps/house-01.png", markers: [], labels: [] },
  { id: "house-02", title: "House", src: "maps/house-02.png", markers: [], labels: [] },
  { id: "house-03", title: "House", src: "maps/house-03.png", markers: [], labels: [] },
  { id: "bar", title: "Bar", src: "maps/bar.png", markers: [], labels: [] },
  { id: "shop", title: "Shop", src: "maps/shop.png", markers: [], labels: [] },
  { id: "medal", title: "Mini Medal Swap Shop", src: "maps/medal.png", markers: [], labels: [] },
  { id: "arena", title: "Arena", src: "maps/arena.png", markers: [], labels: [] },
  { id: "farm", title: "Farm", src: "maps/farm.png", markers: [], labels: [] },
  { id: "safari", title: "Safari", src: "maps/safari.png", markers: [], labels: [] },
  { id: "wm002-field-00", title: "Soleil Sands", src: "maps/wm002-field-00.png", markers: [], labels: [] },
  { id: "wm002-field-01", title: "Tourbillon Seabed", src: "maps/wm002-field-01.png", markers: [], labels: [] },
  { id: "wm002-dungeon00-00", title: "The Sunken Ship, Lower Deck", src: "maps/wm002-dungeon00-00.png", markers: [], labels: [] },
  { id: "wm002-dungeon00-01", title: "The Sunken Ship, Upper Deck", src: "maps/wm002-dungeon00-01.png", markers: [], labels: [] },
  { id: "wm002-dungeon00-02", title: "The Sunken Ship, Hidden Grotto", src: "maps/wm002-dungeon00-02.png", markers: [], labels: [] },
  { id: "wm003-field-00", title: "Grave Grove, Shiden's Terraces, Memory Hall Gardens", src: "maps/wm003-field-00.png", markers: [], labels: [] },
  { id: "wm003-dungeon00-00", title: "Memory Hall, Level 1", src: "maps/wm003-dungeon00-00.png", markers: [], labels: [] },
  { id: "wm003-dungeon00-01", title: "Memory Hall, Basement", src: "maps/wm003-dungeon00-01.png", markers: [], labels: [] },
  { id: "wm003-dungeon00-02", title: "Memory Hall, Shrine", src: "maps/wm003-dungeon00-02.png", markers: [], labels: [] },
  { id: "wm004-field-00", title: "Jokull Glacier, Klakatorf Icefield, Mount Snorfjall", src: "maps/wm004-field-00.png", markers: [], labels: [] },
  { id: "wm004-dungeon00-00", title: "Doomboog, Level 1", src: "maps/wm004-dungeon00-00.png", markers: [], labels: [] },
  { id: "wm004-dungeon00-01", title: "Doomboog, Level 2", src: "maps/wm004-dungeon00-01.png", markers: [], labels: [] },
  { id: "wm004-dungeon00-02", title: "Doomboog, Level 3", src: "maps/wm004-dungeon00-02.png", markers: [], labels: [] },
  { id: "wm004-dungeon00-03", title: "Doomborg, Roof", src: "maps/wm004-dungeon00-03.png", markers: [], labels: [] },
  { id: "wm005-field-00", title: "The Growing Plains, Fruit Platteau, Lake Nectarine", src: "maps/wm005-field-00.png", markers: [], labels: [] },
  { id: "wm005-dungeon00-00", title: "Pineapple Palace, Lower Ring", src: "maps/wm005-dungeon00-00.png", markers: [], labels: [] },
  { id: "wm005-dungeon00-01", title: "Pineapple Palace, Upper Ring", src: "maps/wm005-dungeon00-01.png", markers: [], labels: [] },
  { id: "wm005-dungeon01-00", title: "The Cornucopion, Basement", src: "maps/wm005-dungeon01-00.png", markers: [], labels: [] },
  { id: "wm005-dungeon01-01", title: "The Cornucopion, Level 1", src: "maps/wm005-dungeon01-01.png", markers: [], labels: [] },
  { id: "wm005-dungeon01-02", title: "The Cornucopion, Level 2", src: "maps/wm005-dungeon01-02.png", markers: [], labels: [] },
  { id: "wm005-dungeon01-03", title: "The Cornucopion, Festival Hall", src: "maps/wm005-dungeon01-03.png", markers: [], labels: [] },
  { id: "wm006-field-00", title: "Lament's Roost, Entrance", src: "maps/wm006-field-00.png", markers: [], labels: [] },
  { id: "wm006-dungeon00-00", title: "Lament's Roost, Level 1", src: "maps/wm006-dungeon00-00.png", markers: [], labels: [] },
  { id: "wm006-dungeon00-01", title: "Lament's Roost, Level 2", src: "maps/wm006-dungeon00-01.png", markers: [], labels: [] },
  { id: "wm006-dungeon00-02", title: "Lament's Roost, Level 3", src: "maps/wm006-dungeon00-02.png", markers: [], labels: [] },
  { id: "wm006-dungeon00-03", title: "Lament's Roost, Level 4", src: "maps/wm006-dungeon00-03.png", markers: [], labels: [] },
  { id: "wm006-dungeon00-04", title: "Lament's Roost, Level 5", src: "maps/wm006-dungeon00-04.png", markers: [], labels: [] },
  { id: "wm006-dungeon00-05", title: "Lament's Roost, Level 6", src: "maps/wm006-dungeon00-05.png", markers: [], labels: [] },
  { id: "wm006-dungeon00-06", title: "Lament's Roost, Level 7", src: "maps/wm006-dungeon00-06.png", markers: [], labels: [] },
  { id: "wm006-dungeon00-07", title: "Lament's Roost, Level 8", src: "maps/wm006-dungeon00-07.png", markers: [], labels: [] },
  { id: "wm006-dungeon00-08", title: "Lament's Roost, Level 9", src: "maps/wm006-dungeon00-08.png", markers: [], labels: [] },
  { id: "wm006-dungeon00-09", title: "Lament's Roost, Level 10", src: "maps/wm006-dungeon00-09.png", markers: [], labels: [] },
  { id: "wm006-dungeon00-10", title: "Lament's Roost, Level 11", src: "maps/wm006-dungeon00-10.png", markers: [], labels: [] },
  { id: "wm006-dungeon00-11", title: "Lament's Roost, Level 12", src: "maps/wm006-dungeon00-11.png", markers: [], labels: [] },
  { id: "wm006-dungeon00-12", title: "Lament's Roost, Level 13", src: "maps/wm006-dungeon00-12.png", markers: [], labels: [] },
  { id: "wm006-dungeon00-13", title: "Lament's Roost, Level 14", src: "maps/wm006-dungeon00-13.png", markers: [], labels: [] },
  { id: "wm006-dungeon00-14", title: "Lament's Roost, Level 15", src: "maps/wm006-dungeon00-14.png", markers: [], labels: [] },
  { id: "wm006-dungeon00-15", title: "Lament's Roost, Lucifus's Nest", src: "maps/wm006-dungeon00-15.png", markers: [], labels: [] },
  { id: "wm101-dungeon00-00", title: "The Mega Mole Hole", src: "maps/wm101-dungeon00-00.png", markers: [], labels: [] },
  { id: "wm101-dungeon00-01", title: "The Mega Mole Hole", src: "maps/wm101-dungeon00-01.png", markers: [], labels: [] },
  { id: "wm101-dungeon00-02", title: "The Mega Mole Hole", src: "maps/wm101-dungeon00-02.png", markers: [], labels: [] },
  { id: "wm101-dungeon00-03", title: "The Mega Mole Hole", src: "maps/wm101-dungeon00-03.png", markers: [], labels: [] },
  { id: "wm101-dungeon00-04", title: "The Mega Mole Hole", src: "maps/wm101-dungeon00-04.png", markers: [], labels: [] },
  { id: "wm101-dungeon00-05", title: "The Mega Mole Hole", src: "maps/wm101-dungeon00-05.png", markers: [], labels: [] },
  { id: "wm101-dungeon00-06", title: "The Mega Mole Hole", src: "maps/wm101-dungeon00-06.png", markers: [], labels: [] },
  { id: "wm101-dungeon00-07", title: "The Mega Mole Hole", src: "maps/wm101-dungeon00-07.png", markers: [], labels: [] },
  { id: "wm101-dungeon00-08", title: "The Mega Mole Hole", src: "maps/wm101-dungeon00-08.png", markers: [], labels: [] },
  { id: "wm101-dungeon00-09", title: "The Mega Mole Hole", src: "maps/wm101-dungeon00-09.png", markers: [], labels: [] },
  { id: "wm101-dungeon00-10", title: "The Mega Mole Hole", src: "maps/wm101-dungeon00-10.png", markers: [], labels: [] },
  { id: "wm101-dungeon00-11", title: "The Mega Mole Hole", src: "maps/wm101-dungeon00-11.png", markers: [], labels: [] },
  { id: "wm101-dungeon00-12", title: "The Mega Mole Hole", src: "maps/wm101-dungeon00-12.png", markers: [], labels: [] },
  { id: "wm101-dungeon00-13", title: "The Mega Mole Hole", src: "maps/wm101-dungeon00-13.png", markers: [], labels: [] },
  { id: "wm101-dungeon00-15", title: "The Mega Mole Hole", src: "maps/wm101-dungeon00-15.png", markers: [], labels: [] },
];

export const GAME_MAPS: GameMap[] = GAME_MAP_LIST.map((map) => {
  const extra = EXTRA_MARKERS.get(map.id);
  return extra ? { ...map, markers: [...map.markers, ...extra] } : map;
});

/** Campaign area name to the map that opens from the timeline. Add new zones here. */
const AREA_MAP: Record<string, string> = {
  "The Parchland": "field",
  "Witherwood Plains": "field",
  "The Sogswamp": "field",
  "The Spelunk": "spelunk",
  "Shrine of Serenity, Interior": "shrine-1",
  "Shrine of Serenity, the Place of Peace": "shrine-2",
  "Shrine of Serenity, the Avian Haven": "shrine-3",
  "Boughborough": "town",
  "Witherwood Castle": "castle-01",
  "The Petal Portals": "castle-02",
  "The Starry Shrine": "castle-02",
  "Throne Hall": "castle-03",
  "Tavern": "bar",
  "Item Shop": "shop",
  "Mini Medal Swap Shop": "medal",
  "Battle Arena Lobby": "arena",
  "Paddock": "farm",
  "The Scout Run": "safari",
  "Soleil Sands": "wm002-field-00",
  "Tourbillon Seabed": "wm002-field-01",
  "The Sunken Ship, Lower Deck": "wm002-dungeon00-00",
  "The Sunken Ship, Upper Deck": "wm002-dungeon00-01",
  "The Sunken Ship, Hidden Grotto": "wm002-dungeon00-02",
  "Grave Grove": "wm003-field-00",
  "Shiden's Terraces": "wm003-field-00",
  "Memory Hall Gardens": "wm003-field-00",
  "Memory Hall, Level 1": "wm003-dungeon00-00",
  "Memory Hall, Basement": "wm003-dungeon00-01",
  "Memory Hall, Shrine": "wm003-dungeon00-02",
  "Jokull Glacier": "wm004-field-00",
  "Klakatorf Icefield": "wm004-field-00",
  "Mount Snorfjall": "wm004-field-00",
  "Doomboog, Level 1": "wm004-dungeon00-00",
  "Doomboog, Level 2": "wm004-dungeon00-01",
  "Doomboog, Level 3": "wm004-dungeon00-02",
  "Doomborg, Roof": "wm004-dungeon00-03",
  "The Growing Plains": "wm005-field-00",
  "Fruit Platteau": "wm005-field-00",
  "Lake Nectarine": "wm005-field-00",
  "Pineapple Palace, Lower Ring": "wm005-dungeon00-00",
  "Pineapple Palace, Upper Ring": "wm005-dungeon00-01",
  "The Cornucopion, Basement": "wm005-dungeon01-00",
  "The Cornucopion, Level 1": "wm005-dungeon01-01",
  "The Cornucopion, Level 2": "wm005-dungeon01-02",
  "The Cornucopion, Festival Hall": "wm005-dungeon01-03",
  "Lament's Roost, Entrance": "wm006-field-00",
  "Lament's Roost, Level 1": "wm006-dungeon00-00",
  "Lament's Roost, Level 2": "wm006-dungeon00-01",
  "Lament's Roost, Level 3": "wm006-dungeon00-02",
  "Lament's Roost, Level 4": "wm006-dungeon00-03",
  "Lament's Roost, Level 5": "wm006-dungeon00-04",
  "Lament's Roost, Level 6": "wm006-dungeon00-05",
  "Lament's Roost, Level 7": "wm006-dungeon00-06",
  "Lament's Roost, Level 8": "wm006-dungeon00-07",
  "Lament's Roost, Level 9": "wm006-dungeon00-08",
  "Lament's Roost, Level 10": "wm006-dungeon00-09",
  "Lament's Roost, Level 11": "wm006-dungeon00-10",
  "Lament's Roost, Level 12": "wm006-dungeon00-11",
  "Lament's Roost, Level 13": "wm006-dungeon00-12",
  "Lament's Roost, Level 14": "wm006-dungeon00-13",
  "Lament's Roost, Level 15": "wm006-dungeon00-14",
  "Lament's Roost, Lucifus's Nest": "wm006-dungeon00-15",
  "The Mega Mole Hole": "wm101-dungeon00-00",
};

export function mapForArea(area: string): string | null {
  return AREA_MAP[area] ?? null;
}

export function mapById(id: string): GameMap | null {
  return GAME_MAPS.find((map) => map.id === id) ?? null;
}
