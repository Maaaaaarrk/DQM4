import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteFooter } from "@/components/site-footer";
import { SynthlineWordmark } from "@/components/synthline-wordmark";
import {
  ACCESSORIES,
  CRAFT_TRAITS,
  goldLabel,
  type Accessory,
  type AccessoryGrade,
  type CraftTrait,
} from "@/lib/accessories";
import { publicAsset } from "@/lib/utils";

export const Route = createFileRoute("/accessories")({
  head: () => ({ meta: [{ title: "Accessories · Synthline" }] }),
  validateSearch: (search: Record<string, unknown>) => {
    const requested = typeof search.item === "string" ? search.item : "";
    return { item: requested };
  },
  component: AccessoryGuide,
});

const STATS = [
  ["HP", "hp", "icons/status/hp.png"],
  ["MP", "mp", "icons/status/mp.png"],
  ["Attack", "attack", "icons/status/attack.png"],
  ["Defence", "defence", "icons/status/defence.png"],
  ["Agility", "agility", "icons/status/agility.png"],
  ["Wisdom", "wisdom", "icons/status/wisdom.png"],
] as const;

const GRADES: Array<AccessoryGrade | "All"> = ["All", "Ring", "Necklace", "Crown"];

function Chip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={
        pressed
          ? "min-h-11 rounded-lg border-2 border-gold bg-gold px-3 font-display text-sm font-extrabold text-chrome"
          : "min-h-11 rounded-lg border-2 border-gold/50 bg-chrome px-3 font-display text-sm font-extrabold text-gold"
      }
    >
      {children}
    </button>
  );
}

function AccessoryCard({ item, focused }: { item: Accessory; focused: boolean }) {
  const stats = STATS.filter(([, key]) => item.stats[key].some((value) => value > 0));
  return (
    <article
      id={`guide-${item.id}`}
      className={
        focused
          ? "scroll-mt-4 rounded-2xl border-2 border-gold bg-parchment-deep/40 p-4"
          : "rounded-2xl border-2 border-gold/30 bg-parchment-deep/40 p-4"
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-display text-xl font-extrabold text-chrome">{item.name}</h2>
        <span className="rounded bg-chrome px-1.5 py-0.5 font-display text-[11px] font-extrabold text-parchment">
          {item.grade}
        </span>
      </div>
      {item.description ? (
        <p className="mt-2 text-sm leading-relaxed text-chrome">{item.description}</p>
      ) : null}
      {stats.length ? (
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {stats.map(([label, key, icon]) => (
            <li key={key} className="flex items-center gap-2 rounded-lg border-2 border-gold/40 bg-chrome px-3 py-2">
              <img src={publicAsset(icon)} alt="" className="size-6 shrink-0" />
              <span className="font-display text-sm font-extrabold text-gold">{label}</span>
              <span className="ml-auto font-display text-sm font-extrabold text-parchment">
                {item.stats[key].join(" / ")}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-2 text-xs font-bold text-chrome/80">The three figures are the bonus, then +, then ++.</p>
      <p className="mt-3 text-sm font-bold text-chrome">
        Buy {goldLabel(item.buy)}. Sell {goldLabel(item.sell)}.
      </p>
      <p className="mt-2 text-sm leading-relaxed text-chrome">{item.shop}</p>
      {item.places.length ? (
        <ul className="mt-2 grid gap-1">
          {item.places.map((place) => (
            <li key={`${place.kind}-${place.area}`} className="text-sm font-bold text-chrome">
              {place.kind} in {place.area}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm font-bold text-chrome">No field chest.</p>
      )}
      {item.rewards.map((reward) => (
        <p key={`${reward.role}-${reward.strength}`} className="mt-2 text-sm leading-relaxed text-chrome">
          Reward list: {reward.role}, party strength {reward.strength.toLocaleString("en-GB")}.
        </p>
      ))}
    </article>
  );
}

function TraitCard({ item, focused }: { item: CraftTrait; focused: boolean }) {
  return (
    <article
      id={`guide-${item.id}`}
      className={
        focused
          ? "scroll-mt-4 rounded-2xl border-2 border-gold bg-parchment-deep/40 p-4"
          : "rounded-2xl border-2 border-gold/30 bg-parchment-deep/40 p-4"
      }
    >
      <h2 className="font-display text-xl font-extrabold text-chrome">{item.name}</h2>
      {item.description ? (
        <p className="mt-2 text-sm leading-relaxed text-chrome">{item.description}</p>
      ) : null}
      <p className="mt-3 text-sm font-bold text-chrome">Upgrade cost {goldLabel(item.gold)}.</p>
      <ul className="mt-3 grid gap-2">
        {item.materials.map((material) => (
          <li key={material.id} className="rounded-lg border-2 border-gold/40 bg-chrome px-3 py-2">
            <p className="font-display text-sm font-extrabold text-gold">
              {material.name} ×{material.count}
            </p>
            {material.description ? (
              <p className="mt-1 text-sm leading-snug text-parchment">{material.description}</p>
            ) : null}
            {material.drops.length ? (
              <p className="mt-1 text-sm font-bold leading-relaxed text-parchment">
                {material.drops.map((drop, index) => (
                  <span key={`${drop.id}-${drop.rare}`}>
                    {index > 0 ? ", " : null}
                    {drop.rare ? "Rare from " : "From "}
                    <Link
                      to="/monster"
                      search={{ monster: drop.id }}
                      className="underline decoration-parchment/40 underline-offset-2 hover:text-gold"
                    >
                      {drop.name}
                    </Link>
                    <span> {drop.rate}</span>
                  </span>
                ))}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </article>
  );
}

function AccessoryGuide() {
  const { item: requested } = Route.useSearch();
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"accessories" | "traits">(() =>
    CRAFT_TRAITS.some((trait) => trait.id === requested) ? "traits" : "accessories",
  );
  const [grade, setGrade] = useState<AccessoryGrade | "All">("All");

  const shownAccessories = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ACCESSORIES.filter((item) => {
      if (grade !== "All" && item.grade !== grade) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.shop.toLowerCase().includes(q) ||
        item.places.some((place) => place.area.toLowerCase().includes(q) || place.kind.toLowerCase().includes(q)) ||
        item.rewards.some((reward) => reward.role.toLowerCase().includes(q))
      );
    });
  }, [grade, query]);

  const shownTraits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return CRAFT_TRAITS;
    return CRAFT_TRAITS.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.materials.some((material) => material.name.toLowerCase().includes(q)),
    );
  }, [query]);

  const shown = view === "accessories" ? shownAccessories : shownTraits;

  useEffect(() => {
    if (!requested || query) return;
    const node = document.getElementById(`guide-${requested}`);
    if (!node) return;
    const scroll = () => node.scrollIntoView({ block: "start" });
    const frame = requestAnimationFrame(scroll);
    const timer = window.setTimeout(scroll, 50);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [requested, query, shown, view]);

  return (
    <div className="flex min-h-screen flex-col bg-chrome text-ink">
      <header className="chrome-bar flex min-h-14 flex-wrap items-center gap-2 px-3 py-2">
        <Link to="/" className="shrink-0 hover:brightness-110" aria-label="Synthline home">
          <SynthlineWordmark className="h-7" />
        </Link>
        <label className="sr-only" htmlFor="accessory-search">
          Search accessories and traits
        </label>
        <input
          id="accessory-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={view === "accessories" ? "Search accessories" : "Search traits"}
          className="ml-auto w-40 rounded-lg border-2 border-gold bg-chrome px-2 py-1 font-display text-sm font-bold text-gold placeholder:text-gold/50 md:w-64"
        />
      </header>
      <main className="stage-field min-h-0 flex-1 overflow-auto px-4 py-4">
        <div className="mx-auto flex max-w-3xl flex-col gap-3">
          <section className="rounded-2xl border-2 border-gold/40 bg-parchment-deep/40 p-4 text-sm leading-relaxed text-chrome">
            <h1 className="font-display text-2xl font-extrabold text-chrome">Accessories</h1>
            <p className="mt-2">
              An accessory is equipment one monster wears. The Accessory Workshop upgrades it to + and then ++.
              Those upgrades raise the attribute bonus. The three numbers on each stat are the bonus, the + bonus,
              and the ++ bonus.
            </p>
            <p className="mt-2">
              A trait does not belong to one accessory. At the workshop, Available Traits is the list you can add.
              Each trait costs gold and up to three materials. On the equip screen, Traits Before and Traits After
              show the trait you are changing.
            </p>
            <p className="mt-2">
              The shop sells them. Six join that list after the story reports the Soleil Sands region finished:
              Soleil Sands, Tourbillon Seabed, and the Sunken Ship. Six join after the story reports Lushland
              finished. Lushland is The Growing Plains, Fruit Platteau, Lake Nectarine, the Pineapple Palace, and
              the Cornucopion. Six join after the story sends you back to the monsters&apos; world. The other 48 are
              on the shop list with no story event.
            </p>
            <p className="mt-2">
              Chests in the field hold most of them. A chest listed as Witherwood, Taiboku, Morkenheim, or Lushland
              is on that region&apos;s field. That field covers more than one area, and the chest record does not
              name the smaller one. Green chests and brown chests are marked that way. Every accessory is also on a
              reward list for a female warrior or a male warrior. The row includes a party strength number.
            </p>
          </section>
          <div className="flex flex-wrap gap-2">
            <Chip pressed={view === "accessories"} onClick={() => setView("accessories")}>
              {`Accessories ${ACCESSORIES.length}`}
            </Chip>
            <Chip pressed={view === "traits"} onClick={() => setView("traits")}>
              {`Traits ${CRAFT_TRAITS.length}`}
            </Chip>
          </div>
          {view === "accessories" ? (
            <div className="flex flex-wrap gap-2">
              {GRADES.map((choice) => (
                <Chip key={choice} pressed={grade === choice} onClick={() => setGrade(choice)}>
                  {choice}
                </Chip>
              ))}
            </div>
          ) : null}
          <p className="font-display text-sm font-extrabold text-chrome">
            {shown.length} {shown.length === 1 ? "result" : "results"}
          </p>
          {shown.length === 0 ? (
            <p className="rounded-xl border-2 border-gold/60 bg-chrome/80 px-4 py-3 text-center font-display font-bold text-gold">
              Nothing matches this search.
            </p>
          ) : view === "accessories" ? (
            shownAccessories.map((item) => (
              <AccessoryCard key={item.id} item={item} focused={item.id === requested && !query} />
            ))
          ) : (
            shownTraits.map((item) => (
              <TraitCard key={item.id} item={item} focused={item.id === requested && !query} />
            ))
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
