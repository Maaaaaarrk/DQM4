// @ts-nocheck
import { buildMonster } from "./build.js";
import { runBattle } from "./battle.js";
import { loadRoster } from "./load.js";
import { RULES } from "./battle.js";
const templates = new Map();
const TEMPLATE_CACHE = 6000;
let rules = undefined ?? {};
const applyBattle = (b) => { for (const [k, v] of Object.entries(b ?? {})) {
    if (k.includes(".")) {
        const [a, c] = k.split(".");
        RULES[a] = { ...RULES[a], [c]: v };
    }
    else
        RULES[k] = v;
} };
applyBattle(rules.battle);
export function currentRules() {
    return rules;
}
export function setRules(next) {
    rules = next ?? {};
    applyBattle(rules.battle);
    templates.clear();
}
const LINEAGE_STATS = ["hp", "mp", "attack", "defence", "agility", "wisdom"];
export function parseLineage(text) {
    const values = String(text).split(".").map(Number);
    if (values.length !== 6 || values.some((v) => !Number.isFinite(v)))
        throw new Error(`bad lineage field: ${text}`);
    return Object.fromEntries(LINEAGE_STATS.map((stat, i) => [stat, values[i]]));
}
export function templateFor(key) {
    let template = templates.get(key);
    if (template)
        return template;
    const [id, size, boosters, variant, loadout, personality, own, crafted, off, lin, plusField, realField, pointsField] = key.split("|");
    const treePoints = pointsField ? new Map(pointsField.split(",").map((x) => { const [k, v] = x.split("="); return [k, Number(v)]; })) : null;
    const lineage = lin ? parseLineage(lin) : null;
    const plus = plusField !== undefined && plusField !== "" ? Number(plusField) : null;
    const [realStats, realMaxText] = (realField ?? "").split("!");
    const realNoClamp = realMaxText !== undefined;
    const realMaxHp = realMaxText ? Number(realMaxText) : null;
    const realBase = realStats ? parseLineage(realStats) : null;
    const [card, accessory] = loadout ? loadout.split("~") : [];
    const roster = loadRoster();
    const species = roster.monster(id);
    const trees = boosters ? boosters.split("+") : [];
    const dropInnate = own === "0" && trees.length > 0;
    const monster = dropInnate ? { ...species, skill: trees[0] } : species;
    if (templates.size >= TEMPLATE_CACHE)
        templates.clear();
    template = buildMonster(monster, {
        size,
        boosters: dropInnate ? trees.slice(1) : trees,
        personality: personality ? roster.personality(personality) : undefined,
        accessoryTraits: crafted ? crafted.split("+") : [],
        actionsOff: off ? off.split(",") : [],
        variant: variant || undefined,
        card: card || undefined,
        accessory: accessory || undefined,
        rules: lineage || plus !== null || realBase ? { ...rules, ...(lineage ? { lineage } : {}), ...(plus !== null ? { plus } : {}), ...(realBase ? { realBase } : {}), ...(realNoClamp ? { realNoClamp, realMaxHp } : {}) } : rules,
        level: rules.level,
        treePoints,
        scaleGrowth: rules.scaleGrowth === true,
    });
    templates.set(key, template);
    return template;
}
export function runJobs(jobs) {
    return jobs.map(([a, b, seed, keep, extra]) => {
        const usage = keep ? new Map() : null;
        const result = runBattle(a.map(templateFor), b.map(templateFor), { ...(extra ?? {}), seed, usage });
        return {
            winner: result.winner,
            rounds: result.rounds,
            hpA: result.hpA,
            hpB: result.hpB,
            usage: usage ? [...usage] : null,
            ...(result.byRound ? { byRound: result.byRound } : {}),
        };
    });
}
export { runBattle, RULES };
