// @ts-nocheck
export const ATTRIBUTES = {
    火: "fire",
    水: "water",
    風: "wind",
    地: "earth",
    爆発: "explosion",
    氷結: "freeze",
    電撃: "thunder",
    光: "light",
    闇: "darkness",
};
export const FAMILIES = {
    スライム: "slime",
    ドラゴン: "dragon",
    自然: "nature",
    魔獣: "beast",
    物質: "material",
    悪魔: "demon",
    ゾンビ: "undead",
};
const STAGE_STATS = {
    攻撃力: "attack",
    守備力: "defence",
    すばやさ: "agility",
    かしこさ: "wisdom",
    息ダメージ軽減: "breath",
    耐性: "resistance",
};
const NAMED_STATS = {
    攻撃力: "attack",
    守備力: "defence",
    すばやさ: "agility",
    かしこさ: "wisdom",
};
export function span(text) {
    const parts = String(text).split("-");
    if (parts.length === 2 && parts[0] !== "" && parts[1] !== "") {
        return { min: Number(parts[0]), max: Number(parts[1]) };
    }
    const value = Number(text);
    return { min: value, max: value };
}
export function parseChance(text) {
    const trimmed = String(text ?? "").trim();
    if (!trimmed)
        return null;
    const values = trimmed.split(",").map(Number);
    if (values.length === 1)
        return { kind: "fixed", rate: values[0] };
    if (values.length === 2)
        return { kind: "range", low: values[0], high: values[1] };
    return { kind: "weights", values };
}
function statusToken(token) {
    const match = /^(.*)補正(?:\((-?\d+)\))?$/.exec(token);
    if (!match)
        return { token, stat: null, stage: null };
    const stage = match[2] == null ? 1 : Number(match[2]);
    return { token, stat: STAGE_STATS[match[1]] ?? null, stage };
}
function sideOf(target) {
    if (target.startsWith("敵"))
        return "enemy";
    if (target === "自分")
        return "self";
    if (target.includes("味方") || target.startsWith("自分以外"))
        return "ally";
    return "other";
}
export function parseEffect(raw) {
    const parts = raw.split(",");
    const head = parts[0];
    if (head === "攻撃" && parts.length >= 5) {
        const hits = span(parts[3]);
        if (parts.length === 5) {
            return { kind: "attack", raw, target: parts[1], side: sideOf(parts[1]), hits, multiplier: span(parts[4]) };
        }
        return {
            kind: "attack",
            raw,
            target: parts[1],
            side: sideOf(parts[1]),
            hits,
            multiplier: span(parts[5]),
            stored: Number(parts[4]),
        };
    }
    if (head === "呪文" && parts.length === 7) {
        return {
            kind: "spell",
            raw,
            target: parts[1],
            side: sideOf(parts[1]),
            pool: parts[2],
            wisdomLow: Number(parts[3]),
            wisdomHigh: Number(parts[4]),
            min: Number(parts[5]),
            max: Number(parts[6]),
        };
    }
    if (head === "ダメージ" && parts.length === 6) {
        return {
            kind: "damage",
            raw,
            target: parts[1],
            side: sideOf(parts[1]),
            hits: span(parts[3]),
            min: Number(parts[4]),
            max: Number(parts[5]),
        };
    }
    if (head === "レベル" && parts.length === 7) {
        return {
            kind: "level",
            raw,
            target: parts[1],
            side: sideOf(parts[1]),
            hits: span(parts[3]),
            add: span(parts[4]),
            coef: Number(parts[5]),
            tail: Number(parts[6]),
        };
    }
    if (head === "ステータスで攻撃" && parts.length === 7) {
        return {
            kind: "statAttack",
            raw,
            target: parts[1],
            side: sideOf(parts[1]),
            stat: NAMED_STATS[parts[3]] ?? null,
            stored: Number(parts[4]),
            hits: span(parts[5]),
            multiplier: span(parts[6]),
        };
    }
    if (head === "消費MP攻撃") {
        return { kind: "spentMp", raw, target: parts[1], side: sideOf(parts[1]), multiplier: Number(parts[3]) };
    }
    if (head === "固定") {
        return {
            kind: "fixed",
            raw,
            target: parts[1],
            side: sideOf(parts[1]),
            min: Number(parts[3]),
            max: Number(parts[4]),
        };
    }
    if (head === "割合") {
        return {
            kind: "portion",
            raw,
            target: parts[1],
            side: sideOf(parts[1]),
            pool: parts[2],
            basis: parts[3],
            fractions: parts.slice(4).map(Number),
        };
    }
    if (head === "防御") {
        return { kind: "defend", raw, target: parts[1], factor: Number(parts[2]) };
    }
    if (head === "系統特攻") {
        return {
            kind: "family",
            raw,
            token: parts[1],
            family: FAMILIES[parts[1]] ?? null,
            other: Number(parts[2]),
            match: Number(parts[3]),
        };
    }
    if (head === "状態変化") {
        const status = statusToken(parts[3]);
        return {
            kind: "status",
            raw,
            target: parts[1],
            side: sideOf(parts[1]),
            mode: parts[2],
            status,
            wisdomLow: parts[4] === "固定確率" ? null : Number(parts[4]),
            wisdomHigh: parts[5] == null || parts[4] === "固定確率" ? null : Number(parts[5]),
        };
    }
    if (head === "即死") {
        return {
            kind: "instant",
            raw,
            target: parts[1],
            side: sideOf(parts[1]),
            fixed: parts[2] === "固定確率",
            wisdomLow: parts[2] === "固定確率" ? null : Number(parts[2]),
            wisdomHigh: parts[3] == null || parts[2] === "固定確率" ? null : Number(parts[3]),
        };
    }
    if (head === "メタル斬り")
        return { kind: "metal", raw };
    return { kind: "raw", raw, head };
}
function chanceRow(entry, index) {
    const key = index === 0 ? "chance" : `chance${index}`;
    const row = entry[key] ?? ["", "", ""];
    return { ally: parseChance(row[0]), enemy: parseChance(row[1]), network: parseChance(row[2]) };
}
export function parseEntry(entry) {
    const effects = (entry.effects ?? []).filter(Boolean).map((raw, index) => ({
        ...parseEffect(raw),
        chance: chanceRow(entry, index),
    }));
    return {
        ...entry,
        attributeKey: ATTRIBUTES[entry.attribute] ?? null,
        attributeKeys: String(entry.attribute ?? "").split(",").map((a) => ATTRIBUTES[a]).filter(Boolean),
        effects,
    };
}
