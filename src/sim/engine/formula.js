// @ts-nocheck
export const STAT_KEYS = ["hp", "mp", "attack", "defence", "agility", "wisdom"];
const ATTACK_STAGE = { "-2": 0.5, "-1": 0.75, 0: 1, 1: 1.25, 2: 1.5 };
const OTHER_STAGE = { "-2": 0.2, "-1": 0.6, 0: 1, 1: 1.4, 2: 1.8 };
export function clampStage(stage) {
    return Math.max(-2, Math.min(2, stage | 0));
}
export function staged(value, stage, stat) {
    const clamped = clampStage(stage);
    if (stat === "defence") {
        if (clamped === 2)
            return value * 1.8 + 16;
        if (clamped === 1)
            return value * 1.4 + 8;
        if (clamped === 0)
            return value;
        if (clamped === -1)
            return value * 0.6;
        return value * 0.2;
    }
    const table = stat === "attack" ? ATTACK_STAGE : OTHER_STAGE;
    return value * table[String(clamped)];
}
export function breathMultiplier(stage) {
    const clamped = Math.max(0, Math.min(2, stage | 0));
    if (clamped === 0)
        return 1;
    if (clamped === 1)
        return 0.5;
    return 0.25;
}
export function resistanceMultiplier(value) {
    return 1 - value / 100;
}
export function sizeFactor(stat, size) {
    if (size !== "L")
        return 1;
    if (stat === "hp" || stat === "mp")
        return 1.5;
    return 1.1;
}
export function grownCap(base, options = {}) {
    const { stat, size = "S", personalitySteps = 0, synthesisProduct = 0, tacticalBonus = 1, } = options;
    const added = Math.ceil((base * synthesisProduct) / 5000);
    const sized = (base + added) * sizeFactor(stat, size) * tacticalBonus;
    return Math.floor(sized) + personalitySteps * 100;
}
export function wisdomSpan(wisdom, low, high, min, max) {
    if (high === low)
        return min;
    const clamped = Math.min(high, Math.max(low, wisdom));
    const across = (clamped - low) / (high - low);
    return min + across * (max - min);
}
export function physicalBase(attack, defence) {
    return Math.max(0, attack / 2 - defence / 4);
}
export function floorBand(low, high, variance) {
    if (variance === "physical") {
        return { low: Math.floor(low * (15 / 16)), high: Math.floor(high * (17 / 16)) };
    }
    if (variance === "spell") {
        return { low: Math.floor(low * 0.95), high: Math.floor(high * 1.05) };
    }
    return { low: Math.floor(low), high: Math.floor(high) };
}
