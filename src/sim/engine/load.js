// @ts-nocheck
import { readFileSync } from "./files.js";
import { dirname, join } from "./files.js";
import { fileURLToPath } from "./files.js";
import { grownCap } from "./formula.js";
import { parseEntry } from "./parse.js";
const root = join(dirname("./engine.js"), "..", "..");
function readJson(path) {
    return JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
}
let catalog;
let roster;
export function loadCatalog() {
    if (catalog)
        return catalog;
    const rows = readJson(join(dirname("./engine.js"), "actions.json"));
    const byId = new Map(rows.map((row) => [row.id, row]));
    catalog = { rows, byId, get: (id) => byId.get(id) ?? null };
    return catalog;
}
export function loadRoster() {
    if (roster)
        return roster;
    const data = join(root, "src", "data", "dqm4");
    const families = new Map(readJson(join(data, "Family.json")).map((row) => [row.FamilyId, row.Identifier]));
    const personalities = readJson(join(data, "Personality.json")).map((row) => ({
        key: row.Key,
        name: row.Name,
        hp: row.Hp,
        mp: row.Mp,
        attack: row.Attack,
        defence: row.Defence,
        agility: row.Agility,
        wisdom: row.Wisdom,
    }));
    const ranks = new Map(readJson(join(data, "Rank.json")).map((row) => [row.RankId, row.Name]));
    const skills = new Map();
    const skillTrees = new Map();
    for (const skill of readJson(join(data, "Skill.json"))) {
        const learns = (skill.Learns ?? []).map((learn) => ({ id: learn.Key, name: learn.Name, points: learn.Points, kind: learn.Kind }));
        skills.set(skill.Key, learns.filter((learn) => learn.kind === "action"));
        skillTrees.set(skill.Key, { key: skill.Key, name: skill.Name, evolution: skill.Evolution ?? null, learns });
    }
    const monsters = readJson(join(data, "Monster.json"))
        .filter((row) => row.Identifier && !String(row.Name).includes("Family ("))
        .map((row) => ({
        id: row.Identifier,
        monsterId: row.MonsterId,
        name: row.Name,
        family: families.get(row.FamilyId) ?? null,
        rank: ranks.get(row.RankId) ?? null,
        traits: (row.Traits ?? []).map((trait) => ({
            id: trait.Key,
            level: trait.Level ?? null,
            largeOnly: trait.LargeOnly === true,
            boss: trait.Boss === true,
        })),
        large: Boolean(row.Large),
        skill: row.Skill ?? null,
        caps: {
            hp: row.MaxHP ?? null,
            mp: row.MaxMP ?? null,
            attack: row.MaxAtt ?? null,
            defence: row.MaxDef ?? null,
            agility: row.MaxAgi ?? null,
            wisdom: row.MaxWis ?? null,
        },
        resistances: row.Resistances
            ? {
                fire: row.Resistances.Fire,
                water: row.Resistances.Water,
                wind: row.Resistances.Wind,
                earth: row.Resistances.Earth,
                explosion: row.Resistances.Explosion,
                freeze: row.Resistances.Freeze,
                thunder: row.Resistances.Thunder,
                light: row.Resistances.Light,
                darkness: row.Resistances.Darkness,
            }
            : null,
        growth: row.GrowthCurves
            ? {
                hp: row.GrowthCurves.HP,
                mp: row.GrowthCurves.MP,
                attack: row.GrowthCurves.Attack,
                defence: row.GrowthCurves.Defence,
                agility: row.GrowthCurves.Agility,
                wisdom: row.GrowthCurves.Wisdom,
            }
            : null,
        statusResistances: row.Resistances
            ? {
                weakness: row.Resistances.Weakness,
                hit: row.Resistances.Hit,
                seal: row.Resistances.Seal,
                drainMp: row.Resistances.DrainMp,
                confusion: row.Resistances.Confusion,
                sleep: row.Resistances.Sleep,
                paralysis: row.Resistances.Paralysis,
                rest: row.Resistances.Rest,
                poison: row.Resistances.Poison,
                suddenDeath: row.Resistances.SuddenDeath,
            }
            : null,
    }));
    roster = {
        monsters,
        personalities,
        skills,
        skillTrees,
        skillByName: (name) => [...skillTrees.values()].find((tree) => tree.name === name) ?? null,
        monster: (id) => monsters.find((monster) => monster.id === id) ?? null,
        personality: (name) => personalities.find((row) => row.name === name || row.key === name) ?? null,
        actionsFor(monster) {
            return skills.get(monster.skill) ?? [];
        },
    };
    return roster;
}
export function fighterFromSpecies(monster, personality, options = {}) {
    const size = options.size ?? (monster.large ? "L" : "S");
    const caps = {};
    for (const stat of ["hp", "mp", "attack", "defence", "agility", "wisdom"]) {
        const base = monster.caps[stat];
        caps[stat] =
            base == null
                ? null
                : grownCap(base, {
                    synthesisProduct: options.synthesisProduct ?? 0,
                    tacticalBonus: options.tacticalBonus ?? 1,
                    stat,
                    size,
                    personalitySteps: personality[stat] ?? 0,
                });
    }
    return {
        id: monster.id,
        name: monster.name,
        family: monster.family,
        personality: personality.name,
        size,
        level: options.level ?? null,
        ...caps,
        maxHp: caps.hp,
        maxMp: caps.mp,
        resistances: monster.resistances,
        stages: { attack: 0, defence: 0, agility: 0, wisdom: 0 },
        breath: 0,
        defend: 0,
        actionId: options.actionId ?? null,
    };
}
let traitTable;
const TRAIT_FILL = [
    ...["スライム", "物質", "ドラゴン", "ゾンビ", "ハテナ"].map((family) => ({
        id: `超${family}キラー`,
        category: "系統キラー",
        phase: "常時",
        percentAlly: null,
        percentEnemy: null,
        effect: `${family === "ハテナ" ? "？？？" : family},3.0,-10`,
    })),
    { id: "光ブレイク大", category: "ガードブレイク", phase: "常時", percentAlly: null, percentEnemy: null, effect: "" },
    { id: "いてつくはどう", category: "行動実行", phase: "ラウンド開始", percentAlly: 5, percentEnemy: 5, effect: "いてつくはどう" },
    { id: "フットワーク", category: "状態変化", phase: "ラウンド開始", percentAlly: 10, percentEnemy: 10, effect: "(すばやさ補正(2)&回避率)" },
    { id: "メタルボディ", category: "メタルボディ", phase: "常時", percentAlly: null, percentEnemy: null, effect: "0.6667,2" },
];
export function loadTraits() {
    if (traitTable)
        return traitTable;
    const rows = readJson(join(dirname("./engine.js"), "traits.json"));
    traitTable = new Map(rows.map((row) => [row.id, row]));
    for (const row of TRAIT_FILL)
        if (!traitTable.has(row.id))
            traitTable.set(row.id, { ...row, filled: true });
    return traitTable;
}
export function loadData(name) {
    return readJson(join(root, "src", "data", "dqm4", `${name}.json`));
}
export function parsedCatalog() {
    const loaded = loadCatalog();
    return loaded.rows.map((row) => parseEntry(row));
}
