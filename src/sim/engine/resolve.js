// @ts-nocheck
import { breathMultiplier, floorBand, physicalBase, resistanceMultiplier, staged, wisdomSpan } from "./formula.js";
import { parseEntry } from "./parse.js";
const HIT_CAP = 99999;
const DAMAGE_KINDS = new Set(["attack", "spell", "damage", "level", "statAttack", "spentMp", "fixed", "portion"]);
function note(notes, text) {
    notes.push(text);
}
function missing(notes, text) {
    note(notes, text);
    return { support: "unresolved", kind: "missing", base: null, damage: null, healing: false, notes };
}
function familyMatches(effect, target) {
    if (!effect)
        return false;
    return target.family === effect.family || target.family === effect.token;
}
function skillMultiplier(base, family, target, rule, notes) {
    if (!family)
        return base;
    const matches = familyMatches(family, target);
    if (rule === "stored") {
        const value = matches ? family.match : family.other;
        note(notes, `Family row uses the stored ${matches ? "match" : "other"} coefficient ${value}.`);
        return { min: value, max: value };
    }
    if (matches) {
        note(notes, `Matching family uses ${family.match}. The stored other coefficient ${family.other} stays unused.`);
        return { min: family.match, max: family.match };
    }
    note(notes, `Other families keep the skill multiplier. The stored other coefficient ${family.other} stays unused.`);
    return base;
}
function perHit(low, high, effect, cap, variance, fudge) {
    const band = floorBand(low, high, variance);
    let lo = band.low;
    let hi = band.high;
    if (fudge && effect.hits.max > 1) {
        if (lo > 0)
            lo -= 1;
        if (hi > 0)
            hi += 2;
    }
    const limit = cap < 0 ? Infinity : cap > 0 ? Math.min(cap, HIT_CAP) : HIT_CAP;
    lo = Math.min(lo, limit);
    hi = Math.min(hi, limit);
    return { low: lo * effect.hits.min, high: hi * effect.hits.max };
}
export const WORST_OF = { 異次元の息吹: ["fire", "freeze"] };
function resist(action, target, kind, notes) {
    if (kind === "fixed")
        return 1;
    const worst = WORST_OF[action.id];
    if (worst) {
        const value = Math.min(...worst.map((k) => target.resistances?.[k] ?? 0));
        if (value !== 0)
            note(notes, `${worst.join("/")} resistance (the lower, ${value}) uses multiplier ${resistanceMultiplier(value)}.`);
        return resistanceMultiplier(value);
    }
    if (!action.attributeKey)
        return 1;
    const value = target.resistances?.[action.attributeKey] ?? 0;
    const factor = resistanceMultiplier(value);
    if (value !== 0)
        note(notes, `${action.attributeKey} resistance ${value} uses multiplier ${factor}.`);
    return factor;
}
export function resolveAction(entry, actor, target, options = {}) {
    const action = entry.effects ? (entry.effects[0]?.kind ? entry : parseEntry(entry)) : parseEntry(entry);
    const notes = [];
    const familyRule = options.familyRule ?? "published-match";
    const damage = action.effects.find((effect) => DAMAGE_KINDS.has(effect.kind));
    const family = action.effects.find((effect) => effect.kind === "family");
    const metal = action.effects.find((effect) => effect.kind === "metal");
    if (metal && options.metalRule !== "ignore") {
        return {
            support: "unresolved",
            kind: "metal",
            base: null,
            damage: null,
            healing: false,
            notes: ["Metal Slash keeps an ordinary attack line plus a metal tag. The metal exception has no published figure, so this hit is left open."],
        };
    }
    if (!damage) {
        const defend = action.effects.find((effect) => effect.kind === "defend");
        if (defend) {
            return { support: "published", kind: "defend", base: null, damage: null, healing: false, factor: defend.factor, notes };
        }
        const status = action.effects.find((effect) => effect.kind === "status");
        if (status) {
            const chance = status.chance[options.chanceSide ?? "ally"];
            const chanceSupport = !chance || chance.kind === "fixed" ? "published" : "partial";
            if (chance?.kind === "range") {
                note(notes, `Success sits between ${chance.low}% and ${chance.high}% from wisdom ${status.wisdomLow} to ${status.wisdomHigh}. The points between those ends are not interpolated.`);
            }
            return { support: chanceSupport, kind: "status", base: null, damage: null, healing: false, status, chance, notes };
        }
        return { support: "unresolved", kind: action.effects[0]?.kind ?? "empty", base: null, damage: null, healing: false, notes: ["This action has no published damage line."] };
    }
    const trait = options.traitMultiplier ?? 1;
    const healing = damage.side !== "enemy";
    let support = "published";
    let low = 0;
    let high = 0;
    let variance = "none";
    let fudge = false;
    const cap = action.damageLimit > 0 ? action.damageLimit : 0;
    let spentUncapped = null;
    if (damage.kind === "attack") {
        if (actor.attack == null || target.defence == null)
            return missing(notes, "A physical hit needs attack and defence.");
        const attack = staged(actor.attack, actor.stages?.attack ?? 0, "attack");
        const defence = staged(target.defence, target.stages?.defence ?? 0, "defence");
        const base = physicalBase(attack, defence);
        const multiplier = skillMultiplier(damage.multiplier, family, target, familyRule, notes);
        const defend = damage && (target.defend ?? 0) > 0 ? target.defend : 1;
        const scale = trait * resist(action, target, damage.kind, notes) * defend;
        low = base * multiplier.min * scale;
        high = base * multiplier.max * scale;
        variance = "physical";
        fudge = true;
        if (damage.stored != null) {
            support = "partial";
            note(notes, `The attack row stores ${damage.stored} ahead of a multiplier range. The range is the multiplier that is used.`);
        }
    }
    else if (damage.kind === "spell") {
        if (actor.wisdom == null)
            return missing(notes, "A spell needs wisdom.");
        const wisdom = staged(actor.wisdom, actor.stages?.wisdom ?? 0, "wisdom");
        const base = wisdomSpan(wisdom, damage.wisdomLow, damage.wisdomHigh, damage.min, damage.max);
        const multiplier = skillMultiplier({ min: 1, max: 1 }, family, target, familyRule, notes);
        const scale = trait * (healing ? 1 : resist(action, target, damage.kind, notes));
        low = base * multiplier.min * scale;
        high = base * multiplier.max * scale;
        variance = healing ? "none" : "spell";
        if (healing)
            note(notes, "Heal figures are the wisdom line. A separate heal random band is not in the published notes.");
    }
    else if (damage.kind === "damage") {
        const breath = action.type === "ブレス" ? breathMultiplier(target.breath ?? 0) : 1;
        const scale = trait * resist(action, target, damage.kind, notes) * breath;
        low = damage.min * scale;
        high = damage.max * scale;
        if (action.type === "ブレス")
            note(notes, "Breath barrier applies to breath actions.");
    }
    else if (damage.kind === "level") {
        if (actor.level == null)
            return missing(notes, "A level skill needs a level.");
        const base = actor.level * damage.coef;
        const scale = (options.levelTrait ? trait : 1) * resist(action, target, damage.kind, notes);
        const spread = damage.tail > 0 && damage.tail < 100 ? damage.tail / 100 : 0;
        low = (base + damage.add.min) * scale * (1 - spread);
        high = (base + damage.add.max) * scale * (1 + spread);
    }
    else if (damage.kind === "statAttack") {
        if (!damage.stat || actor[damage.stat] == null)
            return missing(notes, "This skill names a stat the actor does not have.");
        const stat = staged(actor[damage.stat], actor.stages?.[damage.stat] ?? 0, damage.stat);
        const amount = (stat / 2) * damage.multiplier.min;
        low = amount * trait;
        high = (stat / 2) * damage.multiplier.max * trait;
        if (damage.stored !== 0) {
            note(notes, `The stored coefficient ${damage.stored} is unused. The published stat skill is the named stat divided by 2, then multiplied.`);
        }
    }
    else if (damage.kind === "spentMp") {
        if (options.spentMp == null)
            return missing(notes, "Spent-MP damage needs the MP the action actually spent.");
        const raw = options.spentMp * damage.multiplier;
        const rule = options.spentMpCap ?? "base";
        const capped = rule === "base" && cap > 0 ? Math.min(raw, cap) : raw;
        low = capped * trait * resist(action, target, damage.kind, notes);
        high = low;
        if (rule !== "final")
            spentUncapped = rule === "none" ? -1 : 0;
    }
    else if (damage.kind === "fixed") {
        low = damage.min;
        high = damage.max;
        note(notes, "Fixed HP skips attribute resistance.");
    }
    else if (damage.kind === "portion") {
        const basis = damage.basis === "現在" ? target.hp : target.maxHp;
        if (basis == null)
            return missing(notes, "A portion skill needs the HP it refers to.");
        if (damage.fractions.length !== 1) {
            return {
                support: "partial",
                kind: "portion",
                base: null,
                damage: null,
                healing,
                fractions: damage.fractions,
                notes: ["This portion row stores more than one fraction. Pick one before it deals HP."],
            };
        }
        low = basis * damage.fractions[0];
        high = low;
    }
    if (healing && damage.kind === "spell") {
        return { support, kind: damage.kind, healing, base: { low, high }, damage: null, notes };
    }
    const dealt = perHit(low, high, damage.hits ? damage : { hits: { min: 1, max: 1 } }, spentUncapped ?? cap, variance, fudge && damage.kind === "attack");
    return {
        support,
        kind: damage.kind,
        healing,
        base: { low, high },
        damage: dealt,
        notes,
    };
}
