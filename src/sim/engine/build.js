// @ts-nocheck
import { readFileSync } from "./files.js";
import { growthFraction } from "./growth.js";
import { loadCatalog, loadData, loadRoster, loadTraits } from "./load.js";
import { parseEntry } from "./parse.js";
export const STATS = ["hp", "mp", "attack", "defence", "agility", "wisdom"];
const SIZE = {
    S: { hp: 1, mp: 1, attack: 1, defence: 1, agility: 1, wisdom: 1, statusResist: 0 },
    L: { hp: 1.5, mp: 1.5, attack: 1.1, defence: 1.1, agility: 1.1, wisdom: 1.1, statusResist: 50 },
};
export const BOOSTERS = {
    hp: "HP Booster IV",
    attack: "Attack Booster IV",
    wisdom: "Wisdom Booster IV",
    agility: "Agility Booster IV",
};
const PLUS_STAT = { 最大HP: "hp", 最大MP: "mp", 攻撃力: "attack", 守備力: "defence", すばやさ: "agility", かしこさ: "wisdom" };
const METAL_RESIST = { メタルボディ: { element: 50, status: 25 }, ハードメタルボディ: { element: 50, status: 25 }, ライトメタルボディ: { element: 25, status: 0 } };
export const GUARD_STEP = 25;
export const BREAK_STEP = 25;
export const SMALL_GUARD_STEP = 10;
export const SMALL_BREAK_STEP = 10;
export const ALL_BREAK_STEP = 10;
const LARGE_STATUS_KEYS = new Set(["confusion", "sleep", "paralysis", "rest", "poison", "suddenDeath"]);
export const GUARD_KEYS = {
    火: "fire",
    水: "water",
    風: "wind",
    地: "earth",
    爆発: "explosion",
    氷結: "freeze",
    電撃: "thunder",
    光: "light",
    闇: "darkness",
    弱体化: "weakness",
    幻惑: "hit",
    封じ: "seal",
    MP吸収: "drainMp",
    混乱: "confusion",
    眠り: "sleep",
    マヒ: "paralysis",
    休み: "rest",
    毒: "poison",
    即死: "suddenDeath",
};
const ELEMENTS = new Set(["fire", "water", "wind", "earth", "explosion", "freeze", "thunder", "light", "darkness"]);
const DAMAGE_KINDS = new Set(["attack", "spell", "damage", "level", "statAttack", "spentMp", "fixed", "portion"]);
export function actionRole(action) {
    if (action.id === "防御" || action.id === "だいぼうぎょ")
        return null;
    const damage = action.effects.find((e) => DAMAGE_KINDS.has(e.kind));
    if (damage && damage.side === "enemy")
        return "attack";
    if (damage)
        return "heal";
    if (action.effects.some((e) => e.kind === "raw" && /^蘇生/.test(e.head)))
        return "heal";
    const status = action.effects.find((e) => e.kind === "status");
    if (status && status.mode === "解除" && status.side !== "enemy")
        return "heal";
    if (status && /リザオラル/.test(status.status.token))
        return "heal";
    if (status || action.effects.some((e) => e.kind === "instant" || e.kind === "raw"))
        return "support";
    return null;
}
export const VARIANTS = {
    selfless: {
        label: "Selfless only",
        actions: ["みがわり"],
        role: "support",
        species: ["metal-king-slime", "gem-slime", "fluffy", "sham-hatwitch", "fuzzy", "scruffy"],
        learnFrom: "守護神",
    },
    burst: { label: "Magic Burst only", actions: ["マダンテ"], role: "attack" },
    noselfless: { label: "no Selflessness", drop: ["みがわり"], role: null },
};
let roleBanks = null;
export function variantDef(name) {
    if (!name)
        return null;
    if (name.startsWith("role:")) {
        roleBanks ??= JSON.parse(readFileSync("role-banks.json", "utf8"));
        const actions = roleBanks[name.slice(5)];
        if (!actions)
            throw new Error(`no role bank ${name}`);
        return { label: `${name.slice(5)} role`, actions, role: name.slice(5) === "attacker" ? "attack" : "support" };
    }
    if (name.startsWith("off:")) {
        const drop = name.slice(4).split(",").filter(Boolean);
        return { label: drop.includes("みがわり") && drop.length === 1 ? "no Selflessness" : `${drop.length} actions off`, drop, role: null };
    }
    return VARIANTS[name] ?? null;
}
export function variantsFor(monster) {
    const chain = skillChain(monster.skill);
    if (!chain.length)
        return [];
    const learns = new Set(chain.flatMap((tree) => tree.learns.map((learn) => learn.id)));
    return Object.entries(VARIANTS)
        .filter(([, def]) => def.actions && (!def.species || def.species.includes(monster.id)) && (def.actions.every((id) => learns.has(id)) || (def.learnFrom && def.species)))
        .map(([name]) => name);
}
export function variantTrees(monster, name) {
    const def = VARIANTS[name];
    if (!def?.actions || !def.learnFrom)
        return [];
    const learns = new Set(skillChain(monster.skill).flatMap((tree) => tree.learns.map((learn) => learn.id)));
    return def.actions.every((id) => learns.has(id)) ? [] : [def.learnFrom];
}
export function skillChain(key) {
    const trees = loadRoster().skillTrees;
    const chain = [];
    const seen = new Set();
    let next = key;
    while (next && trees.has(next) && !seen.has(next)) {
        seen.add(next);
        chain.push(trees.get(next));
        next = trees.get(next).evolution;
    }
    return chain;
}
export const ACCESSORIES = new Map(loadData("Accessory").accessories.map((row) => [
    row.id,
    {
        id: row.id,
        name: row.name,
        grade: row.grade,
        stats: Object.fromEntries(Object.entries(row.stats).map(([stat, values]) => [stat, values.at(-1) ?? 0])),
        levels: Object.fromEntries(Object.entries(row.stats).map(([stat, values]) => [stat, values])),
    },
]));
export function extraSkillPool(monster) {
    const roster = loadRoster();
    const own = new Set(skillChain(monster.skill).map((tree) => tree.key));
    return [...roster.skillTrees.values()].filter((tree) => !own.has(tree.key));
}
export const TEAM_RULES = {
    upgradeSkills: true,
    noInstantKo: true,
    plus: "rank",
    lineage: 7,
};
const HP_SCALE = (() => {
    try {
        return JSON.parse(readFileSync("hp-scale.json", "utf8"));
    }
    catch {
        return {};
    }
})();
const RANK_PLUS = new Map(loadData("Rank").map((row) => [row.Name, row.MaxPlus]));
export function plusFor(monster, rules = TEAM_RULES) {
    if (rules.plus === "rank")
        return RANK_PLUS.get(monster.rank) ?? 0;
    return Number(rules.plus) || 0;
}
export function plusGain(cap, lineage, plus) {
    return Math.ceil((cap * lineage * plus) / 5000);
}
export function isInstantKo(action) {
    return action.effects.some((e) => e.kind === "instant" || (e.kind === "raw" && e.head === "メガンテ即死"));
}
const DEFAULT_EXCLUDED_RANKS = new Set(["S", "X"]);
function synthesisIndex() {
    const raw = loadData("Monster");
    const byId = new Map(raw.map((row) => [row.MonsterId, row]));
    const scouted = new Set(loadData("ScoutSpot").map((row) => row.MonsterId));
    const four = new Map(loadData("FourSynthesis").map((row) => [row.MonsterResultId, row.Parents]));
    const recipes = new Map();
    for (const row of loadData("MonsterSynthesis")) {
        const list = recipes.get(row.MonsterResultId);
        if (list)
            list.push(row);
        else
            recipes.set(row.MonsterResultId, [row]);
    }
    const isFamily = (row) => String(row.Name).includes("Family (");
    function treeParents(id) {
        let specific = null;
        let wildcard = null;
        for (const recipe of recipes.get(id) ?? []) {
            const a = byId.get(recipe.MonsterParent1Id);
            const b = byId.get(recipe.MonsterParent2Id);
            if (!a || !b)
                continue;
            const familyPair = isFamily(a) || isFamily(b);
            if (!familyPair && !specific)
                specific = [a, b];
            if (familyPair && !wildcard)
                wildcard = [a, b];
        }
        return specific ?? wildcard ?? [];
    }
    const memo = new Map();
    function fourPath(id, seen = new Set()) {
        if (memo.has(id))
            return memo.get(id);
        if (seen.has(id))
            return null;
        seen.add(id);
        let path = null;
        if (four.has(id))
            path = [byId.get(id).Name];
        else if (!scouted.has(id)) {
            for (const parent of treeParents(id)) {
                if (isFamily(parent))
                    continue;
                const below = fourPath(parent.MonsterId, seen);
                if (below) {
                    path = [byId.get(id).Name, ...below];
                    break;
                }
            }
        }
        memo.set(id, path);
        return path;
    }
    return { fourPath, scouted, treeParents };
}
export function eligibility(rules = {}) {
    const roster = loadRoster();
    const index = synthesisIndex();
    const excludedRanks = new Set(rules.excludedRanks ?? DEFAULT_EXCLUDED_RANKS);
    const excludedFamilies = new Set(rules.excludedFamilies ?? ["boss"]);
    const eligible = [];
    const excluded = [];
    const variantOnly = [];
    for (const monster of roster.monsters) {
        let reason = null;
        if (rules.allowIds && !rules.allowIds.has(monster.id))
            reason = "not available before this gate";
        else if (excludedFamilies.has(monster.family))
            reason = "??? family";
        else if (excludedRanks.has(monster.rank) && !rules.alsoIds?.has(monster.id)) {
            reason = `rank ${monster.rank}`;
            if (rules.keepVariants && monster.skill && variantsFor(monster).length) {
                variantOnly.push(monster);
                reason = `rank ${monster.rank} (kept as ${variantsFor(monster).map((v) => VARIANTS[v].label).join(", ")} only)`;
            }
        }
        else if (!monster.skill || !roster.skillTrees.has(monster.skill))
            reason = "no skill";
        else {
            const path = rules.allowFour ? null : index.fourPath(monster.monsterId);
            if (path)
                reason = path.length === 1 ? "four-parent synthesis" : `tree reaches ${path.at(-1)} (${path.join(" > ")})`;
        }
        if (reason)
            excluded.push({ monster, reason });
        else
            eligible.push(monster);
    }
    return { eligible, excluded, variantOnly };
}
function traitPlus(row) {
    if (row?.category !== "能力UP")
        return null;
    const [name, value] = row.effect.split(",");
    const stat = PLUS_STAT[name];
    return stat ? { stat, value: Number(value) } : null;
}
function treeContribution(tree, traits, budget = null) {
    const actions = [];
    const traitIds = [];
    const plus = {};
    for (const learn of tree.learns) {
        if (budget != null && learn.points > budget)
            continue;
        if (learn.kind === "action")
            actions.push(learn.id);
        else if (learn.kind === "trait") {
            const bonus = traitPlus(traits.get(learn.id));
            if (bonus)
                plus[bonus.stat] = (plus[bonus.stat] ?? 0) + bonus.value;
            else
                traitIds.push(learn.id);
        }
    }
    return { actions, traitIds, plus };
}
export function buildMonster(monster, options = {}) {
    const roster = loadRoster();
    const catalog = loadCatalog();
    const traits = loadTraits();
    const size = options.size ?? (monster.large ? "L" : "S");
    const personality = options.personality ?? roster.personality("Professional");
    const boosters = options.boosters ?? [];
    const rules = { ...TEAM_RULES, ...(options.rules ?? {}) };
    const level = options.level ?? (rules.codeExact ? 99 : 100);
    const talentPoints = options.talentPoints ?? rules.talentPoints ?? null;
    const traitIds = monster.traits
        .filter((trait) => !trait.boss && (trait.level == null || trait.level <= level) && (!trait.largeOnly || size === "L"))
        .map((trait) => trait.id);
    const chain = skillChain(monster.skill);
    const innate = rules.upgradeSkills ? chain.at(-1) : chain[0];
    const extraTrees = boosters.map((key) => roster.skillTrees.get(key) ?? roster.skillByName(BOOSTERS[key] ?? key));
    if (extraTrees.some((tree) => !tree))
        throw new Error(`unknown skill in ${boosters.join("+")}`);
    const trees = [options.noInnate ? null : innate, ...extraTrees].filter(Boolean);
    const accessory = options.accessory ? ACCESSORIES.get(options.accessory) : null;
    if (options.accessory && !accessory)
        throw new Error(`unknown accessory ${options.accessory}`);
    const plus = {};
    const actionIds = ["攻撃", "防御"];
    for (const tree of trees) {
        const own = rules.codeExact && options.treePoints ? options.treePoints : null;
        const budget = own
            ? tree === innate
                ? chain.map((t) => own.get(t.key)).find((v) => v != null) ?? talentPoints
                : own.get(tree.key) ?? null
            : tree === innate
                ? talentPoints
                : null;
        const part = treeContribution(tree, traits, budget);
        for (const id of part.actions)
            if (!actionIds.includes(id))
                actionIds.push(id);
        traitIds.push(...part.traitIds);
        for (const [stat, value] of Object.entries(part.plus))
            plus[stat] = (plus[stat] ?? 0) + value;
    }
    const variant = variantDef(options.variant);
    if (options.variant && !variant)
        throw new Error(`unknown variant ${options.variant}`);
    if (variant?.actions)
        actionIds.splice(0, actionIds.length, ...variant.actions);
    if (variant?.drop)
        for (const id of variant.drop)
            if (actionIds.includes(id))
                actionIds.splice(actionIds.indexOf(id), 1);
    for (const id of options.actionsOff ?? [])
        if (id !== "攻撃" && actionIds.includes(id))
            actionIds.splice(actionIds.indexOf(id), 1);
    const accessoryTraits = [...new Set(options.accessoryTraits ?? [])].slice(0, 2);
    const upgrade = options.accessoryLevel ?? rules.accessoryLevel ?? accessoryTraits.length;
    const accessoryStat = (stat) => accessory?.levels[stat]?.[Math.min(upgrade, (accessory.levels[stat]?.length ?? 1) - 1)] ?? 0;
    const traitSet = [...new Set(traitIds), ...accessoryTraits].filter((id) => traits.has(id));
    let cut = 0;
    let actionsPerTurn = { min: 1, max: 1 };
    for (const id of traitSet) {
        const row = traits.get(id);
        if (row.category !== "行動回数")
            continue;
        const [reduce, low, high] = row.effect.split(",").map(Number);
        if (high > actionsPerTurn.max || (high === actionsPerTurn.max && low > actionsPerTurn.min)) {
            actionsPerTurn = { min: low, max: high };
            cut = reduce;
        }
    }
    const stats = {};
    const factor = SIZE[size];
    const plusValue = plusFor(monster, rules);
    const capKey = { hp: "hp", mp: "mp", attack: "attack", defence: "defence", agility: "agility", wisdom: "wisdom" };
    for (const stat of STATS) {
        const base = monster.caps[capKey[stat]] ?? 0;
        const lineage = typeof rules.lineage === "object" ? (rules.lineage[stat] ?? 0) : Number(rules.lineage) || 0;
        let sized = Math.floor((base + plusGain(base, lineage, plusValue)) * factor[stat] * (1 - cut));
        if (rules.codeExact) {
            const f = Math.fround;
            let C = 1;
            const metal = traitSet.filter((id) => traits.get(id).category === "メタルボディ");
            for (const id of traitSet) {
                const row = traits.get(id);
                if (row.category !== "行動回数")
                    continue;
                const c = Number(row.effect.split(",")[0]) || 0;
                if (!metal.length)
                    C = f(C * (1 - c));
                else if (stat !== "defence" && stat !== "agility")
                    C = f(C * (1 - 1.5 * c));
            }
            if (stat === "hp")
                for (const id of metal)
                    C = f(C * Number(traits.get(id).effect.split(",")[0]));
            const M = f(f(factor[stat] * f(1 + lineage * plusValue * 0.0002)) * C);
            sized = Math.max(1, Math.trunc(f(base * M) + 1e-4));
        }
        let real = rules.realBase?.[stat];
        if (rules.codeExact && real != null && base > 0 && !rules.realNoClamp) {
            const cap = sized + (personality[stat] ?? 0) * 100;
            if (real > cap * 1.08)
                real = cap;
        }
        const finalRead = rules.realMaxHp && rules.realBase && Math.abs(rules.realMaxHp - rules.realBase.hp) <= 2 && ((plus.hp ?? 0) + accessoryStat("hp")) > 0;
        let ceiling = Math.max(1, (real ?? sized + (personality[stat] ?? 0) * 100) + (finalRead && real != null ? 0 : (plus[stat] ?? 0) + accessoryStat(stat)));
        if (stat === "hp" && rules.realMaxHp && real != null)
            ceiling = rules.realMaxHp;
        const fraction = options.scaleGrowth && monster.growth ? growthFraction(monster.growth[stat], level) : 1;
        const scale = stat === "hp" && rules.hpScale !== false && !rules.realBase && !rules.codeExact ? HP_SCALE[monster.id] ?? 1 : 1;
        stats[stat] = Math.max(1, Math.floor(ceiling * fraction * scale));
    }
    const resistances = { ...(monster.resistances ?? {}) };
    const statusResistances = {};
    for (const [key, value] of Object.entries(monster.statusResistances ?? {}))
        statusResistances[key] = value + (LARGE_STATUS_KEYS.has(key) ? factor.statusResist : 0);
    for (const id of traitSet) {
        const guard = /^(.*)ガード(大|小)$/.exec(id);
        if (!guard || traits.get(id).category !== "耐性UP")
            continue;
        const key = GUARD_KEYS[guard[1]];
        if (!key)
            continue;
        if (guard[2] === "小" && traitSet.includes(`${guard[1]}ガード大`))
            continue;
        const pool = ELEMENTS.has(key) ? resistances : statusResistances;
        const before = pool[key] ?? 0;
        pool[key] = before >= 100 ? before : Math.min(100, before + (guard[2] === "小" ? SMALL_GUARD_STEP : GUARD_STEP));
    }
    if (rules.codeExact && rules.metalResist !== false) {
        for (const id of traitSet) {
            const row = METAL_RESIST[id];
            if (!row)
                continue;
            for (const key of ELEMENTS)
                resistances[key] = Math.min(200, (resistances[key] ?? 0) + row.element);
            for (const key of ["confusion", "paralysis", "poison", "suddenDeath"])
                if (row.status)
                    statusResistances[key] = Math.min(200, (statusResistances[key] ?? 0) + row.status);
        }
    }
    const actions = actionIds
        .map((id) => catalog.get(id))
        .filter(Boolean)
        .map((row) => parseEntry(row))
        .filter((action) => !(rules.noInstantKo && isInstantKo(action)));
    return {
        id: monster.id,
        name: variant ? `${monster.name} (${variant.label})` : monster.name,
        family: monster.family,
        rank: monster.rank,
        variant: options.variant ?? null,
        only: Boolean(variant?.actions),
        size,
        defaultSize: monster.large ? "L" : "S",
        slots: size === "L" ? 2 : 1,
        level,
        plusValue,
        personality: personality.name,
        boosters: [...boosters],
        extras: extraTrees.map((tree) => ({ key: tree.key, name: tree.name })),
        accessory: accessory ? { id: accessory.id, name: accessory.name, stats: Object.fromEntries(STATS.map((stat) => [stat, accessoryStat(stat)])) } : null,
        accessoryTraits,
        card: options.card ?? null,
        skill: innate ? { name: innate.name, upgradedFrom: chain.slice(0, chain.indexOf(innate)).map((tree) => tree.name) } : null,
        stats,
        plus,
        resistances,
        statusResistances,
        actionsPerTurn,
        statCut: cut,
        traits: traitSet,
        actions,
    };
}
