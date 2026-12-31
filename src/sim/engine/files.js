// @ts-nocheck
import f0 from "../../data/dqm4/Accessory.json" with { type: "json" };
import f1 from "../../data/dqm4/Family.json" with { type: "json" };
import f2 from "../../data/dqm4/FourSynthesis.json" with { type: "json" };
import f3 from "../../data/dqm4/GrowthCurve.json" with { type: "json" };
import f4 from "../../data/dqm4/Monster.json" with { type: "json" };
import f5 from "../../data/dqm4/MonsterSynthesis.json" with { type: "json" };
import f6 from "../../data/dqm4/Personality.json" with { type: "json" };
import f7 from "../../data/dqm4/Rank.json" with { type: "json" };
import f8 from "../../data/dqm4/ScoutSpot.json" with { type: "json" };
import f9 from "../../data/dqm4/Skill.json" with { type: "json" };
import f10 from "./data/actions.json" with { type: "json" };
import f11 from "./data/ai-tables.json" with { type: "json" };
import f12 from "./data/hp-scale.json" with { type: "json" };
import f13 from "./data/role-banks.json" with { type: "json" };
import f14 from "./data/traits.json" with { type: "json" };
const FILES = {
    "Accessory.json": f0,
    "Family.json": f1,
    "FourSynthesis.json": f2,
    "GrowthCurve.json": f3,
    "Monster.json": f4,
    "MonsterSynthesis.json": f5,
    "Personality.json": f6,
    "Rank.json": f7,
    "ScoutSpot.json": f8,
    "Skill.json": f9,
    "actions.json": f10,
    "ai-tables.json": f11,
    "hp-scale.json": f12,
    "role-banks.json": f13,
    "traits.json": f14,
};
function baseName(path) {
    return String(path).split(/[\\/]/).pop();
}
export function readFileSync(path) {
    const name = baseName(path);
    if (!(name in FILES))
        throw new Error(`missing data file ${name}`);
    return JSON.stringify(FILES[name]);
}
export function join(...parts) {
    return parts.join("/");
}
export function dirname(path) {
    const parts = String(path).split("/");
    parts.pop();
    return parts.join("/") || ".";
}
export function fileURLToPath(url) {
    return String(url);
}
