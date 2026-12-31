import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import pvpData from "@/data/dqm4/PvpTeams.json";
import { FAMILY_META, FamilyIcon } from "@/components/family-icon";
import { LineageTree, type Lineage } from "@/components/lineage-tree";
import { MonsterName } from "@/components/monster-name";
import { MonsterSprite } from "@/components/monster-sprite";
import { PvpNav } from "@/components/pvp-nav";
import { RankBadge } from "@/components/rank-badge";
import { SiteFooter } from "@/components/site-footer";
import { SynthlineWordmark } from "@/components/synthline-wordmark";
import { ACCESSORIES, CRAFT_TRAITS, type AccessoryGrade } from "@/lib/accessories";
import { monsterLabel } from "@/lib/monster-label";
import { FAMILY_ORDER, MONSTERS, SKILL_LIST, monster, type Family } from "@/lib/monsters";
import { PERSONALITIES, PERSONALITY_STATS } from "@/lib/personalities";
import {
  BUILD_SPECIES,
  LINEAGE_PRESETS,
  LINEAGE_STATS,
  memberKey,
  newMember,
  parseKey,
  plusCap,
  presetTree,
  talentMax,
  treeFor,
  treeFromString,
  treeLineage,
  treeToString,
  type BuildMember,
  type BuildTree,
  type LineagePreset,
} from "@/lib/pvp-build";
import { cn } from "@/lib/utils";
import type { Bank, BankResult, BankTeam, TeamAi } from "@/sim/pool";
import { calibrate } from "@/sim/calibration";
import { SIM_NOTES, SIM_VERSION } from "@/sim/version";

/** The simulator, loaded when the page opens so the engine stays out of the page's own chunk. */
type PoolModule = typeof import("@/sim/pool");

// ---------------------------------------------------------------------------------------------
// URL state

/** One monster in the URL: its build key, family tree, battle strategy, and move settings kept from a loaded team. */
/** l: 1 when the key's lineage is the one seen on a loaded team, which no family tree gives exactly. */
type Entry = { k: string; t?: string; s?: number; m?: Record<string, number>; l?: number };
type TestSearch = { b?: Entry[]; seeds?: number };

const SEED_OPTIONS = [2, 4, 8] as const;

export const Route = createFileRoute("/pvp-test")({
  head: () => ({ meta: [{ title: "Test a PvP team · Synthline" }] }),
  validateSearch: (search: Record<string, unknown>): TestSearch => {
    const out: TestSearch = {};
    if (Array.isArray(search.b)) {
      const b: Entry[] = [];
      for (const raw of search.b.slice(0, 4)) {
        if (!raw || typeof raw !== "object") continue;
        const r = raw as Record<string, unknown>;
        if (typeof r.k !== "string") continue;
        const entry: Entry = { k: r.k };
        if (typeof r.t === "string") entry.t = r.t;
        if (r.l === 1) entry.l = 1;
        const s = Number(r.s);
        if (Number.isInteger(s) && s >= 0 && s <= 4) entry.s = s;
        if (r.m && typeof r.m === "object" && !Array.isArray(r.m)) {
          const m: Record<string, number> = {};
          for (const [move, tier] of Object.entries(r.m as Record<string, unknown>)) if (typeof tier === "number") m[move] = tier;
          if (Object.keys(m).length) entry.m = m;
        }
        b.push(entry);
      }
      if (b.length) out.b = b;
    }
    const seeds = Number(search.seeds);
    if ((SEED_OPTIONS as readonly number[]).includes(seeds)) out.seeds = seeds;
    return out;
  },
  component: PvpTest,
});

/** A builder slot: the member, its family tree, its battle strategy, and any move settings. */
/** seen: a loaded team's lineage that no family tree gives exactly; it stands until the tree is edited. */
type Draft = { member: BuildMember; tree: BuildTree; strategy: number; moves?: Record<string, number>; seen?: number[] };

const draftLineage = (draft: Draft) => draft.seen ?? treeLineage(draft.tree);

function toDraft(entry: Entry): Draft | null {
  const parsed = parseKey(entry.k);
  if (!parsed) return null;
  const tree = treeFromString(entry.t) ?? (parsed.lineage ? treeFor(parsed.lineage) : presetTree("balanced"));
  const seen = entry.l === 1 && parsed.lineage ? parsed.lineage.map((v) => Math.max(0, Math.min(10, v))) : undefined;
  return { member: parsed.member, tree, strategy: entry.s ?? 0, moves: entry.m, seen };
}

function toEntry(draft: Draft): Entry {
  const entry: Entry = { k: memberKey(draft.member, draftLineage(draft)), t: treeToString(draft.tree) };
  if (draft.seen) entry.l = 1;
  if (draft.strategy) entry.s = draft.strategy;
  if (draft.moves && Object.keys(draft.moves).length) entry.m = draft.moves;
  return entry;
}

// ---------------------------------------------------------------------------------------------
// Shared bits

type PvpListTeam = { ours: boolean; simple: number; weighted: number; recent: number };
const PVP = pvpData as unknown as { list: PvpListTeam[]; recentMatches: number };

/** The game's battle strategies, by the simulator's index. */
const STRATEGIES = [
  { value: 0, label: "Show No Mercy" },
  { value: 1, label: "Mix It Up" },
  { value: 2, label: "Support Me" },
  { value: 3, label: "Focus on Healing" },
  { value: 4, label: "Don't Use Skills" },
] as const;

const num = (value: number | null | undefined) => (value == null ? "—" : value.toLocaleString("en-US"));
const pct = (value: number) => `${Math.round(value * 100)}%`;
const LINK = "underline decoration-gold decoration-2 underline-offset-2 hover:decoration-chrome";
const FIELD =
  "w-full rounded-lg border-2 border-gold/60 bg-parchment px-2 py-1 text-sm font-bold text-chrome focus:border-chrome focus:outline-none";
const LABEL = "font-display text-[11px] font-extrabold tracking-widest text-muted";

const FAMILY_COLOR: { [family: string]: string } = {
  slime: "#2f9e6a",
  dragon: "#c94b3c",
  nature: "#5a9c32",
  beast: "#c4842a",
  material: "#6a7b8c",
  demon: "#8b4cb0",
  undead: "#4a8a8a",
  boss: "#6a4218",
};
const familyColor = (family: string) => FAMILY_COLOR[family] ?? FAMILY_COLOR.boss;

const slotsOf = (drafts: Draft[]) => drafts.reduce((n, d) => n + (d.member.size === "L" ? 2 : 1), 0);

function personalityChanges(name: string) {
  const p = PERSONALITIES.find((x) => x.name === name);
  if (!p) return "";
  return PERSONALITY_STATS.filter((s) => p[s.key] !== 0)
    .sort((a, b) => p[b.key] - p[a.key])
    .map((s) => `${s.label} ${p[s.key] > 0 ? "+" : "−"}${Math.abs(p[s.key])}`)
    .join(", ");
}

function Tile({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div className="rounded-xl border-2 border-gold/40 bg-chrome-hi/60 px-3 py-2.5">
      <p className="font-display text-xl font-extrabold leading-tight text-gold md:text-2xl">{value}</p>
      <p className="mt-0.5 text-xs font-bold text-parchment/80">{label}</p>
    </div>
  );
}

function RateBar({ rate, label, className }: { rate: number; label?: string; className?: string }) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-parchment-deep">
        <div className="absolute inset-y-0 left-0 bg-focus" style={{ width: `${rate * 100}%` }} />
      </div>
      <span className="w-12 shrink-0 text-right font-display text-xs font-extrabold tabular-nums">
        {pct(rate)}
        {label ? <span className="font-bold text-muted"> {label}</span> : null}
      </span>
    </div>
  );
}

/** A segmented control. */
function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { key: T; label: string }[];
  onChange: (key: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      <span className="font-display text-xs font-extrabold tracking-widest text-muted">{label.toUpperCase()}</span>
      {options.map((o) => (
        <button
          key={String(o.key)}
          type="button"
          aria-pressed={value === o.key}
          onClick={() => onChange(o.key)}
          className={cn(
            "rounded-lg border-2 px-3 py-1 font-display text-sm font-extrabold",
            value === o.key ? "border-chrome bg-chrome text-gold" : "border-gold bg-parchment text-chrome hover:bg-parchment-deep",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

type PickOption = { value: string; label: string; hint?: string; disabled?: boolean; search?: string };

/** A searchable picker: type to filter, click or Enter to choose. */
function SearchPick({
  value,
  options,
  onChange,
  placeholder,
  label,
  render,
  allowEmpty,
}: {
  value: string;
  options: PickOption[];
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  render?: (option: PickOption) => React.ReactNode;
  allowEmpty?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const current = options.find((o) => o.value === value);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? options.filter((o) => (o.search ?? o.label).toLowerCase().includes(q)) : options;
    return list.slice(0, 60);
  }, [options, query]);
  const choose = (v: string) => {
    onChange(v);
    setOpen(false);
    setQuery("");
  };
  return (
    <div className="relative">
      <input
        aria-label={label}
        className={FIELD}
        placeholder={placeholder}
        value={open ? query : (current?.label ?? "")}
        onFocus={() => {
          setOpen(true);
          setQuery("");
        }}
        onBlur={() => setOpen(false)}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            const first = shown.find((o) => !o.disabled);
            if (first) choose(first.value);
            (e.target as HTMLInputElement).blur();
          } else if (e.key === "Escape") (e.target as HTMLInputElement).blur();
        }}
      />
      {open ? (
        <ul className="absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-lg border-2 border-chrome bg-parchment p-1 text-sm shadow-lg">
          {allowEmpty ? (
            <li>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose("")}
                className="w-full rounded px-2 py-1 text-left font-bold text-muted hover:bg-parchment-deep"
              >
                None
              </button>
            </li>
          ) : null}
          {shown.map((o) => (
            <li key={o.value}>
              <button
                type="button"
                disabled={o.disabled}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(o.value)}
                className={cn(
                  "flex w-full items-center gap-2 rounded px-2 py-1 text-left font-bold hover:bg-parchment-deep disabled:opacity-40",
                  o.value === value && "bg-parchment-deep",
                )}
              >
                {render ? render(o) : <span className="min-w-0 flex-1 truncate">{o.label}</span>}
                {o.hint ? <span className="shrink-0 text-[11px] text-muted">{o.hint}</span> : null}
              </button>
            </li>
          ))}
          {shown.length === 0 ? <li className="px-2 py-1 text-muted">No match.</li> : null}
        </ul>
      ) : null}
    </div>
  );
}

const SPECIES_OPTIONS: PickOption[] = BUILD_SPECIES.map((m) => ({
  value: m.id,
  label: monsterLabel(m.id),
  hint: `${m.rank} · ${FAMILY_META[m.family].label}`,
  search: `${monsterLabel(m.id)} ${m.japanese ?? ""}`,
}));

function SpeciesOption({ option }: { option: PickOption }) {
  const m = MONSTERS[option.value];
  return (
    <>
      <MonsterSprite id={m.id} family={m.family} size={24} alt="" />
      <span className="min-w-0 flex-1 truncate">
        <MonsterName id={m.id} />
      </span>
    </>
  );
}

const TALENT_OPTIONS: PickOption[] = SKILL_LIST.map((s) => ({
  value: s.key,
  label: s.name ?? s.key,
  hint: `${talentMax(s.key)} pts`,
  search: `${s.name ?? ""} ${s.key}`,
}));

const GRADES: AccessoryGrade[] = ["Crown", "Necklace", "Ring"];
const TRAITS_BY_NAME = [...CRAFT_TRAITS].sort((a, b) => a.name.localeCompare(b.name));

// ---------------------------------------------------------------------------------------------
// Lineage editor

const familyLabel = (family: Family) => FAMILY_META[family].label;

function asLineage(draft: Draft): Lineage {
  const v = draftLineage(draft);
  const node = (t: BuildTree[number]) => ({ family: familyLabel(t.family), id: t.id });
  return {
    target: "",
    values: { hp: v[0], mp: v[1], attack: v[2], defence: v[3], agility: v[4], wisdom: v[5] },
    family: familyLabel(monster(draft.member.id).family),
    tree: { parents: draft.tree.slice(0, 2).map(node), grandparents: draft.tree.slice(2, 6).map(node) },
  };
}

const sameFamilies = (a: BuildTree, b: BuildTree) => a.every((t, i) => t.family === b[i].family);

function TreeSlotEditor({ slot, label, onChange }: { slot: BuildTree[number]; label: string; onChange: (slot: BuildTree[number]) => void }) {
  const species = useMemo(() => BUILD_SPECIES.filter((m) => m.family === slot.family), [slot.family]);
  return (
    <div className="flex min-w-0 flex-col items-center gap-1 rounded-lg bg-parchment-deep/60 p-1.5">
      <span className="text-[10px] font-extrabold text-muted">{label}</span>
      {slot.id ? (
        <span className="inline-grid size-7 place-items-center overflow-hidden rounded-md bg-parchment ring-1 ring-gold/60">
          <MonsterSprite id={slot.id} family={slot.family} size={26} alt="" />
        </span>
      ) : (
        <FamilyIcon family={slot.family} size="md" />
      )}
      <select
        aria-label={`${label} family`}
        className="w-full rounded border border-gold/60 bg-parchment px-0.5 text-[11px] font-bold"
        value={slot.family}
        onChange={(e) => onChange({ family: e.target.value as Family })}
      >
        {FAMILY_ORDER.map((f) => (
          <option key={f} value={f}>
            {familyLabel(f)}
          </option>
        ))}
      </select>
      <select
        aria-label={`${label} species`}
        className="w-full rounded border border-gold/60 bg-parchment px-0.5 text-[11px] font-bold"
        value={slot.id ?? ""}
        onChange={(e) => onChange(e.target.value ? { family: slot.family, id: e.target.value } : { family: slot.family })}
      >
        <option value="">{`any ${familyLabel(slot.family)}`}</option>
        {species.map((m) => (
          <option key={m.id} value={m.id}>
            {monsterLabel(m.id)}
          </option>
        ))}
      </select>
    </div>
  );
}

function LineageEditor({ draft, onChange }: { draft: Draft; onChange: (tree: BuildTree) => void }) {
  const [open, setOpen] = useState(false);
  const values = draftLineage(draft);
  const m = monster(draft.member.id);
  const active = LINEAGE_PRESETS.find((p) => sameFamilies(presetTree(p.key), draft.tree))?.key;
  const set = (i: number, slot: BuildTree[number]) => onChange(draft.tree.map((t, j) => (j === i ? slot : t)));
  const applyPreset = (key: LineagePreset) =>
    // Keep a picked species where its family stays the same.
    onChange(presetTree(key).map((t, i) => (draft.tree[i].family === t.family ? draft.tree[i] : t)));
  return (
    <div className="mt-2 rounded-lg border border-gold/40 bg-parchment/60 p-2">
      <div className="flex flex-wrap items-center gap-1">
        <span className={LABEL}>LINEAGE</span>
        {LINEAGE_PRESETS.map((p) => (
          <button
            key={p.key}
            type="button"
            aria-pressed={active === p.key}
            onClick={() => applyPreset(p.key)}
            className={cn(
              "rounded border px-1.5 py-0.5 font-display text-[11px] font-extrabold",
              active === p.key ? "border-chrome bg-chrome text-gold" : "border-gold/70 bg-parchment hover:bg-parchment-deep",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="mt-1 flex flex-wrap items-end gap-3">
        <div className="text-xs">
          <LineageTree lineage={asLineage(draft)} member={m} />
        </div>
        <div className="mb-1 grid grid-cols-6 gap-1 text-center text-[11px] font-bold">
          {LINEAGE_STATS.map((s, i) => (
            <span key={s.key} className="rounded bg-parchment-deep px-1">
              <span className="block text-muted">{s.label}</span>
              <span className={cn("font-display text-sm font-extrabold tabular-nums", values[i] >= 10 && "text-rank")}>{values[i]}</span>
            </span>
          ))}
        </div>
      </div>
      {draft.seen ? (
        <p className="mt-1 text-[11px] leading-snug text-muted">
          This is the lineage seen on the team it was loaded from. No family tree gives exactly these values, so the tree shows
          the closest one. Pick a preset or edit the tree to use the tree&apos;s values instead.
        </p>
      ) : null}
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className={cn("mt-1 text-xs font-bold", LINK)}>
        {open ? "Hide the family tree" : "Edit the family tree"}
      </button>
      {open ? (
        <div className="mt-1.5">
          <div className="grid grid-cols-2 gap-1.5">
            {draft.tree.slice(0, 2).map((slot, i) => (
              <TreeSlotEditor key={i} slot={slot} label={`Parent ${i + 1}`} onChange={(s) => set(i, s)} />
            ))}
          </div>
          <div className="mt-1.5 grid grid-cols-4 gap-1.5">
            {draft.tree.slice(2).map((slot, i) => (
              <TreeSlotEditor
                key={i}
                slot={slot}
                label={`Grandparent ${i + 1}`}
                onChange={(s) => set(i + 2, s)}
              />
            ))}
          </div>
          <p className="mt-1 text-[11px] leading-snug text-muted">
            Each stat gets 2 for each parent whose family raises it, 1 for each grandparent, and 2 more when the four
            grandparents are all from different families, up to 10. Grandparents 1 and 2 are parent 1&apos;s parents. This page
            doesn&apos;t check that the tree can be bred.
          </p>
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Member card

function MemberCard({
  draft,
  index,
  takenIds,
  slotsFree,
  error,
  onChange,
  onRemove,
}: {
  draft: Draft;
  index: number;
  takenIds: Set<string>;
  slotsFree: number;
  error: string | null;
  onChange: (draft: Draft) => void;
  onRemove: () => void;
}) {
  const { member } = draft;
  const m = monster(member.id);
  const cap = plusCap(member.id);
  const setMember = (patch: Partial<BuildMember>) => onChange({ ...draft, member: { ...member, ...patch } });
  const speciesOptions = useMemo(
    () => SPECIES_OPTIONS.map((o) => ({ ...o, disabled: o.value !== member.id && takenIds.has(o.value) })),
    [takenIds, member.id],
  );
  const talentOptions = (slot: number) =>
    TALENT_OPTIONS.map((o) => ({
      ...o,
      hint: o.value === m.skill ? `innate · ${o.hint}` : o.hint,
      disabled: member.talents.some((t, j) => j !== slot && t === o.value),
    }));
  const canLarge = member.size === "L" || slotsFree >= 1;
  return (
    <li className="rounded-2xl border-2 border-gold/50 bg-parchment-deep/30 p-3" style={{ borderLeftColor: familyColor(m.family), borderLeftWidth: 6 }}>
      <div className="flex items-start gap-2">
        <MonsterSprite id={m.id} family={m.family} size={52} alt="" />
        <div className="min-w-0 flex-1">
          <p className="font-display text-xs font-extrabold tracking-widest text-muted">{`MONSTER ${index + 1}`}</p>
          <Link to="/monster" search={{ monster: m.id }} className="font-display text-lg font-extrabold leading-tight hover:underline">
            <MonsterName id={m.id} />
          </Link>
          <p className="mt-0.5 flex items-center gap-1.5">
            <FamilyIcon family={m.family} size="sm" />
            <RankBadge rank={m.rank} />
          </p>
        </div>
        <div role="group" aria-label="Size" className="flex overflow-hidden rounded-lg border-2 border-gold">
          {(["S", "L"] as const).map((size) => (
            <button
              key={size}
              type="button"
              aria-pressed={member.size === size}
              disabled={size === "L" && !canLarge}
              title={size === "L" ? (canLarge ? "Large: takes 2 of the 4 slots" : "No room for a large monster") : "Small: takes 1 slot"}
              onClick={() => setMember({ size })}
              className={cn(
                "px-2 py-0.5 font-display text-xs font-extrabold disabled:opacity-40",
                member.size === size ? "bg-chrome text-gold" : "bg-parchment hover:bg-parchment-deep",
              )}
            >
              {size === "S" ? "Small" : "Large"}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${m.name}`}
          className="rounded-lg border-2 border-gold px-2 py-0.5 font-display text-xs font-extrabold hover:bg-parchment-deep"
        >
          ✕
        </button>
      </div>

      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <label className="sm:col-span-2">
          <span className={LABEL}>SPECIES</span>
          <SearchPick
            label="Species"
            placeholder="Search monsters"
            value={member.id}
            options={speciesOptions}
            render={(o) => <SpeciesOption option={o} />}
            onChange={(id) => {
              if (!id || id === member.id) return;
              const fresh = newMember(id);
              const size = fresh.size === "L" && slotsFree + (member.size === "L" ? 1 : 0) < 1 ? "S" : fresh.size;
              onChange({
                ...draft,
                moves: undefined,
                member: { ...fresh, size, crown: member.crown, traits: member.traits, personality: member.personality },
              });
            }}
          />
        </label>
        {member.talents.map((talent, slot) => (
          <label key={slot} className={slot === 0 ? "sm:col-span-2" : undefined}>
            <span className={LABEL}>{`TALENT ${slot + 1}`}</span>
            <SearchPick
              label={`Talent ${slot + 1}`}
              placeholder="Search talents"
              value={talent}
              allowEmpty
              options={talentOptions(slot)}
              onChange={(key) => {
                const talents = [...member.talents] as BuildMember["talents"];
                talents[slot] = key;
                setMember({ talents });
              }}
            />
          </label>
        ))}
        <label>
          <span className={LABEL}>PERSONALITY</span>
          <select className={FIELD} value={member.personality} onChange={(e) => setMember({ personality: e.target.value })}>
            {PERSONALITIES.map((p) => (
              <option key={p.key} value={p.name}>
                {p.name}
                {personalityChanges(p.name) ? ` (${personalityChanges(p.name)})` : ""}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className={LABEL}>{`PLUS (0–${cap})`}</span>
          <input
            type="number"
            min={0}
            max={cap}
            className={FIELD}
            value={member.plus}
            onChange={(e) => {
              const v = Math.round(Number(e.target.value));
              setMember({ plus: Number.isFinite(v) ? Math.max(0, Math.min(cap, v)) : 0 });
            }}
          />
        </label>
        <label className="sm:col-span-2">
          <span className={LABEL}>ACCESSORY</span>
          <select className={FIELD} value={member.crown} onChange={(e) => setMember({ crown: e.target.value })}>
            <option value="">None</option>
            {GRADES.map((grade) => (
              <optgroup key={grade} label={`${grade}s`}>
                {ACCESSORIES.filter((a) => a.grade === grade).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        {[0, 1].map((slot) => (
          <label key={slot}>
            <span className={LABEL}>{`WORKSHOP TRAIT ${slot + 1}`}</span>
            <select
              className={FIELD}
              value={member.traits[slot] ?? ""}
              onChange={(e) => {
                const traits = [member.traits[0] ?? "", member.traits[1] ?? ""];
                traits[slot] = e.target.value;
                setMember({ traits: traits.filter(Boolean) });
              }}
            >
              <option value="">None</option>
              {TRAITS_BY_NAME.map((t) => (
                <option key={t.key} value={t.key} disabled={member.traits[1 - slot] === t.key}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label>
          <span className={LABEL}>STRATEGY</span>
          <select className={FIELD} value={draft.strategy} onChange={(e) => onChange({ ...draft, strategy: Number(e.target.value) })}>
            {STRATEGIES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 self-end pb-1 text-xs font-bold">
          <input
            type="checkbox"
            checked={member.variant === "selfless"}
            onChange={(e) => setMember({ variant: e.target.checked ? "selfless" : "" })}
          />
          Only casts Selflessness
        </label>
      </div>
      {draft.moves ? (
        <p className="mt-1.5 text-[11px] font-bold text-muted">
          Uses the move preferences of the team it was loaded from.{" "}
          <button type="button" className={LINK} onClick={() => onChange({ ...draft, moves: undefined })}>
            Clear them
          </button>
        </p>
      ) : null}
      <LineageEditor draft={draft} onChange={(tree) => onChange({ ...draft, tree, seen: undefined })} />
      {error ? <p className="mt-1.5 rounded bg-red-700 px-2 py-1 text-xs font-bold text-parchment">{error}</p> : null}
    </li>
  );
}

// ---------------------------------------------------------------------------------------------
// Results

type Done = { rows: BankResult[]; seeds: number; signature: string };

const teamIds = (team: BankTeam) =>
  team.team.map((k) => {
    const [id, size] = k.split("|");
    return { id, size };
  });

function OpponentSprites({ team }: { team: BankTeam }) {
  return (
    <span className="flex shrink-0 -space-x-1">
      {teamIds(team).map(({ id }, i) => {
        const m = MONSTERS[id];
        return m ? (
          <span key={i} title={monsterLabel(id)} className="inline-grid size-8 place-items-center overflow-hidden rounded-md bg-parchment ring-1 ring-gold/60">
            <MonsterSprite id={id} family={m.family} size={30} alt="" />
          </span>
        ) : null;
      })}
    </span>
  );
}

function OpponentName({ team }: { team: BankTeam }) {
  if (team.ours) return <>{team.name}</>;
  return (
    <>
      {teamIds(team).map(({ id, size }, i) => (
        <span key={i}>
          {i ? " + " : ""}
          {MONSTERS[id] ? <MonsterName id={id} /> : id}
          {size === "L" ? <span className="text-[10px] text-muted"> (L)</span> : null}
        </span>
      ))}
    </>
  );
}

function placeAmong(score: number, pick: (t: PvpListTeam) => number) {
  return 1 + PVP.list.filter((t) => pick(t) > score).length;
}

function Results({ bank, done, stale }: { bank: Bank; done: Done; stale: boolean }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "losses" | "wins">("all");
  const [limit, setLimit] = useState(50);
  const rows = useMemo(
    () =>
      done.rows
        .map((r) => ({ ...r, team: bank.teams[r.index], rate: r.battles ? calibrate(r.wins / r.battles) : 0 }))
        .filter((r) => r.team)
        .sort((a, b) => a.rate - b.rate || b.team.seen - a.team.seen),
    [bank, done],
  );
  const score = (weight: (t: BankTeam) => number) => {
    let sum = 0;
    let w = 0;
    for (const r of rows) {
      const x = weight(r.team);
      sum += x * r.rate;
      w += x;
    }
    return w ? sum / w : null;
  };
  const simple = score(() => 1) ?? 0;
  const weighted = score((t) => (t.ours ? 10 : Math.max(1, t.seen))) ?? 0;
  const recent = score((t) => (t.ours ? 10 : t.recentSeen));
  const battles = rows.reduce((n, r) => n + r.battles, 0);
  const q = query.trim().toLowerCase();
  const shown = rows.filter(
    (r) =>
      (filter === "all" || (filter === "losses" ? r.rate < 0.5 : r.rate >= 0.5)) &&
      (!q || r.team.name.toLowerCase().includes(q) || teamIds(r.team).some(({ id }) => monsterLabel(id).toLowerCase().includes(q))),
  );
  const losing = rows.filter((r) => r.rate < 0.5).length;
  const total = PVP.list.length;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-2xl font-extrabold">Results</h2>
      {stale ? (
        <p className="rounded-lg bg-parchment-deep px-3 py-2 text-sm font-bold">
          The team has changed since this run. Run it again to see the new team&apos;s results.
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-chrome p-3 sm:grid-cols-4">
        <Tile value={pct(weighted)} label={`weighted win rate · would place #${placeAmong(weighted, (t) => t.weighted)} of ${total} top teams`} />
        <Tile value={pct(simple)} label={`simple win rate · would place #${placeAmong(simple, (t) => t.simple)} of ${total}`} />
        <Tile
          value={recent == null ? "—" : pct(recent)}
          label={recent == null ? "recent: no recent matches" : `recent win rate · would place #${placeAmong(recent, (t) => t.recent)} of ${total}`}
        />
        <Tile value={`${num(rows.length - losing)} / ${num(rows.length)}`} label={`teams beaten more often than not · ${num(battles)} battles`} />
      </div>
      <p className="text-xs leading-relaxed">
        <b className="font-extrabold">Simple</b> counts every team once. <b className="font-extrabold">Weighted</b> counts each team by
        how often it was met in ranked matches, and Synthline&apos;s own team as 10. <b className="font-extrabold">Recent</b> weights by
        the latest {num(PVP.recentMatches)} matches only. The places compare with the{" "}
        <Link to="/pvp-sim" className={LINK}>
          Top teams
        </Link>{" "}
        list, where every team played every other.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <input
          aria-label="Search opponents"
          className={cn(FIELD, "w-64")}
          placeholder="Search opponents"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(50);
          }}
        />
        <Choice
          label="Show"
          value={filter}
          onChange={(f) => {
            setFilter(f);
            setLimit(50);
          }}
          options={[
            { key: "all", label: `All ${rows.length}` },
            { key: "losses", label: `Losing ${losing}` },
            { key: "wins", label: `Winning ${rows.length - losing}` },
          ]}
        />
      </div>

      <ol className="flex flex-col gap-1.5">
        {shown.slice(0, limit).map((r) => (
          <li
            key={r.index}
            className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1 rounded-xl border-2 border-gold/40 bg-parchment-deep/30 px-2.5 py-2 md:grid-cols-[auto_1fr_12rem_auto]"
          >
            <OpponentSprites team={r.team} />
            <div className="min-w-0 text-sm">
              <p className="font-display font-extrabold leading-tight">
                <OpponentName team={r.team} />
              </p>
              <p className="text-[11px] font-bold text-muted">
                {r.team.ours ? "Synthline's own team" : `Seen ${num(r.team.seen)} ${r.team.seen === 1 ? "time" : "times"}`}
                {!r.team.ours && r.team.recentSeen ? `, ${num(r.team.recentSeen)} recently` : ""}
                {` · won ${r.wins} of ${r.battles}`}
              </p>
            </div>
            <RateBar rate={r.rate} className="col-span-2 md:col-span-1" />
            <span className="col-span-2 flex gap-2 text-[11px] font-bold md:col-span-1">
              {r.team.key ? (
                <>
                  <Link to="/pvp-seen" search={{ team: r.team.key }} className={LINK}>
                    Seen
                  </Link>
                  <Link to="/pvp-data" search={{ team: r.team.key }} className={LINK}>
                    Battles
                  </Link>
                </>
              ) : (
                <Link to="/pvp-sim" className={LINK}>
                  Top teams
                </Link>
              )}
            </span>
          </li>
        ))}
      </ol>
      {shown.length > limit ? (
        <button
          type="button"
          onClick={() => setLimit((n) => n + 50)}
          className="self-start rounded-lg border-2 border-gold bg-parchment px-3 py-1.5 font-display text-sm font-extrabold hover:bg-parchment-deep"
        >
          {`Show more (${num(shown.length - limit)} left)`}
        </button>
      ) : null}
      {shown.length === 0 ? <p className="text-sm text-muted">No opponent matches.</p> : null}
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// Page

function PvpTest() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/pvp-test" });
  const seeds = search.seeds ?? 4;
  const drafts = useMemo(() => (search.b ?? []).map(toDraft).filter((d): d is Draft => d != null), [search.b]);
  const setDrafts = (next: Draft[]) =>
    void navigate({ search: (prev) => ({ ...prev, b: next.length ? next.map(toEntry) : undefined }), replace: true, resetScroll: false });
  const setSeeds = (n: number) => void navigate({ search: (prev) => ({ ...prev, seeds: n === 4 ? undefined : n }), replace: true, resetScroll: false });

  const [sim, setSim] = useState<{ pool: PoolModule; bank: Bank } | null>(null);
  const [bankError, setBankError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    let loaded: PoolModule | null = null;
    import("@/sim/pool")
      .then(async (pool) => {
        loaded = pool;
        const bank = await pool.loadBank();
        if (live) setSim({ pool, bank });
      })
      .catch((e: unknown) => live && setBankError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
      loaded?.disposePool();
    };
  }, []);
  const bank = sim?.bank ?? null;

  const keys = drafts.map((d) => memberKey(d.member, draftLineage(d)));
  const ai = useMemo((): TeamAi => {
    const tiers: TeamAi["tiers"] = {};
    const strategy: TeamAi["strategy"] = {};
    drafts.forEach((d, i) => {
      strategy[i] = d.strategy;
      if (d.moves) tiers[i] = d.moves;
    });
    return { tiers, strategy };
  }, [drafts]);
  const signature = JSON.stringify([keys, ai]);
  const slots = slotsOf(drafts);
  const keyText = keys.join("\n");
  const memberErrors = useMemo(
    () => keyText.split("\n").filter(Boolean).map((k) => (sim ? sim.pool.validateKey(k, sim.bank.rules) : null)),
    [keyText, sim],
  );
  const teamError =
    drafts.length === 0
      ? "Add at least one monster."
      : slots > 4
        ? "The team takes more than 4 slots: a large monster takes 2."
        : new Set(drafts.map((d) => d.member.id)).size < drafts.length
          ? "A team can't have two of the same monster."
          : null;
  const canRun = !teamError && memberErrors.every((e) => e == null) && sim != null;

  const [running, setRunning] = useState<{ total: number } | null>(null);
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState<Done | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const progressRef = useRef(0);
  const frameRef = useRef(0);
  useEffect(() => () => abortRef.current?.abort(), []);

  const run = async () => {
    if (!sim || !canRun) return;
    const { pool, bank } = sim;
    const controller = new AbortController();
    abortRef.current = controller;
    const total = bank.teams.length * seeds;
    setRunError(null);
    setProgress(0);
    progressRef.current = 0;
    setRunning({ total });
    try {
      const rows = await pool.runVsBank({
        bank,
        team: keys,
        ai,
        seeds,
        signal: controller.signal,
        onProgress: (n: number) => {
          progressRef.current = n;
          if (!frameRef.current)
            frameRef.current = requestAnimationFrame(() => {
              frameRef.current = 0;
              setProgress(progressRef.current);
            });
        },
      });
      if (!controller.signal.aborted) setDone({ rows, seeds, signature });
    } catch (e) {
      if (!controller.signal.aborted) setRunError(e instanceof Error ? e.message : String(e));
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setRunning(null);
    }
  };
  const cancel = () => abortRef.current?.abort();

  const loadTeam = (index: number) => {
    const team = bank?.teams[index];
    if (!team) return;
    const next: Draft[] = [];
    team.team.forEach((key, i) => {
      const parsed = parseKey(key);
      if (!parsed || next.length >= 4) return;
      const tree = parsed.lineage ? treeFor(parsed.lineage) : presetTree("balanced");
      const moves = team.ai?.tiers?.[String(i)];
      next.push({
        member: parsed.member,
        tree,
        seen: parsed.lineage && treeLineage(tree).join() !== parsed.lineage.join() ? parsed.lineage.map((v) => Math.max(0, Math.min(10, v))) : undefined,
        strategy: Number(team.ai?.strategy?.[String(i)] ?? 0) || 0,
        moves: moves && Object.keys(moves).length ? moves : undefined,
      });
    });
    setDrafts(next);
  };

  const startOptions = useMemo(() => {
    if (!bank) return [];
    return bank.teams
      .map((team, index) => ({ team, index }))
      .sort((a, b) => Number(b.team.ours) - Number(a.team.ours) || b.team.seen - a.team.seen || a.team.name.localeCompare(b.team.name))
      .map(({ team, index }) => ({
        value: String(index),
        label: team.ours ? team.name : `${team.name} · seen ${team.seen}`,
        search: `${team.name} ${team.team.map((k) => monsterLabel(k.split("|")[0])).join(" ")}`,
      }));
  }, [bank]);

  const takenIds = useMemo(() => new Set(drafts.map((d) => d.member.id)), [drafts]);
  const addOptions = useMemo(() => SPECIES_OPTIONS.map((o) => ({ ...o, disabled: takenIds.has(o.value) })), [takenIds]);
  const totalBattles = bank ? bank.teams.length * seeds : null;

  return (
    <div className="flex min-h-screen flex-col bg-chrome text-ink">
      <header className="chrome-bar flex min-h-14 flex-wrap items-center gap-2 px-3 py-2">
        <Link to="/" className="shrink-0 hover:brightness-110" aria-label="Synthline home">
          <SynthlineWordmark className="h-7" />
        </Link>
        <PvpNav />
      </header>

      <div role="note" className="border-b-4 border-red-900 bg-red-700 px-4 py-3 text-parchment">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-1">
          <span className="rounded bg-parchment px-2 py-0.5 font-display text-sm font-extrabold tracking-widest text-red-800">
            SIMULATOR
          </span>
          <p className="text-sm font-bold leading-snug md:text-base">
            The battle simulator is not a 1:1 copy of the game, but an honest attempt at it. Treat these results as estimates.
          </p>
        </div>
      </div>

      <section className="border-b-4 border-gold bg-chrome px-4 py-6 text-parchment md:py-8">
        <div className="mx-auto grid max-w-6xl gap-5 lg:grid-cols-[1fr_24rem]">
          <div>
            <p className="font-display text-xs font-extrabold tracking-widest text-gold/80">Ranked · your team in the simulator</p>
            <h1 className="mt-1 font-display text-3xl font-extrabold leading-tight text-gold md:text-5xl">Test a PvP team</h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed">
              Build a ranked team, then play it against every team seen in ranked matches, a few times each. Opponents use the
              builds they were seen with and their usual tactics. It all runs in your browser, so nothing is sent anywhere, and a run
              takes a little while. The results are estimates.
            </p>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed">
              The team is kept in the address bar, so you can share a link to it. Compare with the{" "}
              <Link to="/pvp-sim" className="underline decoration-gold decoration-2 underline-offset-2 hover:text-gold">
                Top teams
              </Link>
              .
            </p>
            <p className="mt-2 text-xs font-bold text-muted" title={SIM_NOTES}>
              Sim v{SIM_VERSION} · win chances calibrated on {num(3497)} real ranked matches
              {bank?.generated ? ` · opponents from ${bank.generated}` : ""}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Tile value={bank ? num(bank.teams.length) : "…"} label="opposing teams, Synthline's included" />
            <Tile value={bank ? num(bank.matches) : "…"} label="ranked matches they come from" />
            <Tile value={`${slots} / 4`} label="slots used: large takes 2" />
            <Tile value={totalBattles == null ? "…" : num(totalBattles)} label={`battles per run, ${seeds} per opponent`} />
          </div>
        </div>
      </section>

      <main className="stage-field min-h-0 flex-1 px-4 py-5">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 text-chrome">
          <section className="rounded-2xl border-2 border-gold/50 bg-parchment-deep/40 p-4">
            <div className="grid gap-3 md:grid-cols-2">
              <label>
                <span className={LABEL}>START FROM A TEAM</span>
                {bank ? (
                  <SearchPick
                    label="Start from a team"
                    placeholder="Search teams seen, or pick Synthline's team"
                    value=""
                    options={startOptions}
                    onChange={(v) => v && loadTeam(Number(v))}
                  />
                ) : (
                  <p className="text-sm font-bold text-muted">{bankError ? `Couldn't load the teams: ${bankError}` : "Loading the teams…"}</p>
                )}
                <span className="mt-0.5 block text-[11px] text-muted">Loads that team&apos;s builds; you can change anything after.</span>
              </label>
              <label>
                <span className={LABEL}>ADD A MONSTER</span>
                {slots < 4 && drafts.length < 4 ? (
                  <SearchPick
                    label="Add a monster"
                    placeholder="Search monsters"
                    value=""
                    options={addOptions}
                    render={(o) => <SpeciesOption option={o} />}
                    onChange={(id) => {
                      if (!id) return;
                      const fresh = newMember(id);
                      if (fresh.size === "L" && slots > 2) fresh.size = "S";
                      setDrafts([...drafts, { member: fresh, tree: presetTree("balanced"), strategy: 0 }]);
                    }}
                  />
                ) : (
                  <p className="text-sm font-bold text-muted">All 4 slots are full.</p>
                )}
                <span className="mt-0.5 block text-[11px] text-muted">Up to 4 slots. A small monster takes 1, a large one takes 2.</span>
              </label>
            </div>
            {drafts.length ? (
              <button
                type="button"
                onClick={() => {
                  setDrafts([]);
                  setDone(null);
                }}
                className={cn("mt-2 text-xs font-bold", LINK)}
              >
                Clear the team
              </button>
            ) : null}
          </section>

          {drafts.length ? (
            <ol className="grid gap-3 lg:grid-cols-2">
              {drafts.map((draft, i) => (
                <MemberCard
                  key={`${i}-${draft.member.id}`}
                  draft={draft}
                  index={i}
                  takenIds={takenIds}
                  slotsFree={4 - slots}
                  error={memberErrors[i]}
                  onChange={(next) => setDrafts(drafts.map((d, j) => (j === i ? next : d)))}
                  onRemove={() => setDrafts(drafts.filter((_, j) => j !== i))}
                />
              ))}
            </ol>
          ) : null}

          <section className="flex flex-col gap-2 rounded-2xl border-2 border-gold bg-parchment/80 p-4">
            <Choice
              label="Battles per opponent"
              value={seeds}
              onChange={setSeeds}
              options={SEED_OPTIONS.map((n) => ({ key: n as number, label: String(n) }))}
            />
            <p className="text-xs font-bold text-muted">
              {totalBattles == null
                ? "Loading the teams…"
                : `${num(totalBattles)} battles: ${num(bank?.teams.length)} teams × ${seeds}, half on each side. More battles take longer but give steadier numbers.`}
            </p>
            {running ? (
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative h-3 min-w-48 flex-1 overflow-hidden rounded-full bg-parchment-deep">
                  <div className="absolute inset-y-0 left-0 bg-focus" style={{ width: `${(progress / running.total) * 100}%` }} />
                </div>
                <span className="font-display text-sm font-extrabold tabular-nums">{`${num(progress)} / ${num(running.total)} battles`}</span>
                <button
                  type="button"
                  onClick={cancel}
                  className="rounded-lg border-2 border-chrome bg-parchment px-3 py-1 font-display text-sm font-extrabold hover:bg-parchment-deep"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={!canRun}
                  onClick={() => void run()}
                  className="rounded-lg border-2 border-chrome bg-chrome px-5 py-2 font-display text-base font-extrabold text-gold hover:brightness-110 disabled:opacity-40"
                >
                  Run the team
                </button>
                {teamError ? <span className="text-sm font-bold text-red-800">{teamError}</span> : null}
                {!teamError && memberErrors.some(Boolean) ? (
                  <span className="text-sm font-bold text-red-800">Fix the monsters marked above first.</span>
                ) : null}
              </div>
            )}
            {runError ? <p className="rounded bg-red-700 px-2 py-1 text-sm font-bold text-parchment">{`The run stopped: ${runError}`}</p> : null}
          </section>

          {bank && done ? <Results bank={bank} done={done} stale={done.signature !== signature} /> : null}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
