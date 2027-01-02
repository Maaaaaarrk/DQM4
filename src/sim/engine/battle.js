// @ts-nocheck
import { breathMultiplier, staged } from "./formula.js";
import { BREAK_STEP, SMALL_BREAK_STEP, ALL_BREAK_STEP, GUARD_KEYS } from "./build.js";
import { loadCatalog, loadTraits } from "./load.js";
import { ATTRIBUTES, FAMILIES, parseEntry } from "./parse.js";
import { resolveAction, WORST_OF } from "./resolve.js";
import { readFileSync } from "./files.js";
function headsOf(effects) {
    let h = effects.$h;
    if (h)
        return h;
    h = { $family: effects.find((e) => e.kind === "family"), $special: effects.find((e) => e.kind === "raw" && e.head === "状態変化特攻") };
    for (const e of effects)
        if (e.kind === "raw")
            h[e.head] = true;
    Object.defineProperty(effects, "$h", { value: h, enumerable: false });
    return h;
}
let aiTablesCache = null;
function aiTables() {
    if (aiTablesCache)
        return aiTablesCache;
    const t = JSON.parse(readFileSync("ai-tables.json", "utf8"));
    t.catIndex = new Map(t.categories.map((c, i) => [c.id, i]));
    t.cond = new Map(t.conditions.map((c) => [c.name, c]));
    const RID = new Map(["発動が間に合わない", "全員行動不能であるか", "対象HPがNパーセント以下", "この行動での与ダメージが最大HPのNパーセント以下", "HPダメージ期待値が上位N以上", "HP回復量期待値が上位N以上", "最大HPに対するHP回復量の割合加点", "死亡加算", "殲滅可能", "会心発生率Nパーセント以下", "蘇生効果が有効な対象がいる", "専任回復役_HP", "専任回復役_蘇生", "専任回復役_デバフ解除", "バフの付与が有効である", "デバフの付与が有効である", "バフの解除が有効である", "デバフの解除が有効である", "ステータス変化量が最も多い", "行動者の特性効果が発動する", "対象者が特性を持っている", "即死効果が有効な対象がいる", "MPダメージが有効な対象がいる", "行動順が遅くなる行動である", "消費MPがN以下", "行動者が死亡する行動である", "味方生存者HPがN1パーセント以下がN2以上いる"].map((x, i) => [x, i + 1]));
    for (const c of t.categories) {
        for (const r of c.rules) {
            r.rid = RID.get(r.rule) ?? 0;
            r.N = Number(r.param);
        }
        c.byIntel = [0, 1, 2].map((k) => c.rules.filter((r) => r.levels.includes(k)));
    }
    aiTablesCache = t;
    return t;
}
let actionIndexCache = null;
function actionIndex(id) {
    if (!actionIndexCache)
        actionIndexCache = new Map(loadCatalog().rows.map((r, i) => [r.id, i]));
    return actionIndexCache.get(id) ?? -1;
}
const ENTRIES = new Map();
export const RULES = {
    maxRounds: 10,
    timeoutDraw: true,
    timeoutKills: true,
    pvpHitCap: 999,
    trapsNextRound: true,
    trapFocus: 0.5,
    coverGroup: false,
    coverGroupTypes: ["踊り"],
    coverGroupOnce: false,
    coverFirst: true,
    traitBypass: true,
    pinpointCovered: true,
    pinpointCoveredOnce: false,
    levelTrait: false,
    traitChance: { ときどきまもりの霧: 4, セラピー: 25 },
    baseCrit: 1 / 64,
    baseSpellCrit: 1 / 64,
    baseDodge: 1 / 64,
    spellCritFactor: 2,
    pinchSpellChance: 0.1,
    hitSquad: { 2: 0.75, 3: 0.6, 4: 0.5, 6: 0.4 },
    dazzleMiss: 0.5,
    confusedAlways: true,
    evasionBuff: 0.25,
    poisonShare: 0.06,
    poisonCap: 150,
    wakeOnHit: true,
    chargeFactor: 2,
    spentMpCap: "base",
    burstLast: true,
    kamikazeeMp: 1000,
    selflessTaken: 1,
    selflessPriority: true,
    turnOrder: "agility",
    chanceColumn: "ally",
    resistStagePoints: 25,
    killerStack: null,
    killerAdd: true,
    killerMax: false,
    codeExact: undefined !== "1",
    coverAllEnemyMoves: null,
    autoHealTurnEnd: true,
    code: {
        chargeStat: 25,
        focus: 1.5,
        selflessTaken: 1.25,
        critAgility: 250,
        critWisdom: 200,
        spellCrit: 1.5,
        dodgeCap: 50,
        zeroOne: "random",
        ai: true,
        triggers: true,
        status: true,
        aiStrategy: 0,
        aiTier: 1,
        aiSideStatus: false,
        aiHitChance: true,
        aiCover: true,
        aiWeightOld: false,
        aiExecDecide: true,
        metalKillerKinds: null,
        turnJitter: 0.72,
        priorityFirst: true,
        deathTraitLimit: true,
        surviveHold: true,
        aiIncapOrder: true,
    },
    speedJitter: 0.25,
    prezingShare: "wisdom",
    mpFuture: 0.3,
    touchRoll: "action",
    turns: {
        stage: { attack: [2, 5, "長め"], defence: [4, 7, "短め"], agility: [4, 7, "短め"], wisdom: [4, 7, "短め"], resist: [2, 5, "短め"] },
        sleep: [2, 5, "普通"],
        paralysis: [2, 5, "短め"],
        confusion: [2, 5, "長め"],
        seal: [4, 7, "短め"],
        critSeal: [4, 7, "長め"],
        dazzle: [2, 5, "長め"],
        bounce: [4, 7, "長め"],
        evasion: [4, 7, "長め"],
        breath: [4, 7, "短め"],
    },
    coop: {
        bondRate: 0.006,
        bondCap: Infinity,
        attackBond: 30,
        attackBondSkip: [],
        cheerPoints: 35,
        rageFill: 0.15,
        reviveRounds: 2,
        reviveHp: 0.5,
        endOnWipe: true,
        endless: true,
        massacre: null,
        rageTaken: false,
        loneRandomStrikes: true,
        friendlyBonus: "all",
        partyHits: true,
        snappyBase: 13500,
        snappyFrenzy: true,
        buffBonus: true,
        ordered: true,
        maxRounds: null,
        codeExact: true,
    },
};
const DAMAGE_KINDS = new Set(["attack", "spell", "damage", "level", "statAttack", "spentMp", "fixed", "portion"]);
const COUNT_WEIGHTS = { 固定: [1], 長め: [1, 2, 2, 3], 普通: [3, 2, 2, 1], 短め: [5, 1, 1, 1] };
const STAGE_KEYS = { 攻撃力補正: "attack", 守備力補正: "defence", すばやさ補正: "agility", かしこさ補正: "wisdom", 耐性補正: "resist" };
const AILMENTS = {
    眠り: { key: "sleep", resist: "sleep" },
    マヒ: { key: "paralysis", resist: "paralysis" },
    混乱: { key: "confusion", resist: "confusion" },
    休み: { key: "stun", resist: "rest" },
    毒: { key: "poison", resist: "poison" },
    呪文封じ: { key: "seal", resist: "seal" },
    息封じ: { key: "breathSeal", resist: "seal" },
    会心封じ: { key: "critSeal", resist: "seal" },
    幻惑: { key: "dazzle", resist: "hit" },
};
const BAD = ["sleep", "paralysis", "confusion", "stun", "poison", "seal", "breathSeal", "critSeal", "dazzle"];
const FAMILY_OF = { ...FAMILIES, "？？？": "boss", ハテナ: "boss" };
export function probePower(template, target) {
    return runBattle([template], [target], { probe: true }).power[0];
}
export function rng(seed) {
    let a = seed >>> 0;
    const next = () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    next.int = (low, high) => low + Math.floor(next() * (high - low + 1));
    next.pick = (list) => list[Math.floor(next() * list.length)];
    next.chance = (p) => next() < p;
    return next;
}
let compiledCache;
function catalogRows() {
    if (compiledCache)
        return compiledCache;
    const catalog = loadCatalog();
    const parsed = new Map();
    compiledCache = (id) => {
        if (parsed.has(id))
            return parsed.get(id);
        const row = catalog.get(id);
        const value = row ? parseEntry(row) : null;
        parsed.set(id, value);
        return value;
    };
    return compiledCache;
}
export function compileTraits(ids, column = "ally") {
    const table = loadTraits();
    const t = {
        kotsu: {},
        healKotsu: null,
        dodge: 1,
        dodgeAdd: 0,
        antiDodge: false,
        crit: 1,
        pinchCrit: null,
        spellCrit: 1,
        pinchSpell: null,
        critGuard: false,
        autoHp: null,
        autoMp: null,
        hitSquad: 1,
        killers: [],
        slotKiller: [],
        metalBody: null,
        metalKiller: false,
        touches: [],
        zakiTouch: false,
        miracle: null,
        mpTouch: null,
        insult: null,
        agentOfChaos: false,
        sleepTwitch: false,
        rocket: null,
        hidden: null,
        titForTat: null,
        impulseAttack: null,
        impulseDefence: null,
        backToWall: null,
        collective: false,
        echo: null,
        adrenaline: false,
        trance: false,
        survive: [],
        gamble: null,
        spiky: null,
        bodies: [],
        mpBody: null,
        glowing: null,
        breaks: {},
        allBreak: false,
        battleStart: [],
        roundStart: [],
        roundEnd: [],
        onDeath: [],
        selfRevive: null,
        prayer: false,
        grudge: false,
        nakedAmbition: null,
        bloodlust: false,
        deathSkin: 0,
        typeBreak: new Set(),
        metalBeater: 0,
        weedy: null,
        trueSight: false,
        staticDischarge: null,
        upper: null,
        downer: null,
        reanimate: false,
        stench: 0,
    };
    const seen = new Set();
    for (const id of ids) {
        const row = table.get(id);
        if (!row)
            continue;
        const effect = row.effect ?? "";
        const parts = effect.split(",");
        const pct = (RULES.traitChance?.[id] ?? (column === "network" ? (row.percentNetwork ?? row.percentAlly) : row.percentAlly) ?? 100) / 100;
        const stacks = RULES.traitStack ?? row.grouping !== "まとめる";
        const again = seen.has(row.category === "属性のコツ" ? `${row.category}:${parts[0]}` : row.category);
        seen.add(row.category === "属性のコツ" ? `${row.category}:${parts[0]}` : row.category);
        const both = stacks && again;
        switch (row.category) {
            case "属性のコツ":
                {
                    const key = ATTRIBUTES[parts[0]];
                    const prev = t.kotsu[key];
                    t.kotsu[key] = both && prev ? { mp: prev.mp * Number(parts[1]), damage: prev.damage * Number(parts[2]) } : { mp: Number(parts[1]), damage: Number(parts[2]) };
                }
                break;
            case "回復のコツ":
                t.healKotsu = both && t.healKotsu ? { mp: t.healKotsu.mp * Number(parts[0]), heal: t.healKotsu.heal * Number(parts[1]) } : { mp: Number(parts[0]), heal: Number(parts[1]) };
                break;
            case "みかわしアップ":
                t.dodge = both ? t.dodge * Number(parts[0]) : Math.max(t.dodge, Number(parts[0]));
                t.dodgeAdd += Number(parts[0]) - 1;
                break;
            case "アンチみかわしアップ":
                t.antiDodge = true;
                break;
            case "会心UP":
                t.crit = both ? t.crit * Number(parts[0]) : Math.max(t.crit, Number(parts[0]));
                break;
            case "ひんしで会心":
                t.pinchCrit = parts.map(Number);
                break;
            case "魔力の暴走UP":
                t.spellCrit = both ? t.spellCrit * Number(parts[0]) : Math.max(t.spellCrit, Number(parts[0]));
                break;
            case "ひんしで魔力の暴走":
                t.pinchSpell = parts.map(Number);
                break;
            case "会心ガード":
                t.critGuard = true;
                break;
            case "自動回復": {
                const [low, high, cap, hpShare, mpShare] = parts.map(Number);
                if (hpShare)
                    t.autoHp = stacks && t.autoHp ? { ...t.autoHp, cap: t.autoHp.cap + cap, share: t.autoHp.share + hpShare / 100 } : { low, high, cap, share: hpShare / 100 };
                if (mpShare)
                    t.autoMp = stacks && t.autoMp ? { ...t.autoMp, cap: t.autoMp.cap + cap, share: t.autoMp.share + mpShare / 100 } : { low, high, cap, share: mpShare / 100 };
                break;
            }
            case "れんぞく":
                t.hitSquad = Math.max(t.hitSquad, Number(parts[0]));
                break;
            case "系統キラー": {
                const killer = { family: FAMILY_OF[parts[0]] ?? parts[0], factor: Number(parts[1]), resist: Number(parts[2]) };
                const same = t.killers.findIndex((k) => k.family === killer.family);
                const stack = RULES.killerStack ?? row.grouping !== "まとめる";
                if (same >= 0 && !stack) {
                    if (killer.factor > t.killers[same].factor)
                        t.killers[same] = killer;
                }
                else
                    t.killers.push(killer);
                break;
            }
            case "消費ＭＰ減":
                t.mpCut = both ? (t.mpCut ?? 1) * Number(parts[0]) : Math.min(t.mpCut ?? 1, Number(parts[0]));
                break;
            case "スロット数キラー":
                t.slotKiller.push({ slots: Number(parts[0]), factor: Number(parts[1]) });
                break;
            case "メタルボディ":
                t.metalBody = { damage: Number(parts[0]), mp: Number(parts[1]) };
                break;
            case "メタルキラー":
                t.metalKiller = true;
                break;
            case "状態変化攻撃":
                t.touches.push({ token: effect, rate: pct });
                break;
            case "ザキ攻撃":
                t.zakiTouch = true;
                break;
            case "ミラクル攻撃":
                t.miracle = { share: Number(parts[0]), cap: Number(parts[2]) };
                break;
            case "マホトラ攻撃":
                t.mpTouch = pct;
                break;
            case "状態変化キラー":
                t.insult = Number(parts.at(-1));
                break;
            case "きょうせんし":
                t.agentOfChaos = true;
                break;
            case "ねがえり":
                t.sleepTwitch = true;
                break;
            case "ロケットスタート":
                t.rocket = both && t.rocket ? [t.rocket[0], t.rocket[1] * Number(parts[1]), t.rocket[2] * Number(parts[2])] : parts.map(Number);
                break;
            case "秘めたるチカラ":
                t.hidden = parts.map(Number);
                break;
            case "しっぺがえし":
                t.titForTat = new Set(parts);
                break;
            case "HPが一定割合以下で与ダメージアップ":
                t.impulseAttack = both && t.impulseAttack ? { ...t.impulseAttack, factor: t.impulseAttack.factor * Number(parts[1]) } : { share: Number(parts[0]) / 100, factor: Number(parts[1]) };
                break;
            case "HPが一定割合以下で被ダメージダウン":
                t.impulseDefence = both && t.impulseDefence ? { ...t.impulseDefence, factor: t.impulseDefence.factor * Number(parts[1]) } : { share: Number(parts[0]) / 100, factor: Number(parts[1]) };
                break;
            case "背水の陣":
                t.backToWall = both && t.backToWall ? t.backToWall * Number(parts[0]) : Number(parts[0]);
                break;
            case "物理攻撃全体化":
                t.collective = true;
                break;
            case "やまびこ":
                t.echo = both && t.echo ? { ...t.echo, rate: 1 - (1 - t.echo.rate) * (1 - pct) } : { rate: pct, mp: Number(parts[0]) };
                break;
            case "ファイターズハイ":
                t.adrenaline = true;
                break;
            case "マジシャンズハイ":
                t.trance = true;
                break;
            case "くじけぬ心":
                t.survive.push({ rate: pct, once: effect === "1" });
                break;
            case "ギャンブルボディ":
                t.gamble = both && t.gamble ? 1 - (1 - t.gamble) * (1 - pct) : pct;
                break;
            case "やいばのボディ":
                t.spiky = both && t.spiky ? t.spiky * Number(parts[0]) : Number(parts[0]);
                break;
            case "ボディ":
                t.bodies.push({ token: effect, rate: pct });
                break;
            case "マホキテボディ":
                t.mpBody = both && t.mpBody ? 1 - (1 - t.mpBody) * (1 - pct) : pct;
                break;
            case "悪い効果無効":
                t.glowing = both && t.glowing ? 1 - (1 - t.glowing) * (1 - pct) : pct;
                break;
            case "ガードブレイク": {
                if (id === "全ガードブレイク")
                    t.allBreak = true;
                else {
                    const tier = /^(.*)ブレイク(大|小)$/.exec(id);
                    const key = tier ? GUARD_KEYS[tier[1]] : null;
                    const step = tier?.[2] === "小" ? SMALL_BREAK_STEP : BREAK_STEP;
                    if (key)
                        t.breaks[key] = stacks ? (t.breaks[key] ?? 0) + step : Math.max(t.breaks[key] ?? 0, step);
                }
                break;
            }
            case "徒手空拳":
                t.nakedAmbition = { crit: Number(parts[0]), spell: Number(parts[1]) };
                break;
            case "バトルマニア":
                t.bloodlust = true;
                break;
            case "デスボディ":
                t.deathSkin = both ? 1 - (1 - t.deathSkin) * (1 - pct) : Math.max(t.deathSkin, pct);
                break;
            case "指定行動タイプ時にガードブレイク":
                t.typeBreak.add(effect);
                break;
            case "メタルハンター":
                t.metalBeater = both ? t.metalBeater + Number(parts[0]) : Math.max(t.metalBeater, Number(parts[0]));
                break;
            case "状態変化吸収":
                t.weedy = { rate: pct, tokens: parts };
                break;
            case "心眼":
                t.trueSight = true;
                break;
            case "状態変化感染":
                t.staticDischarge = { rate: pct, token: effect };
                break;
            case "状態変化付与強化": {
                const m = /^\((.*)\),\((.*)\),(\d+)$/.exec(effect);
                if (m) {
                    const entry = { turns: Number(m[3]), extras: m[2].split("&"), list1: m[1] };
                    if (m[1].includes("(-1)"))
                        t.downer = entry;
                    else
                        t.upper = entry;
                }
                break;
            }
            case "再生":
                t.reanimate = true;
                break;
            case "死の瘴気":
                t.stench = both ? 1 - (1 - t.stench) * (1 - pct) : Math.max(t.stench, pct);
                break;
            case "状態変化":
                if (row.phase === "戦闘開始")
                    t.battleStart.push({ id, rate: pct, token: effect });
                else if (row.phase === "ラウンド開始") {
                    const [token, below] = effect.split(/,(?=\d+$)/);
                    t.roundStart.push({ id, rate: pct, token, below: below ? Number(below) / 100 : null, once: Boolean(below) });
                }
                break;
            case "行動実行":
            case "偶数ラウンド行動実行":
            case "奇数ラウンド行動実行":
            case "対象の状態を見て行動実行": {
                const parity = row.category.startsWith("偶数") ? 0 : row.category.startsWith("奇数") ? 1 : null;
                const entry = { id, rate: pct, action: parts[0], parity, watch: row.category === "対象の状態を見て行動実行", limit: Number(parts[1]) || 0 };
                if (row.phase === "ラウンド開始")
                    t.roundStart.push(entry);
                else if (row.phase === "ラウンド終了")
                    t.roundEnd.push(entry);
                else if (row.phase === "死亡時" || row.phase === "死亡後") {
                    if (id === "根に持つタイプ")
                        t.grudge = true;
                    else
                        t.onDeath.push(entry);
                }
                else if (row.phase === "死亡時自己蘇生")
                    t.selfRevive = entry;
                else if (row.phase === "味方死亡時蘇生")
                    t.prayer = true;
                break;
            }
            default:
                break;
        }
    }
    return t;
}
function ailing(f) {
    return f.status.poison > 0 || f.status.stun || f.status.sleep > 0 || f.status.confusion > 0 || f.status.paralysis > 0;
}
const AI_NAMED = new Set(["攻撃", "マダンチョ", "マダンテ", "メタル斬り", "魔神斬り", "魔神乱打", "みなごろし", "いやしの雨", "みがわり", "ハッスルダンス"]);
const EXCLUDE = -100000000;
function aiCategory(action) {
    if (action._aiCat != null)
        return action._aiCat;
    const T = aiTables();
    const idx = actionIndex(action.id);
    let name;
    if (idx < 0 || idx >= 229)
        name = "共通判定";
    else if (AI_NAMED.has(action.id))
        name = action.id;
    else {
        const main = action.effects[0];
        switch (action.category) {
            case "攻撃":
                name = "ベース_HPダメージ";
                break;
            case "回復":
                name = "ベース_HP回復";
                break;
            case "状態回復":
                name = "ベース_デバフ解除";
                break;
            case "蘇生":
                name = "ベース_蘇生";
                break;
            case "弱体":
                if (main?.kind === "instant" || (main?.kind === "raw" && main.head === "メガンテ即死"))
                    name = "ベース_即死";
                else if (main?.kind === "raw" && main.head === "MP吸収ダメージ")
                    name = "ベース_MPダメージ";
                else if (main?.kind === "status" && main.mode === "付与")
                    name = "ベース_デバフ付与";
                else if (main?.kind === "status")
                    name = "ベース_バフ解除";
                else
                    name = "ベース_防御系";
                break;
            case "援護":
                name = "ベース_バフ付与";
                break;
            default: name = "ベース_防御系";
        }
    }
    action._aiCat = T.catIndex.get(name);
    return action._aiCat;
}
export function aiStrategyFromMoves(actions) {
    const T = aiTables();
    let best = 0;
    let bestSum = -Infinity;
    for (let s = 0; s < 4; s += 1) {
        const sum = actions.reduce((a, x) => a + (T.categories[aiCategory(x)]?.base?.[2]?.[s] ?? 0), 0);
        if (sum > bestSum) {
            best = s;
            bestSum = sum;
        }
    }
    return best;
}
export function runBattle(teamA, teamB, options = {}) {
    const random = rng(options.seed ?? 1);
    const row = catalogRows();
    const log = options.log ? [] : null;
    const usage = options.usage ?? null;
    const onHit = options.onHit ?? null;
    const onAction = options.onAction ?? null;
    let round = 0;
    const resistGainCache = new Map();
    const make = (template, side, index) => {
        const column = RULES.chanceColumn ?? "ally";
        const cache = (template.compiledBy ??= {});
        let traits = cache[column] ?? (cache[column] = compileTraits(template.traits, column));
        if (traits.nakedAmbition && !template.accessory) {
            traits = { ...traits, crit: traits.crit * traits.nakedAmbition.crit, spellCrit: traits.spellCrit * traits.nakedAmbition.spell };
        }
        const f = {
            t: template,
            name: template.name,
            side,
            index,
            slots: template.slots,
            family: template.family,
            level: template.level,
            maxHp: template.stats.hp,
            hp: template.stats.hp,
            maxMp: template.stats.mp,
            mp: template.stats.mp,
            base: { attack: template.stats.attack, defence: template.stats.defence, agility: template.stats.agility, wisdom: template.stats.wisdom },
            attack: template.stats.attack,
            defence: template.stats.defence,
            agility: template.stats.agility,
            wisdom: template.stats.wisdom,
            stages: { attack: 0, defence: 0, agility: 0, wisdom: 0, resist: 0 },
            stageTurns: { attack: 0, defence: 0, agility: 0, wisdom: 0, resist: 0 },
            breath: 0,
            breathTurns: 0,
            resistances: template.resistances,
            statusResistances: template.statusResistances,
            status: { sleep: 0, paralysis: 0, confusion: 0, stun: false, poison: 0, poisonLevel: 0, seal: 0, breathSeal: 0, critSeal: 0, dazzle: 0, bounce: 0, breathBounce: 0, mist: 0, charge: false, coopCharge: false, focus: false, reraise: false, evasion: 0, cover: false },
            defend: 0,
            used: new Set(),
            tr: traits,
            alive: true,
            power: 0,
            dealt: 0,
        };
        return f;
    };
    const A = teamA.map((template, index) => make(template, 0, index));
    const B = teamB.map((template, index) => make(template, 1, index));
    if (options.start) {
        for (const [list, rows] of [[A, options.start.A], [B, options.start.B]]) {
            (rows ?? []).forEach((s, i) => {
                const f = list[i];
                if (!f || !s)
                    return;
                if (s.hp != null)
                    f.hp = Math.max(0, Math.min(f.maxHp, s.hp));
                if (s.mp != null)
                    f.mp = Math.max(0, Math.min(f.maxMp, s.mp));
                if (f.hp <= 0)
                    f.alive = false;
            });
        }
    }
    const sides = [A, B];
    const living = (list) => list.filter((f) => f.alive);
    const coop = options.coop ? setupCoop(options.coop) : null;
    const kills = [0, 0];
    const alliesOf = (f) => (coop && f.side === 0 ? coop.reps : sides[f.side]);
    const enemiesOf = (f) => (coop && f.side === 1 ? coop.parties.map((p) => (p.alive ? random.pick(p.members) : p.members[0])) : sides[1 - f.side]);
    function setupCoop(setup) {
        const SHARED = ["hp", "maxHp", "mp", "maxMp", "alive", "status", "stages", "stageTurns", "breath", "breathTurns"];
        const ids = [...new Set(setup.partyOf)];
        const parties = ids.map((id) => {
            const members = A.filter((f) => setup.partyOf[f.index] === id);
            const first = members[0];
            const pool = {
                id,
                members,
                hp: members.reduce((s, f) => s + f.hp, 0),
                maxHp: members.reduce((s, f) => s + f.maxHp, 0),
                mp: members.reduce((s, f) => s + f.mp, 0),
                maxMp: members.reduce((s, f) => s + f.maxMp, 0),
                alive: true,
                status: first.status,
                stages: first.stages,
                stageTurns: first.stageTurns,
                breath: 0,
                breathTurns: 0,
                down: 0,
                wipes: 0,
                bond: 0,
                dealt: 0,
                hpLost: 0,
            };
            for (const f of members) {
                f.party = pool;
                for (const key of SHARED)
                    Object.defineProperty(f, key, { get: () => pool[key], set: (v) => (pool[key] = v), configurable: true });
            }
            return pool;
        });
        const boss = B[0];
        const charge = setup.conditions["共闘_ちからため"];
        const state = {
            parties,
            reps: parties.map((p) => p.members[0]),
            boss,
            data: setup.boss,
            bondPoints: setup.bondPoints,
            rage: setup.conditions["共闘_激怒状態"],
            wither: setup.conditions["共闘_激萎え状態"],
            chargeFactor: 1 + (charge?.values[0] ?? 50) / 100,
            rageWeights: setup.rageWeights,
            gauge: 0,
            level: 0,
            enraged: 0,
            exhausted: 0,
            exhaustedNow: false,
            peakLevel: 0,
            table: setup.boss.actions,
            pointer: setup.boss.start === "ランダム" ? random.int(0, 9) : Number(setup.boss.start) || 0,
            bond: 0,
            bars: 0,
            casts: {},
            mult() {
                return Math.min(RULES.coop.bondCap, 1 + state.bond * RULES.coop.bondRate);
            },
            taken() {
                let f = 1;
                if (RULES.coop.rageTaken && state.enraged > 0 && state.level > 0)
                    f *= state.rage.values[2 * (state.level - 1) + 1] / 100;
                if (state.exhaustedNow)
                    f *= state.wither.values[1] / 100;
                return f;
            },
            dealt() {
                return state.enraged > 0 && state.level > 0 ? state.rage.values[2 * (state.level - 1)] / 100 : 1;
            },
            addBond(party, points) {
                if (!points)
                    return;
                state.bond += points;
                if (party)
                    party.bond += points;
            },
            addRage(amount) {
                if (state.enraged > 0 || state.exhaustedNow || state.exhausted > 0)
                    return;
                state.gauge += amount;
            },
        };
        return state;
    }
    const note = (text) => log?.push(`R${round} ${text}`);
    function refresh(f) {
        let boost = 1;
        if (f.tr.hidden) {
            const [r1, m1, r2, m2] = f.tr.hidden;
            if (round >= r2)
                boost = m2;
            else if (round >= r1)
                boost = m1;
        }
        f.attack = f.base.attack * boost;
        f.defence = f.base.defence * boost;
        f.agility = f.base.agility * boost;
        f.wisdom = f.base.wisdom * boost;
    }
    function wisdomOf(f) {
        return staged(f.wisdom, f.stages.wisdom, "wisdom");
    }
    function pickChance(chance) {
        if (!chance)
            return chance;
        return chance[RULES.chanceColumn ?? "ally"] ?? chance.ally;
    }
    function rateFrom(chance, effect, actor) {
        if (!chance)
            return 1;
        if (chance.kind === "fixed")
            return chance.rate / 100;
        if (chance.kind === "range") {
            const low = effect?.wisdomLow;
            const high = effect?.wisdomHigh;
            if (low == null || high == null || high === low)
                return chance.low / 100;
            const w = Math.min(high, Math.max(low, wisdomOf(actor)));
            return (chance.low + ((w - low) / (high - low)) * (chance.high - chance.low)) / 100;
        }
        return (chance.values?.[0] ?? 100) / 100;
    }
    function fullBreak(actor) {
        return actor.tr.allBreak || Boolean(actor.acting && actor.tr.typeBreak.has(actor.acting.type));
    }
    function resistFactor(actor, target, key, ignore) {
        if (coop && target === coop.boss && key && (target.statusResistances?.[key] ?? 0) >= 255)
            return 0;
        if (ignore || !key)
            return 1;
        let value = (target.statusResistances?.[key] ?? 0) + resistStage(target);
        if (actor) {
            value -= actor.tr.breaks[key] ?? 0;
            if (fullBreak(actor))
                value -= ALL_BREAK_STEP;
            if (codeOn()) {
                let bane = 0;
                for (const killer of actor.tr.killers)
                    if (killer.family === target.family)
                        bane = Math.min(bane, killer.resist);
                value += bane;
            }
            else
                for (const killer of actor.tr.killers)
                    if (killer.family === target.family)
                        value += killer.resist;
        }
        return Math.max(0, Math.min(1.5, 1 - value / 100));
    }
    function turns(kind, stat = null) {
        const [low, high, weighting] = stat ? RULES.turns[kind][stat] : RULES.turns[kind];
        const weights = COUNT_WEIGHTS[weighting];
        if (!weights || weights.length !== high - low + 1)
            return random.int(low, high);
        let pick = random() * weights.reduce((a, b) => a + b, 0);
        for (let i = 0; i < weights.length; i += 1) {
            pick -= weights[i];
            if (pick < 0)
                return low + i;
        }
        return high;
    }
    function setStage(f, stat, step) {
        if (stat === "breath") {
            f.breath = Math.max(0, Math.min(2, f.breath + step));
            f.breathTurns = turns("breath");
            return;
        }
        f.stages[stat] = Math.max(-2, Math.min(2, f.stages[stat] + step));
        f.stageTurns[stat] = turns("stage", stat);
    }
    function clearGood(f) {
        for (const stat of Object.keys(f.stages))
            if (f.stages[stat] > 0)
                f.stages[stat] = 0;
        f.breath = 0;
        f.status.bounce = 0;
        f.status.breathBounce = 0;
        f.status.mist = 0;
        f.status.charge = false;
        f.status.focus = false;
        f.status.evasion = 0;
        f.status.cover = false;
    }
    function clearBad(f, keys = BAD) {
        if (keys === BAD || keys.includes("debuff"))
            f.status.defOne = 0;
        for (const key of keys) {
            if (key === "stun")
                f.status.stun = false;
            else if (key === "poison") {
                f.status.poison = 0;
                f.status.poisonLevel = 0;
            }
            else if (key === "debuff") {
                for (const stat of Object.keys(f.stages))
                    if (f.stages[stat] < 0)
                        f.stages[stat] = 0;
            }
            else
                f.status[key] = 0;
        }
    }
    function applyToken(actor, target, token, rate, ignoreResist, reflected = false, extra = true) {
        if (!target.alive)
            return false;
        if (codeStatus())
            return applyTokenCode(actor, target, token, rate, ignoreResist);
        const inner = token.replace(/^\((.*)\)$/, "$1");
        const pieces = inner.split("&");
        let landed = false;
        let boosted = null;
        for (const piece of pieces) {
            const stageMatch = /^(.*補正)(?:\((-?\d+)\))?$/.exec(piece);
            if (stageMatch) {
                const step = stageMatch[2] == null ? 1 : Number(stageMatch[2]);
                const name = stageMatch[1];
                if (name === "息ダメージ軽減補正") {
                    const before = target.breath;
                    setStage(target, "breath", step);
                    if (target.breath !== before)
                        landed = true;
                    continue;
                }
                const stat = STAGE_KEYS[name];
                if (!stat)
                    continue;
                if (step < 0) {
                    if (target.side !== actor?.side && target.tr.glowing && random.chance(target.tr.glowing))
                        continue;
                    if (!random.chance(rate * resistFactor(actor, target, "weakness", ignoreResist)))
                        continue;
                }
                else if (!random.chance(rate))
                    continue;
                const before = target.stages[stat];
                setStage(target, stat, step);
                if (target.stages[stat] === before)
                    continue;
                const boost = actor
                    ? step > 0 && target.side === actor.side
                        ? actor.tr.upper
                        : step < 0 && target.side !== actor.side
                            ? actor.tr.downer
                            : null
                    : null;
                if (boost) {
                    target.stageTurns[stat] = Math.max(target.stageTurns[stat], boost.turns);
                    boosted = boost;
                }
                landed = true;
                continue;
            }
            const ailment = AILMENTS[piece.replace(/\(.*\)$/, "")];
            if (ailment) {
                if (target.side === actor?.side)
                    continue;
                if (shrouded(actor, target))
                    continue;
                if (target.tr.glowing && random.chance(target.tr.glowing))
                    continue;
                if (!random.chance(rate * resistFactor(actor, target, ailment.resist, ignoreResist)))
                    continue;
                const key = ailment.key;
                if (key === "stun")
                    target.status.stun = true;
                else if (key === "poison") {
                    target.status.poison = 99;
                    target.status.poisonLevel = Math.max(target.status.poisonLevel, piece.includes("(2)") ? 2 : 1);
                }
                else if (key === "sleep" || key === "paralysis" || key === "confusion")
                    target.status[key] = turns(key);
                else if (key === "dazzle")
                    target.status.dazzle = turns("dazzle");
                else
                    target.status[key] = turns(key === "critSeal" ? "critSeal" : "seal");
                landed = true;
                note(`${target.name} gets ${piece}`);
                if (!reflected && actor && actor.side !== target.side && target.tr.titForTat?.has(piece) && actor.alive) {
                    applyToken(target, actor, piece, 1, false, true);
                }
                continue;
            }
            if (piece === "守備力１" && codeOn()) {
                if (target.side === actor?.side)
                    continue;
                if (target.tr.glowing && random.chance(target.tr.glowing))
                    continue;
                if (!random.chance(rate * resistFactor(actor, target, "weakness", ignoreResist)))
                    continue;
                target.status.defOne = 1;
                landed = true;
                note(`${target.name}'s defence drops to 1`);
                continue;
            }
            if (!random.chance(rate))
                continue;
            if (piece === "呪文反射")
                target.status.bounce = turns("bounce");
            else if (piece === "息反射")
                target.status.breathBounce = turns("bounce");
            else if (piece === "全行動無効")
                target.status.mist = 1;
            else if (piece === "共闘_ちからため")
                target.status.coopCharge = true;
            else if (piece === "ちからため")
                target.status.charge = true;
            else if (piece === "集中" && codeOn())
                target.status.focus = true;
            else if (piece === "回避率")
                target.status.evasion = turns("evasion");
            else if (piece === "リザオラル") {
                target.status.reraise = true;
                target.reraiseBy = actor;
            }
            else if (piece === "みがわり") {
                target.status.cover = true;
                target.coverAt = ++coverSerial;
            }
            else
                continue;
            landed = true;
        }
        if (boosted && extra && target.alive) {
            const bonus = random.pick(boosted.extras);
            if (applyToken(actor, target, bonus, 1, false, false, false))
                note(actor.name + " adds " + bonus + " to " + target.name);
        }
        return landed;
    }
    function heal(target, amount) {
        if (!target.alive || amount <= 0)
            return 0;
        const before = target.hp;
        target.hp = Math.min(target.maxHp, target.hp + Math.floor(amount));
        return target.hp - before;
    }
    function revive(target, share) {
        if (target.alive || target.noRevive)
            return false;
        target.alive = true;
        target.hp = Math.max(1, Math.floor(target.maxHp * share));
        note(`${target.name} revives at ${target.hp}`);
        return true;
    }
    function reviveShare(effect, actor) {
        const parts = effect.raw.split(",");
        const low = Number(parts[2]);
        const high = Number(parts[3]);
        const min = Number(parts[4]);
        const max = Number(parts[5]);
        if (!(high > low))
            return min;
        const w = Math.min(high, Math.max(low, wisdomOf(actor)));
        return min + ((w - low) / (high - low)) * (max - min);
    }
    function die(target, killer, overkill) {
        if (codeTrig())
            return dieCode(target, killer, overkill);
        const traitless = Boolean(target.traitlessHit);
        for (const rule of traitless ? [] : target.tr.survive) {
            const key = `survive:${rule.once}`;
            if (rule.once && target.used.has(key))
                continue;
            if (random.chance(rule.rate)) {
                if (rule.once)
                    target.used.add(key);
                target.hp = 1;
                note(`${target.name} hangs on at 1 HP`);
                return;
            }
        }
        target.alive = false;
        target.deaths = (target.deaths ?? 0) + 1;
        kills[1 - target.side] += 1;
        target.hp = 0;
        clearBad(target, [...BAD, "debuff"]);
        clearGood(target);
        for (const stat of Object.keys(target.stages))
            target.stages[stat] = 0;
        note(`${target.name} falls`);
        if (target.party) {
            target.party.wipes += 1;
            target.party.downSince = round;
        }
        if (!target.status.reraise)
            for (const f of target.party ? target.party.members : [target]) {
                for (const entry of f.tr.onDeath)
                    runTraitAction(f, entry, { killer, overkill, dying: true });
            }
        (target.party ?? target).overkillStore = 0;
        if (killer && killer.alive && killer.side !== target.side && target.tr.grudge && !target.used.has("grudge")) {
            target.used.add("grudge");
            applyToken(target, killer, "(休み&攻撃力補正(-2)&守備力補正(-2)&すばやさ補正(-2)&かしこさ補正(-2))", 1, true);
        }
        if (target.status.reraise) {
            target.status.reraise = false;
            revive(target, RULES.prezingShare === "wisdom" ? reviveShare({ raw: "蘇生,自分,1,1999,0.1,0.5" }, target) : RULES.prezingShare);
            return;
        }
        if (!traitless && target.tr.selfRevive && random.chance(target.tr.selfRevive.rate)) {
            const action = row(target.tr.selfRevive.action);
            const effect = action?.effects.find((e) => e.kind === "raw" && e.head === "蘇生");
            revive(target, effect ? reviveShare(effect, target) : 0.3);
            return;
        }
        for (const ally of living(alliesOf(target))) {
            if (!ally.tr.prayer || ally.used.has("prayer"))
                continue;
            ally.used.add("prayer");
            revive(target, reviveShare({ raw: "蘇生,味方単体,1,1999,0.1,0.5" }, ally));
            return;
        }
        if (target.tr.reanimate)
            target.reanimateAt = round + 2;
    }
    function dieCode(target, killer, overkill) {
        const traitless = Boolean(target.traitlessHit);
        for (const rule of target.tr.survive) {
            const key = `survive:${rule.once}`;
            if (rule.once && target.used.has(key))
                continue;
            if (random.chance(rule.rate)) {
                if (rule.once)
                    target.used.add(key);
                target.hp = 1;
                target.holdAt = holdToken;
                note(`${target.name} hangs on at 1 HP`);
                return;
            }
        }
        const despair = target.status.despair > 0;
        const reraise = target.status.reraise && !despair;
        target.alive = false;
        target.deaths = (target.deaths ?? 0) + 1;
        kills[1 - target.side] += 1;
        target.hp = 0;
        if (codeStatus())
            csClearAll(target);
        else {
            clearBad(target, [...BAD, "debuff"]);
            clearGood(target);
            for (const stat of Object.keys(target.stages))
                target.stages[stat] = 0;
        }
        target.status.reraise = false;
        note(`${target.name} falls`);
        if (!reraise) {
            for (const entry of target.tr.onDeath) {
                const a = row(entry.action);
                const enemySide = a?.effects.some((e) => e.side === "enemy" || (e.kind === "raw" && (e.raw.split(",")[1] ?? "").startsWith("敵")));
                if (traitless && enemySide)
                    continue;
                if (RULES.code.deathTraitLimit !== false && entry.limit > 0) {
                    const k = `death:${entry.id}`;
                    const n = target.usedCount?.get(k) ?? 0;
                    if (n >= entry.limit)
                        continue;
                    (target.usedCount ??= new Map()).set(k, n + 1);
                }
                if (deathQueue)
                    deathQueue.push([target, entry, { killer, overkill, dying: true }]);
                else
                    runTraitAction(target, entry, { killer, overkill, dying: true });
            }
            if (!traitless && killer && killer.alive && killer.side !== target.side && target.tr.grudge && !target.used.has("grudge")) {
                target.used.add("grudge");
                applyToken(target, killer, "(休み&攻撃力補正(-2)&守備力補正(-2)&すばやさ補正(-2)&かしこさ補正(-2))", 1, true);
            }
        }
        if (despair) {
            target.noRevive = true;
            return;
        }
        if (reraise) {
            revive(target, RULES.prezingShare === "wisdom" ? reviveShare({ raw: "蘇生,自分,1,1999,0.1,0.5" }, target) : RULES.prezingShare);
            return;
        }
        if (target.tr.selfRevive && random.chance(target.tr.selfRevive.rate)) {
            const action = row(target.tr.selfRevive.action);
            const effect = action?.effects.find((e) => e.kind === "raw" && e.head === "蘇生");
            revive(target, effect ? reviveShare(effect, target) : 0.3);
            return;
        }
        for (const ally of living(alliesOf(target))) {
            if (!ally.tr.prayer || ally.used.has("prayer"))
                continue;
            ally.used.add("prayer");
            revive(target, reviveShare({ raw: "蘇生,味方単体,1,1999,0.1,0.5" }, ally));
            return;
        }
        if (target.tr.reanimate)
            target.reanimateAt = round + 2;
    }
    function hurt(target, amount, source) {
        if (!target.alive)
            return 0;
        if (amount < 0)
            return -heal(target, -amount);
        const dealt = Math.floor(amount);
        if (dealt <= 0)
            return 0;
        if (codeOn() && RULES.code.surviveHold !== false && holdToken && target.holdAt === holdToken && target.hp - dealt < 1) {
            const kept = Math.max(0, target.hp - 1);
            target.hp -= kept;
            if (log)
                note(`${target.name} holds on at 1 HP`);
            if (source && source.side !== target.side)
                source.dealt += kept;
            return dealt;
        }
        if (dealt > target.hp) {
            const holder = target.party ?? target;
            holder.overkillStore = (holder.overkillStore ?? 0) + (dealt - Math.max(0, target.hp));
        }
        target.hp -= dealt;
        if (log)
            note(`${target.name} takes ${dealt} damage`);
        if (source && codeStatus())
            codeWake(target);
        else if (source && RULES.wakeOnHit && target.status.sleep > 0) {
            target.status.sleep = 0;
            note(`${target.name} wakes up`);
        }
        const endless = coop && target === coop.boss && RULES.coop.endless;
        const landed = endless ? dealt : Math.min(dealt, dealt + Math.min(0, target.hp));
        if (endless && target.hp <= 0) {
            coop.killRound ??= round;
            coop.bars += Math.ceil(-target.hp / target.maxHp + 1e-9) || 1;
            target.hp += Math.ceil(-target.hp / target.maxHp + 1e-9) * target.maxHp || target.maxHp;
            if (target.hp <= 0)
                target.hp = target.maxHp;
        }
        if (source && source.side !== target.side)
            source.dealt += landed;
        if (coop && target === coop.boss && source?.side === 0)
            target.lastHitBy = actionSerial;
        if (coop && target.party)
            target.party.hpLost += landed;
        if (coop && target === coop.boss && source && source.side === 0) {
            if (source.party)
                source.party.dealt += landed;
            coop.addRage(landed / (target.maxHp * RULES.coop.rageFill));
        }
        if (target.hp <= 0 && coop?.deferKo && target.party) {
            coop.deferKo.set(target.party, coop.deferKo.get(target.party) ?? { target, source });
            return dealt;
        }
        if (target.hp <= 0) {
            die(target, source, -target.hp);
            if (!target.alive && source && source.side !== target.side)
                source.killed = true;
        }
        return dealt;
    }
    function hpShare(f) {
        return f.hp / f.maxHp;
    }
    function damageFactor(actor, target, action, effect) {
        let factor = 1;
        const kotsu = actor.tr.kotsu[action.attributeKey];
        if (kotsu)
            factor *= kotsu.damage;
        let baneAdd = 0;
        let baneMult = 1;
        for (const killer of actor.tr.killers) {
            if (killer.family !== target.family)
                continue;
            baneAdd += killer.factor - 1;
            baneMult *= killer.factor;
        }
        let baneMax = 1;
        for (const killer of actor.tr.killers)
            if (killer.family === target.family)
                baneMax = Math.max(baneMax, killer.factor);
        factor *= RULES.killerMax ? baneMax : RULES.killerAdd ? 1 + baneAdd : baneMult;
        for (const killer of actor.tr.slotKiller)
            if (killer.slots === target.slots)
                factor *= killer.factor;
        if (actor.tr.rocket)
            factor *= round <= actor.tr.rocket[0] ? actor.tr.rocket[1] : actor.tr.rocket[2];
        if (actor.tr.backToWall)
            factor *= 1 + (actor.tr.backToWall - 1) * (1 - hpShare(actor));
        if (actor.tr.impulseAttack && hpShare(actor) <= actor.tr.impulseAttack.share)
            factor *= actor.tr.impulseAttack.factor;
        if (actor.tr.insult && ailing(target))
            factor *= actor.tr.insult;
        const special = headsOf(action.effects).$special;
        if (special) {
            const parts = special.raw.split(",");
            const hit = target.status.poison > 0 || target.status.paralysis > 0;
            factor *= hit ? Number(parts[3]) : Number(parts[2]);
        }
        if (target.tr.impulseDefence && hpShare(target) <= target.tr.impulseDefence.share)
            factor *= target.tr.impulseDefence.factor;
        if (target.status.cover && target.side !== actor.side)
            factor *= RULES.selflessTaken;
        if (target.tr.metalBody && !actor.tr.metalKiller)
            factor *= target.tr.metalBody.damage;
        if (target.tr.metalBody && actor.tr.metalBeater)
            factor *= 1 + actor.tr.metalBeater;
        if (effect.kind === "attack" && actor.status.charge)
            factor *= RULES.chargeFactor;
        if (coop) {
            if (actor.status.coopCharge)
                factor *= coop.chargeFactor;
            if (actor.side === 0 && target === coop.boss)
                factor *= coop.mult() * coop.taken();
            else if (actor.side === 0 && target.side === 0 && (target.party !== actor.party || RULES.coop.friendlyBonus === "all") && RULES.coop.friendlyBonus)
                factor *= coop.mult();
            if (actor === coop.boss)
                factor *= coop.dealt();
        }
        return factor;
    }
    function resistStage(target) {
        return (target.stages?.resist ?? 0) * RULES.resistStagePoints;
    }
    function targetView(actor, target, shift = 0) {
        const breaks = actor.tr.breaks;
        const drop = fullBreak(actor) ? ALL_BREAK_STEP : 0;
        let familyDrop = 0;
        for (const killer of actor.tr.killers)
            if (killer.family === target.family)
                familyDrop -= killer.resist;
        const stage = resistStage(target) + shift * RULES.resistStagePoints;
        const any = drop || familyDrop || stage || Object.keys(breaks).length;
        if (!any)
            return target;
        const view = Object.create(target);
        const resistances = {};
        for (const [key, value] of Object.entries(target.resistances ?? {})) {
            resistances[key] = value - (breaks[key] ?? 0) - drop - familyDrop + stage;
        }
        view.resistances = resistances;
        return view;
    }
    function critRate(actor) {
        if (actor.status.critSeal > 0)
            return 0;
        let mult = actor.tr.crit;
        if (actor.tr.pinchCrit) {
            if (hpShare(actor) <= 0.25)
                mult = Math.max(mult, actor.tr.pinchCrit[1]);
            else if (hpShare(actor) <= 0.5)
                mult = Math.max(mult, actor.tr.pinchCrit[0]);
        }
        return RULES.baseCrit * mult;
    }
    function spellCritRate(actor) {
        let mult = actor.tr.spellCrit;
        if (actor.tr.pinchSpell && RULES.pinchSpellChance) {
            const pinch = hpShare(actor) <= 0.25 ? actor.tr.pinchSpell[1] : hpShare(actor) <= 0.5 ? actor.tr.pinchSpell[0] : 0;
            return Math.max(RULES.baseSpellCrit * mult, Math.min(1, pinch * RULES.pinchSpellChance));
        }
        if (actor.tr.pinchSpell) {
            if (hpShare(actor) <= 0.25)
                mult = Math.max(mult, actor.tr.pinchSpell[1]);
            else if (hpShare(actor) <= 0.5)
                mult = Math.max(mult, actor.tr.pinchSpell[0]);
        }
        return RULES.baseSpellCrit * mult;
    }
    function codeOn() {
        return Boolean(RULES.codeExact) && (!coop || RULES.coop.codeExact !== false);
    }
    function squadOf(actor, action, damage) {
        if (!(actor.tr.hitSquad > 1) || !damage)
            return 1;
        if (!codeOn())
            return action.id === "攻撃" && !damage.target?.includes("ランダム") ? actor.tr.hitSquad : 1;
        const one = !damage.hits || (damage.hits.min === 1 && damage.hits.max === 1);
        return damage.kind === "attack" && damage.side === "enemy" && damage.target === "敵単体" && one ? actor.tr.hitSquad : 1;
    }
    const STAGE_GV = { attack: [25, 0], defence: [40, 8], agility: [40, 0], wisdom: [40, 0] };
    const roundHalf = (x) => (x < 0 ? Math.trunc(x - 0.0001) : Math.trunc(x + 0.0001));
    function hiddenFactor(f) {
        if (!f.tr.hidden)
            return 1;
        const [r1, m1, r2, m2] = f.tr.hidden;
        return round >= r2 ? m2 : round >= r1 ? m1 : 1;
    }
    function codeStat(f, stat, raw = false) {
        let v = f.base[stat];
        if (raw)
            return v;
        const h = hiddenFactor(f);
        if (h !== 1)
            v = Math.max(1, roundHalf(v * h));
        const s = Math.max(-2, Math.min(2, f.stages[stat] ?? 0));
        if (s) {
            const [gv, add] = STAGE_GV[stat];
            v = Math.max(1, roundHalf(v * (1 + (s * gv) / 100)));
            if (s > 0 && add)
                v = Math.max(1, v + add * s);
        }
        if (stat === "attack" && f.status.charge)
            v = Math.max(1, roundHalf(v * (1 + RULES.code.chargeStat / 100)));
        if (stat === "defence" && f.status.defOne > 0)
            v = 1;
        return v;
    }
    function codePinch(f, values) {
        if (!values)
            return 1;
        const hp = hpAtAction(f);
        if (hp <= Math.trunc(f.maxHp * 0.25 + 1e-5))
            return values[1];
        if (hp <= Math.trunc(f.maxHp / 2))
            return values[0];
        return 1;
    }
    function codeCritRate(actor) {
        if (actor.status.critSeal > 0)
            return 0;
        return ((codeStat(actor, "agility") / RULES.code.critAgility) * actor.tr.crit * codePinch(actor, actor.tr.pinchCrit)) / 100;
    }
    function codeSpellCritRate(actor) {
        if (actor.status.critSeal > 0)
            return 0;
        return ((codeStat(actor, "wisdom") / RULES.code.critWisdom) * actor.tr.spellCrit * codePinch(actor, actor.tr.pinchSpell)) / 100;
    }
    function codeDodge(actor, target, action) {
        if (target.status.sleep > 0 || target.status.paralysis > 0 || target.status.stun)
            return 0;
        if (codeStatus() && target.status.confusion > 0)
            return 0;
        if (actor.tr.antiDodge || actor.status.focus)
            return 0;
        if (headsOf(action.effects)["心眼回避無効"] === true)
            return 0;
        const pct = ((codeStat(target, "agility") - codeStat(actor, "agility") + 50) / 50) * (1 + target.tr.dodgeAdd) * (target.status.evasion > 0 ? 2 : 1);
        return Math.max(0, Math.min(RULES.code.dodgeCap, pct)) / 100;
    }
    function codeLand(p, rate, teamSize, n) {
        if (!p)
            return 0;
        const q = Math.max(0, Math.min(1, p * rate));
        return 1 - Math.pow(1 - q, 1 / Math.max(1, teamSize * n));
    }
    const clampR = (r) => Math.max(-100, Math.min(200, r));
    function codeResist(actor, target, action, spellCrit, shift = 0) {
        const keys = WORST_OF[action.id] ?? (action.attributeKeys?.length ? action.attributeKeys : action.attributeKey ? [action.attributeKey] : []);
        if (!keys.length)
            return 1;
        let R = Infinity;
        for (const key of keys) {
            let r = target.resistances?.[key] ?? 0;
            if (r >= 255)
                r = 100;
            else {
                r = clampR(r + ((target.stages?.resist ?? 0) + shift) * RULES.resistStagePoints);
                r = clampR(r - (actor.tr.breaks[key] ?? 0) - (fullBreak(actor) ? ALL_BREAK_STEP : 0));
                let bane = 0;
                for (const killer of actor.tr.killers)
                    if (killer.family === target.family)
                        bane = Math.min(bane, killer.resist);
                if (bane < 0)
                    r = clampR(r + bane);
                if (spellCrit && r > 0)
                    r = 0;
            }
            R = Math.min(R, r);
        }
        return (100 - R) / 100;
    }
    function hasAnyAilment(target, list) {
        return list
            .replace(/^\((.*)\)$/, "$1")
            .split("&")
            .some((p) => {
            const key = AILMENTS[p.replace(/\(.*\)$/, "")]?.key;
            return key === "stun" ? target.status.stun : key ? target.status[key] > 0 : false;
        });
    }
    function codeChain(actor, target, action, effect, crit, spellCrit, shift = 0) {
        let m = 1;
        let bane = 0;
        for (const killer of actor.tr.killers)
            if (killer.family === target.family)
                bane = Math.max(bane, killer.factor);
        if (bane > 0)
            m *= bane;
        const family = headsOf(action.effects).$family;
        if (family)
            m *= target.family === family.family || target.family === family.token ? family.match : family.other;
        for (const killer of actor.tr.slotKiller)
            if (killer.slots === target.slots)
                m *= killer.factor;
        if (actor.tr.insult && ailing(target))
            m *= actor.tr.insult;
        const special = headsOf(action.effects).$special;
        if (special) {
            const parts = special.raw.split(",");
            m *= hasAnyAilment(target, parts[1]) ? Number(parts[3]) : Number(parts[2]);
        }
        if (actor.tr.backToWall)
            m *= (actor.tr.backToWall - 1) * (1 - (hpAtAction(actor) - 1) / Math.max(1, actor.maxHp - 1)) + 1;
        if (actor.tr.rocket) {
            const r = round - (headsOf(action.effects)["設置"] === true ? 1 : 0);
            m *= actor.tr.rocket[0] < r ? actor.tr.rocket[2] : actor.tr.rocket[1];
        }
        if (actor.tr.impulseAttack && hpAtAction(actor) / actor.maxHp <= actor.tr.impulseAttack.share)
            m *= actor.tr.impulseAttack.factor;
        const kotsu = actor.tr.kotsu[action.attributeKey];
        if (kotsu)
            m *= kotsu.damage;
        if (actor.status.focus)
            m *= RULES.code.focus;
        if (codeStatus()) {
            if (actor.status.rage > 0)
                m *= 1.25;
            if (actor.status.breathUp > 0 && action.type === "ブレス")
                m *= 2.5;
        }
        const killerKinds = RULES.code.metalKillerKinds;
        if (target.tr.metalBody && !(actor.tr.metalKiller && (!killerKinds || killerKinds.includes(effect.kind))))
            m *= target.tr.metalBody.damage;
        if (codeTrig() && target.tr.spiky && target.side !== actor.side && contactMove(action))
            m *= target.tr.spiky;
        if (target.tr.critGuard)
            m *= crit || spellCrit ? 0 : 1.1;
        if (target.tr.impulseDefence && hpAtAction(target) / target.maxHp <= target.tr.impulseDefence.share)
            m *= target.tr.impulseDefence.factor;
        if (action.type === "ブレス")
            m *= breathMultiplier(target.breath);
        const bypass = RULES.code.coverBypassTaken !== false && (actor.tr.trueSight || headsOf(action.effects)["心眼回避無効"] === true);
        if (target.status.cover && target.side !== actor.side && !bypass)
            m *= RULES.code.selflessTaken;
        if (coop) {
            if (actor.status.coopCharge)
                m *= coop.chargeFactor;
            if (actor.side === 0 && target === coop.boss)
                m *= coop.mult() * coop.taken();
            else if (actor.side === 0 && target.side === 0 && (target.party !== actor.party || RULES.coop.friendlyBonus === "all") && RULES.coop.friendlyBonus)
                m *= coop.mult();
            if (actor === coop.boss)
                m *= coop.dealt();
        }
        if ((target.defend ?? 0) > 0) {
            const sure = headsOf(action.effects)["心眼回避無効"] === true;
            const eye = actor.tr.trueSight && actor.side !== target.side && !(actor.status.confusion > 0) && !(actor.status.sleep > 0);
            if (!sure && !eye)
                m *= target.defend;
        }
        if (effect.kind !== "fixed")
            m *= codeResist(actor, target, action, spellCrit, shift);
        if (spellCrit)
            m *= RULES.code.spellCrit;
        return m;
    }
    function codeWindow(actor, target, action, effect, o = {}) {
        const crit = Boolean(o.crit);
        let base;
        let vlo = 0;
        let vhi = 0;
        let am = 1;
        const span = (lo, hi) => {
            if (lo === hi)
                return [lo, 0];
            const mid = (lo + hi) * 0.5;
            return [mid, mid !== 0 ? (hi - mid) / mid : 0];
        };
        switch (effect.kind) {
            case "attack": {
                const A = codeStat(actor, "attack", crit);
                const D = crit ? 0 : codeStat(target, "defence");
                base = ((crit ? 2 * A : A) - D * 0.5) * 0.5;
                if (effect.stored != null) {
                    am = effect.stored;
                    vlo = 1 - effect.multiplier.min;
                    vhi = effect.multiplier.max - 1;
                }
                else {
                    am = effect.multiplier.min;
                    vlo = vhi = 0.0625;
                }
                break;
            }
            case "spell": {
                const w = codeStat(actor, "wisdom");
                const { wisdomLow: w0, wisdomHigh: w1, min: d0, max: d1 } = effect;
                base = w1 - w0 < 1 ? d1 : ((Math.min(w1, Math.max(w0, w)) - w0) / (w1 - w0)) * (d1 - d0) + d0;
                vlo = vhi = 0.05;
                break;
            }
            case "damage":
                [base, vlo] = span(effect.min, effect.max);
                vhi = vlo;
                break;
            case "fixed":
                [base, vlo] = span(effect.min, effect.max + (effect.min !== effect.max ? 1 : 0));
                vhi = vlo;
                break;
            case "level": {
                const add = effect.coef * (actor.level + 1);
                if (effect.add.min === effect.add.max) {
                    base = effect.add.min + add;
                    vlo = vhi = (effect.tail ?? 0) * 0.01;
                }
                else {
                    [base, vlo] = span(effect.add.min + add, effect.add.max + add);
                    vhi = vlo;
                }
                break;
            }
            case "statAttack": {
                if (!effect.stat)
                    return null;
                const A = codeStat(actor, effect.stat);
                const D = Math.trunc(codeStat(target, "defence") * (effect.stored ?? 0));
                base = (A - D * 0.5) * 0.5;
                am = effect.multiplier.min;
                vlo = vhi = 0.0625;
                break;
            }
            case "spentMp":
                base = (o.spent ?? actor.mp) * effect.multiplier;
                break;
            default:
                return null;
        }
        base = Math.max(0, base);
        const mult = am * codeChain(actor, target, action, effect, crit, Boolean(o.spellCrit), o.shift ?? 0) * (o.boom ?? 1);
        const a0 = mult * base;
        let lo;
        let hi;
        if (a0 < 0) {
            hi = Math.min(a0 - vlo * a0, -1);
            lo = Math.min(a0 + vhi * a0, hi);
        }
        else {
            lo = Math.max(a0 - vlo * a0, 0);
            hi = Math.max(a0 + vhi * a0, lo);
        }
        const n = Math.max(1, o.n ?? 1);
        const cap = coop ? (action.damageLimit > 0 ? action.damageLimit * 100 : 99999) : action.damageLimit > 0 ? action.damageLimit : RULES.pvpHitCap || 999;
        if (globalThis.__hitProbe && coop && target === coop.boss)
            globalThis.__hitProbe.push({ move: action.english ?? action.id, base, mult, round, atk: actor.name });
        return { lo: lo / n, hi: hi / n, mult, cap, base };
    }
    function codeFlat(actor, action, effect, mult) {
        if (!mult)
            return 0;
        const sign = mult > 0 ? 1 : -1;
        let add = 0;
        if (actor.tr.metalBeater && (effect.kind === "attack" || (effect.kind === "statAttack" && effect.stat === "attack")))
            add += (actor.level + 1) * actor.tr.metalBeater * sign;
        if (action.effects.some((e) => e.kind === "metal"))
            add += sign;
        return add;
    }
    function codeFigures(actor, target, action, effect, options = {}) {
        const w = codeWindow(actor, target, action, effect, { crit: options.crit, spent: options.spentMp ?? actor.mp, shift: options.resistShift ?? 0 });
        if (!w)
            return null;
        const flat = codeFlat(actor, action, effect, w.mult);
        const clamp = (v) => Math.max(-w.cap, Math.min(w.cap, v));
        const hits = effect.hits ?? { min: 1, max: 1 };
        const low = clamp(Math.trunc(w.lo + flat)) * hits.min;
        const high = clamp(Math.trunc(w.hi + flat)) * hits.max;
        if (!low && !high)
            return null;
        return { low, high, effect, code: true, result: { damage: { low, high } } };
    }
    function strikeCode(actor, target, action, effect, options = {}) {
        const count = effect.hits && effect.hits.max > 1 ? random.int(effect.hits.min, effect.hits.max) : 1;
        let total = 0;
        for (let h = 0; h < count && target.alive; h += 1)
            total += codeHit(actor, target, action, effect, options);
        return total;
    }
    function codeHit(actor, target, action, effect, options) {
        if (!target.alive)
            return 0;
        if (shrouded(actor, target))
            return 0;
        const enemy = target.side !== actor.side;
        const physical = action.type === "物理";
        const n = options.squadN ?? 1;
        const dodgeable = effect.kind === "attack" || (effect.kind === "statAttack" && effect.stat === "attack");
        if (dodgeable && enemy) {
            let miss = codeDodge(actor, target, action);
            if (actor.status.dazzle > 0)
                miss = codeStatus() ? (contactMove(action) ? 1 - (1 - miss) * 0.38 : miss) : 1 - (1 - miss) * (1 - RULES.dazzleMiss);
            if (random.chance(miss)) {
                note(`${actor.name} misses ${target.name}`);
                return 0;
            }
            if (target.tr.gamble && random.chance(target.tr.gamble)) {
                note(`${target.name} shrugs it off`);
                return 0;
            }
        }
        let crit = false;
        if (effect.kind === "attack") {
            const gamble = gambleWeights(action);
            if (gamble) {
                const pick = random() * (gamble.miss + gamble.hit + gamble.crit);
                if (pick < gamble.miss) {
                    note(`${actor.name} whiffs`);
                    return 0;
                }
                crit = pick >= gamble.miss + gamble.hit;
            }
            else
                crit = Boolean(options.forceCrit) || random.chance(codeCritRate(actor));
        }
        let spellCrit = false;
        const spellish = effect.kind === "spell" || action.type === "呪文";
        if (spellish && enemy && actor.trapCrit != null)
            spellCrit = actor.trapCrit;
        else if (spellish && enemy) {
            if (actor.spellCritAt !== actionSerial) {
                actor.spellCritAt = actionSerial;
                actor.spellCritHit = random.chance(codeSpellCritRate(actor));
                if (actor.spellCritHit && actor.tr.trance)
                    setStage(actor, "wisdom", 2);
            }
            spellCrit = actor.spellCritHit;
        }
        let boom = 1;
        if (RULES.code.boomerang !== false && headsOf(action.effects)["ブーメラン"] === true) {
            const k = (actor.boomN = (actor.boomN ?? 0) + 1);
            boom = k >= 1 && k <= 4 ? 1 - 0.2 * k : 0.2;
        }
        const w = codeWindow(actor, target, action, effect, { crit, spellCrit, spent: options.spent, n, boom });
        if (!w)
            return 0;
        let amount = Math.trunc(w.lo + (w.hi - w.lo) * random());
        let jitter = 0;
        if (n > 1 && amount > 0) {
            jitter = random.int(-1, 2);
            amount += jitter;
        }
        amount = Math.trunc(amount + codeFlat(actor, action, effect, w.mult));
        amount = Math.max(-w.cap, Math.min(w.cap, amount));
        if (w.mult !== 0 && effect.kind !== "fixed" && (n === 1 || (amount === 0 && jitter === 0))) {
            if (effect.side === "enemy") {
                if (amount === 0 && w.mult > 0)
                    amount = RULES.code.zeroOne === "one" ? 1 : random.int(0, 1);
            }
            else if (amount < 1)
                amount = 1;
        }
        if (log && crit)
            note(`${actor.name} lands a critical hit`);
        let back = 0;
        if (!codeTrig() && physical && target.tr.spiky && enemy && amount > 0) {
            back = Math.floor(amount * (1 - target.tr.spiky));
            amount -= back;
        }
        if (codeOn())
            (actor.landed ??= new Map()).set(target, (actor.landed.get(target) ?? 0) + 1);
        const traitless = enemy && headsOf(action.effects)["特性無効"] === true;
        const poisoned = target.status.poison > 0;
        target.traitlessHit = traitless;
        const hpBefore = target.alive ? Math.max(0, target.hp) : 0;
        let dealt;
        try {
            dealt = hurt(target, amount, actor);
        }
        finally {
            target.traitlessHit = false;
        }
        if (actor.tr.stench && poisoned && dealt > 0 && target.alive && enemy && poisonBased(action)) {
            if (random.chance(actor.tr.stench * resistFactor(actor, target, "suddenDeath", false))) {
                note(`${target.name} succumbs to the stench`);
                hurt(target, target.hp, actor);
            }
        }
        if (crit && actor.tr.adrenaline)
            setStage(actor, "attack", 2);
        if (onHit)
            onHit(actor, target, action, { amount, dealt, crit, round, landed: Math.max(0, Math.min(dealt, hpBefore - (target.alive ? Math.max(0, target.hp) : 0))) });
        if (back > 0 && actor.alive)
            hurt(actor, back, target);
        if (codeTrig())
            afterHitCode(actor, target, action, { amount, dealt, traitless, n });
        else if (physical && enemy)
            afterPhysical(actor, target, action, dealt, { traitless, n });
        return dealt;
    }
    const codeAI = () => codeOn() && !coop && RULES.code.ai !== false;
    const codeTrig = () => codeOn() && !coop && RULES.code.triggers !== false;
    const codeStatus = () => codeOn() && !coop && RULES.code.status !== false;
    const COND_FIELD = {
        息ダメージ増加補正: "breathUp", 幻惑: "dazzle", 回避率: "evasion", 毒: "poison", 休み: "stun", 混乱: "confusion", 眠り: "sleep", マヒ: "paralysis",
        守備力１: "defOne", 呪文封じ: "seal", 息封じ: "breathSeal", 会心封じ: "critSeal", 絶望: "despair", リザオラル: "reraise", 呪文反射: "bounce",
        息反射: "breathBounce", 踊り反射: "danceBounce", キラキラ: "shine", 全行動無効: "mist", みがわり: "cover", 集中: "focus", ちからため: "charge", いかり: "rage",
    };
    const BOOL_FIELDS = new Set(["stun", "reraise", "cover", "focus", "charge"]);
    const STATUS_RESIST = { 弱体化: "weakness", 幻惑: "hit", 封じ: "seal", 混乱: "confusion", 眠り: "sleep", マヒ: "paralysis", 休み: "rest", 毒: "poison", 即死: "suddenDeath", MP吸収: "drainMp" };
    const INCAP = ["マヒ", "眠り", "混乱", "休み"];
    const condOf = (name) => aiTables().cond.get(name);
    function csGet(f, name) {
        const stat = STAGE_KEYS[name];
        if (stat)
            return { stage: f.stages[stat] ?? 0, count: f.stages[stat] ? f.stageTurns[stat] ?? 0 : 0 };
        if (name === "息ダメージ軽減補正")
            return { stage: f.breath, count: f.breath ? f.breathTurns : 0 };
        const field = COND_FIELD[name];
        if (!field)
            return { stage: 0, count: 0 };
        if (field === "poison")
            return f.status.poison > 0 ? { stage: f.status.poisonLevel || 1, count: 1 } : { stage: 0, count: 0 };
        if (field === "dazzle")
            return f.status.dazzle > 0 ? { stage: -1, count: f.status.dazzle } : { stage: 0, count: 0 };
        if (BOOL_FIELDS.has(field))
            return f.status[field] ? { stage: 1, count: 1 } : { stage: 0, count: 0 };
        const v = f.status[field] ?? 0;
        return v > 0 ? { stage: 1, count: v } : { stage: 0, count: 0 };
    }
    function csSet(f, name, stage, count) {
        const on = stage !== 0 && count > 0;
        const stat = STAGE_KEYS[name];
        if (stat) {
            f.stages[stat] = on ? stage : 0;
            f.stageTurns[stat] = on ? count : 0;
            return;
        }
        if (name === "息ダメージ軽減補正") {
            f.breath = on ? stage : 0;
            f.breathTurns = on ? count : 0;
            return;
        }
        const field = COND_FIELD[name];
        if (!field)
            return;
        if (field === "poison") {
            f.status.poison = on ? 99 : 0;
            f.status.poisonLevel = on ? stage : 0;
        }
        else if (BOOL_FIELDS.has(field)) {
            if (field === "cover" && on && !f.status.cover)
                f.coverAt = ++coverSerial;
            f.status[field] = on;
        }
        else
            f.status[field] = on ? count : 0;
    }
    const csActive = (f, name) => {
        const s = csGet(f, name);
        return s.stage !== 0 && s.count > 0;
    };
    function csBad(name, stage) {
        const c = condOf(name);
        if (!c)
            return false;
        return c.bad === -1 ? stage < 0 : c.bad === 1;
    }
    function csEntries(token) {
        let e = ENTRIES.get(token);
        if (!e)
            ENTRIES.set(token, (e = Object.freeze(csEntriesParse(token).map(Object.freeze))));
        return e;
    }
    function csEntriesParse(token) {
        const T = aiTables();
        const inner = String(token).replace(/^\((.*)\)$/, "$1");
        const out = [];
        for (const piece of inner.split("&")) {
            if (piece === "良い効果" || piece === "悪い効果") {
                for (const c of T.conditions) {
                    if (c.id >= 29)
                        continue;
                    const st = piece === "良い効果" ? c.good : c.bad;
                    if (st)
                        out.push({ name: c.name, stage: st });
                }
                continue;
            }
            if (piece === "封じ") {
                out.push({ name: "呪文封じ", stage: 1 }, { name: "息封じ", stage: 1 });
                continue;
            }
            if (piece === "反射") {
                out.push({ name: "呪文反射", stage: 1 }, { name: "息反射", stage: 1 }, { name: "踊り反射", stage: 1 });
                continue;
            }
            const m = /^(.*?)(?:\((-?\d+)\))?$/.exec(piece);
            if (!m || !condOf(m[1]))
                continue;
            out.push({ name: m[1], stage: m[2] == null ? 1 : Number(m[2]) });
        }
        return out;
    }
    function csCount(c) {
        const t = aiTables().countTypes[c.countType] ?? { den: 1, num: [1] };
        let k = 0;
        for (const n of t.num) {
            const r = random.int(0, t.den - 1);
            if (n > r)
                break;
            k += 1;
        }
        return Math.min(c.countMin + k, c.countMax);
    }
    function codeAttrR(actor, target, key, element, ignore) {
        let r = (element ? target.resistances : target.statusResistances)?.[key] ?? 0;
        if (r >= 255)
            return 100;
        if (ignore)
            return 0;
        r = clampR(r + (target.stages?.resist ?? 0) * RULES.resistStagePoints);
        if (actor) {
            r = clampR(r - (actor.tr.breaks[key] ?? 0) - (fullBreak(actor) ? ALL_BREAK_STEP : 0));
            let bane = 0;
            for (const killer of actor.tr.killers)
                if (killer.family === target.family)
                    bane = Math.min(bane, killer.resist);
            if (bane < 0)
                r = clampR(r + bane);
        }
        return r;
    }
    const statusKeyOf = (name) => STATUS_RESIST[condOf(name)?.attribute] ?? null;
    function csChance(actor, target, entries, o) {
        const first = entries.find((e) => e.name !== "ターゲット" && csBad(e.name, e.stage));
        const Rs = [];
        const sk = first ? statusKeyOf(first.name) : null;
        if (sk)
            Rs.push(codeAttrR(actor, target, sk, false, o.ignore));
        for (const el of o.attrs ?? [])
            if (el)
                Rs.push(codeAttrR(actor, target, el, true, o.ignore));
        const R = Rs.length ? Math.min(...Rs) : 0;
        const p = Math.max(0, Math.min(1, (o.base ?? 1) * ((100 - R) / 100)));
        return 1 - Math.pow(1 - p, 1 / (Math.max(1, target.slots ?? 1) * Math.max(1, o.reps ?? 1)));
    }
    function csBoost(actor, e) {
        if (!actor)
            return null;
        for (const t of [actor.tr.upper, actor.tr.downer]) {
            if (!t?.list1)
                continue;
            const hit = csEntries(`(${t.list1})`).some((x) => x.name === e.name && x.stage * e.stage > 0 && Math.abs(x.stage) <= Math.abs(e.stage));
            if (hit)
                return t;
        }
        return null;
    }
    function csApply(actor, target, entries, o = {}) {
        if (!target?.alive || !entries.length)
            return false;
        if (o.mode === "enemy") {
            if (!random.chance(csChance(actor, target, entries, o)))
                return false;
            const first = entries.find((e) => e.name !== "ターゲット" && csBad(e.name, e.stage));
            if (first) {
                if (target.status.shine > 0) {
                    note(`${target.name}'s sparkle stops it`);
                    return false;
                }
                if (!o.skipTraits && target.tr.glowing && random.chance(target.tr.glowing)) {
                    note(`${target.name} shrugs off the effect`);
                    return false;
                }
            }
        }
        let landed = false;
        const applied = [];
        let boostTrait = null;
        for (const e of entries) {
            const c = condOf(e.name);
            if (!c || !(STAGE_KEYS[e.name] || e.name === "息ダメージ軽減補正" || COND_FIELD[e.name]))
                continue;
            if (INCAP.includes(e.name)) {
                const cur = INCAP.find((n) => csActive(target, n));
                if (cur && cur !== e.name) {
                    if (INCAP.indexOf(cur) < INCAP.indexOf(e.name))
                        break;
                    csSet(target, cur, 0, 0);
                }
                for (const n of ["みがわり", "息ダメージ増加補正"])
                    if (csActive(target, n))
                        csSet(target, n, 0, 0);
                target.chargeArmed = null;
            }
            const { stage: cur, count: old } = csGet(target, e.name);
            const next = Math.max(c.min, Math.min(c.max, cur + e.stage));
            if (next === 0) {
                if (cur !== 0) {
                    csSet(target, e.name, 0, 0);
                    landed = true;
                }
                continue;
            }
            let count;
            if (o.count != null)
                count = o.count;
            else if ((next > 0 && e.stage < 0) || (next < 0 && e.stage > 0))
                count = old;
            else {
                count = csCount(c);
                const boost = csBoost(actor, e);
                if (boost) {
                    count += boost.turns;
                    boostTrait ??= boost;
                }
                if (cur * e.stage > 0)
                    count = Math.max(count, old);
            }
            if (next === cur && count === old)
                continue;
            csSet(target, e.name, next, count);
            if (actor === target)
                (target.selfApplied ??= {})[e.name] = actionSerial;
            (target.statusSince ??= {})[e.name] = actionSerial;
            if (e.name === "リザオラル")
                target.reraiseBy = actor;
            landed = true;
            applied.push({ name: e.name, stage: next, count });
            note(`${target.name} gets ${e.name}${next !== 1 ? `(${next})` : ""}`);
        }
        if (boostTrait && !o.noExtra && target.alive) {
            const extras = boostTrait.extras.flatMap((x) => csEntries(`(${x})`));
            const pick = extras.length ? extras[random.int(0, extras.length - 1)] : null;
            const immune = pick && csBad(pick.name, pick.stage) && (target.statusResistances?.[statusKeyOf(pick.name)] ?? 0) >= 255;
            if (pick && !immune)
                csApply(actor, target, [pick], { mode: "direct", noExtra: true });
        }
        if (codeTrig() && !o.noCopy && actor && actor !== target && actor.alive && actor.side !== target.side && target.tr.titForTat) {
            for (const a of applied) {
                if (!target.tr.titForTat.has(a.name) || !csBad(a.name, a.stage))
                    continue;
                if ((actor.statusResistances?.[statusKeyOf(a.name)] ?? 0) >= 255)
                    continue;
                csApply(target, actor, [{ name: a.name, stage: a.stage - csGet(actor, a.name).stage }], { mode: "direct", count: a.count, noCopy: true, noExtra: true });
            }
        }
        return landed;
    }
    function csRemove(target, entries) {
        let any = false;
        for (const e of entries) {
            const s = csGet(target, e.name);
            if (s.stage === 0 || s.count <= 0)
                continue;
            if (csBad(e.name, e.stage) !== csBad(e.name, s.stage))
                continue;
            csSet(target, e.name, 0, 0);
            any = true;
        }
        return any;
    }
    function csClearAll(f) {
        for (const c of aiTables().conditions)
            csSet(f, c.name, 0, 0);
        f.chargeArmed = null;
    }
    function csBase(effect, actor, chance = pickChance(effect.chance)) {
        if (!chance)
            return 1;
        if (chance.kind === "fixed")
            return chance.rate / 100;
        if (chance.kind === "range") {
            const x0 = effect.wisdomLow;
            const x1 = effect.wisdomHigh;
            if (x0 == null || x1 == null || x1 <= x0)
                return chance.low / 100;
            const w = actor ? Math.min(x1, Math.max(x0, codeStat(actor, "wisdom"))) : 1;
            return Math.trunc(chance.low + (chance.high - chance.low) * ((w - x0) / (x1 - x0))) / 100;
        }
        return (chance.values?.[0] ?? 100) / 100;
    }
    function applyTokenCode(actor, target, token, rate, ignoreResist) {
        const entries = csEntries(token);
        const enemy = Boolean(actor) && actor.side !== target.side;
        return csApply(actor, target, entries, enemy ? { mode: "enemy", base: rate, ignore: ignoreResist } : { mode: "direct" });
    }
    function endTurnCode(f) {
        if (!f.alive)
            return;
        if (f.status.poison > 0) {
            const c = condOf("毒");
            const lvl = Math.max(1, Math.min(2, f.status.poisonLevel || 1));
            note(`${f.name} suffers from poison`);
            hurt(f, Math.max(1, Math.trunc((f.maxHp * (c?.common[lvl - 1] ?? 6.25)) / 100)), null);
            if (!f.alive)
                return;
        }
        for (const c of aiTables().conditions) {
            if (c.timing !== "最後の行動終了時")
                continue;
            const s = csGet(f, c.name);
            if (s.stage === 0 || s.count <= 0)
                continue;
            if (f.lastActSerial != null && f.selfApplied?.[c.name] === f.lastActSerial)
                continue;
            csSet(f, c.name, s.count - 1 > 0 ? s.stage : 0, s.count - 1);
        }
        if (codeTrig() && RULES.autoHealTurnEnd !== false)
            autoRecover(f);
    }
    function codeWake(target) {
        for (const name of ["眠り", "混乱"]) {
            if (!csActive(target, name) || target.statusSince?.[name] === actionSerial)
                continue;
            if (random.chance(1 - Math.pow(0.5, 1 / Math.max(1, target.slots ?? 1)))) {
                csSet(target, name, 0, 0);
                note(`${target.name} ${name === "眠り" ? "wakes up" : "comes to its senses"}`);
            }
        }
    }
    function codeDrain(dmg, a, b, c) {
        if (!(dmg > 0))
            return 0;
        const heal = Math.round((1 - b / 100 + (2 * b / 100) * random()) * dmg * a);
        const cap = c >= 1 ? Math.min(dmg, c) : dmg;
        return heal > cap ? cap : Math.max(heal, 1);
    }
    function contactMove(action) {
        const e = action.effects[0];
        return e?.kind === "attack" || (e?.kind === "statAttack" && e.stat === "attack");
    }
    function takenFactor(f) {
        let m = 1;
        if (f.tr.metalBody)
            m *= f.tr.metalBody.damage;
        if (f.tr.critGuard)
            m *= 1.1;
        if (f.tr.impulseDefence && hpShare(f) <= f.tr.impulseDefence.share)
            m *= f.tr.impulseDefence.factor;
        if (f.status.cover)
            m *= RULES.code.selflessTaken;
        return m;
    }
    function afterHitCode(actor, target, action, res) {
        const n = Math.max(1, res.n ?? 1);
        const plain = action.id === "攻撃";
        const enemyOf = actor.side !== target.side;
        if (target.alive) {
            if (plain && actor.tr.zakiTouch) {
                const zaki = row("ザキ攻撃");
                const p = rateFrom(pickChance(zaki?.effects[1]?.chance), null, actor) * ((100 - codeAttrR(actor, target, "suddenDeath", false, false)) / 100);
                if (random.chance(1 - Math.pow(1 - Math.max(0, Math.min(1, p)), 1 / (Math.max(1, target.slots) * n)))) {
                    note(`${target.name} is struck down`);
                    hurt(target, target.hp, actor);
                }
            }
            if (target.alive && plain) {
                for (const touch of actor.tr.touches) {
                    if (!target.alive)
                        break;
                    const list = csEntries(touch.token);
                    const one = list.length > 1 ? [list[random.int(0, list.length - 1)]] : list;
                    csApply(actor, target, one, { mode: "enemy", base: touch.rate, reps: n });
                }
            }
        }
        if (res.dealt > 0) {
            for (const e of action.effects) {
                if (e.kind !== "raw" || e.head !== "吸収")
                    continue;
                const [, a, b, c] = e.raw.split(",").map(Number);
                if (headsOf(action.effects)["MP吸収ダメージ"] === true)
                    continue;
                heal(actor, codeDrain(res.amount, a, b, c));
            }
        }
        if (plain) {
            if (actor.tr.weedy && target.alive) {
                const stats = actor.tr.weedy.tokens.filter((k) => STAGE_KEYS[k]);
                const name = stats.length ? stats[random.int(0, stats.length - 1)] : null;
                if (name && csApply(actor, target, [{ name, stage: -1 }], { mode: "enemy", base: actor.tr.weedy.rate, reps: n }))
                    csApply(actor, actor, [{ name, stage: 1 }], { mode: "direct", noExtra: true });
            }
            if (actor.tr.miracle && res.dealt > 0)
                heal(actor, codeDrain(res.amount, actor.tr.miracle.share, 10, actor.tr.miracle.cap));
            if (actor.tr.mpTouch && target.alive) {
                const p = actor.tr.mpTouch * ((100 - codeAttrR(actor, target, "drainMp", false, false)) / 100);
                if (random.chance(1 - Math.pow(1 - Math.max(0, Math.min(1, p)), 1 / (Math.max(1, target.slots) * n)))) {
                    const take = Math.min(target.mp, 10);
                    target.mp -= take;
                    actor.mp = Math.min(actor.maxMp, actor.mp + take);
                }
            }
        }
        if (!contactMove(action) || res.traitless || !actor.alive)
            return;
        void enemyOf;
        const tries = Math.max(1, actor.slots ?? 1);
        for (const body of target.tr.bodies) {
            const list = csEntries(body.token);
            for (let i = 0; i < tries && actor.alive; i += 1)
                if (csApply(target, actor, list, { mode: "enemy", base: body.rate, reps: n, skipTraits: true, noCopy: true }))
                    break;
        }
        if (target.tr.staticDischarge && actor.alive) {
            const list = csEntries(target.tr.staticDischarge.token);
            if (list.some((e) => csActive(target, e.name))) {
                for (let i = 0; i < tries && actor.alive; i += 1)
                    if (csApply(target, actor, list, { mode: "enemy", base: target.tr.staticDischarge.rate, reps: n, skipTraits: true, noCopy: true }))
                        break;
            }
        }
        if (target.tr.mpBody && actor.alive) {
            const p = target.tr.mpBody * ((100 - codeAttrR(target, actor, "drainMp", false, false)) / 100);
            if (random.chance(1 - Math.pow(1 - Math.max(0, Math.min(1, p)), 1 / (tries * n)))) {
                const take = Math.min(actor.mp, 10);
                actor.mp -= take;
                target.mp = Math.min(target.maxMp, target.mp + take);
            }
        }
        const spikyKey = `${actionSerial}|${target.side}|${target.index}`;
        if (RULES.code.spikyOnce && target.tr.spiky && res.dealt > 0 && actor.alive && (actor.spikySeen ??= new Set()).has(spikyKey)) { }
        else if (RULES.code.spikyCounter !== false && target.tr.spiky && res.dealt > 0 && actor.alive) {
            if (RULES.code.spikyOnce)
                actor.spikySeen.add(spikyKey);
            const counter = Math.ceil(res.amount / target.tr.spiky - res.amount) * takenFactor(actor);
            if (counter > 0)
                hurt(actor, Math.trunc(counter), target);
        }
        if (target.tr.deathSkin && actor.alive && actor.hp > 1) {
            const p = Math.max(0, Math.min(1, target.tr.deathSkin * ((100 - codeAttrR(target, actor, "suddenDeath", false, false)) / 100)));
            if (random.chance(1 - Math.pow(1 - p, 1 / n))) {
                note(`${target.name}'s skin drops ${actor.name} to 1 HP`);
                hurt(actor, actor.hp - 1, target);
            }
        }
    }
    function mainClass(action) {
        const e = action.effects[0];
        if (!e)
            return 0;
        if (e.kind === "status" || (e.kind === "raw" && (e.head === "ランダム状態変化付与" || e.head === "ランダム状態変化付与効果")))
            return 1;
        if (e.kind === "defend")
            return 3;
        return 0;
    }
    function codeBucket(action) {
        switch (action.category) {
            case "援護": return 1;
            case "状態回復": return 2;
            case "蘇生": return 3;
            case "回復": return 4;
            case "弱体": return mainClass(action) !== 0 ? 5 : 6;
            case "攻撃": return 6;
            default: return 0;
        }
    }
    function aiIntel(f) {
        const lim = aiTables().intelligence;
        const w = codeStat(f, "wisdom");
        for (let i = lim.length - 1; i >= 0; i -= 1)
            if (w >= lim[i])
                return i;
        return 0;
    }
    const aiCanAct = (f) => f.alive && !(f.status.sleep > 0) && !(f.status.paralysis > 0) && !f.status.stun;
    const aiWeight = (f) => RULES.code.aiWeightOld ? Math.max(1, f.slots ?? 1) * ((Math.max(1, f.t.actionsPerTurn?.max ?? 1) - 1) * 0.8 + 1) : (Math.max(1, f.slots ?? 1) - 1) * 0.8 + 1;
    function aiTargetsOf(actor, action, chosen, effect) {
        const t = effect.target ?? "";
        if (effect.side === "self" || t === "自分")
            return [actor];
        const allies = living(alliesOf(actor));
        if (effect.side === "enemy") {
            const enemies = living(enemiesOf(actor));
            if (t.includes("全体") || t.includes("ランダム") || (actor.tr.collective && effect.kind === "attack" && t === "敵単体"))
                return enemies;
            return chosen && chosen.side !== actor.side ? [chosen] : enemies.slice(0, 1);
        }
        if (t.startsWith("敵味方"))
            return anyoneOf(actor);
        if (t.startsWith("自分以外"))
            return allies.filter((f) => f !== actor);
        if (t.includes("全体"))
            return allies;
        return chosen && chosen.side === actor.side ? [chosen] : [actor];
    }
    function aiAppraise(actor, action, chosen) {
        const scale = headsOf(action.effects)["ため行動"] === true ? 0.5 : headsOf(action.effects)["設置"] === true ? 0.95 : 1;
        const mainTarget = action.effects[0]?.target ?? "";
        const multiScope = RULES.code.aiMultiScopeAll ? /全体|ランダム/.test(mainTarget) : /ランダム/.test(mainTarget) && mainTarget !== "敵ランダム";
        const ap = { action, target: chosen, scale, multiScope, fast: (action.priority ?? 0) > 0, hp: [], mp: [], heal: [], revive: [], death: [], buffG: [], debuffG: [], buffR: [], debuffR: [], affected: new Set(), kills: [], killsAlly: false, enemyDmg: 0, ownDmg: 0, healTotal: 0, crit: 0 };
        const dmg = action.effects.find((e) => DAMAGE_KINDS.has(e.kind));
        let dmgTargets = [];
        const cost = mpCost(actor, action);
        if (dmg && dmg.side !== "ally" && dmg.side !== "self") {
            const random1 = dmg.target?.includes("ランダム");
            let pool = aiTargetsOf(actor, action, chosen, dmg);
            if (RULES.code.aiCover && !actor.tr.trueSight && !coverSkips(action.type) && !headsOf(action.effects)["心眼回避無効"] === true) {
                const able = (f) => f.alive && f.status.cover && !(f.status.sleep > 0) && !(f.status.paralysis > 0) && !f.status.stun;
                pool = pool.map((t) => (t.side !== actor.side ? sides[t.side].find(able) ?? t : t));
            }
            dmgTargets = [...new Set(pool)];
            const hitsEach = dmg.hits ? Math.trunc((dmg.hits.min + dmg.hits.max) / 2) : 1;
            const n = squadOf(actor, action, dmg);
            const perTarget = new Map(pool.map((t) => [t, 0]));
            if (random1)
                for (let i = 0; i < hitsEach && pool.length; i += 1)
                    perTarget.set(pool[i % pool.length], perTarget.get(pool[i % pool.length]) + 1);
            else
                for (const t of pool)
                    perTarget.set(t, perTarget.get(t) + hitsEach * n);
            let critSum = 0;
            let critN = 0;
            const boomOf = new Map();
            if (RULES.code.boomerang !== false && headsOf(action.effects)["ブーメラン"] === true) {
                const f = (k) => (k >= 1 && k <= 4 ? 1 - 0.2 * k : 0.2);
                pool.forEach((t, i) => { const a = boomOf.get(t) ?? []; a.push(f(i + 1)); boomOf.set(t, a); });
            }
            for (const [t, hits] of perTarget) {
                if (!hits)
                    continue;
                let D = 0;
                if (dmg.kind === "portion")
                    D = Math.trunc((dmg.basis === "現在" ? t.hp : t.maxHp) * (dmg.fractions[0] ?? 0));
                else {
                    const bl = boomOf.get(t);
                    const w = codeWindow(actor, t, action, dmg, { spent: cost, n, boom: bl ? bl.reduce((a, b) => a + b, 0) / bl.length : 1 });
                    if (w) {
                        D = Math.max(-w.cap, Math.min(w.cap, Math.trunc(Math.trunc(w.lo) + codeFlat(actor, action, dmg, w.mult))));
                        if (D < 1 && w.mult > 0)
                            D = 1;
                    }
                }
                let left = t.hp;
                let lethal = 0;
                let expected = 0;
                const dodgeable = dmg.kind === "attack" || (dmg.kind === "statAttack" && dmg.stat === "attack");
                const chance = RULES.code.aiHitChance === false || !dodgeable || t.side === actor.side ? 100 : 100 * (1 - codeDodge(actor, t, action));
                for (let h = 0; h < hits; h += 1) {
                    const removed = Math.max(0, Math.min(D, left));
                    left -= removed;
                    ap.hp.push({ u: t, D, removed });
                    expected += Math.trunc((Math.max(0, Math.min(100, chance)) / 100) * Math.min(scale * D, removed));
                    if (chance >= 95)
                        lethal += Math.trunc(Math.trunc(scale * D) * (multiScope ? 0.5 : 1));
                }
                ap.affected.add(t);
                if (t.side === actor.side)
                    ap.ownDmg += expected;
                else
                    ap.enemyDmg += expected;
                if (lethal >= 1 && lethal >= t.hp) {
                    if (t.side === actor.side)
                        ap.killsAlly = true;
                    else
                        ap.kills.push(t);
                }
                if (dmg.kind === "attack") {
                    critSum += codeCritRate(actor);
                    critN += 1;
                }
            }
            const gamble = gambleWeights(action);
            ap.crit = gamble ? gamble.crit / Math.max(1, gamble.crit + gamble.hit) : critN ? critSum / critN : 0;
        }
        else if (dmg && dmg.pool !== "MP") {
            for (const t of aiTargetsOf(actor, action, chosen, dmg)) {
                let amount;
                if (dmg.kind === "portion") {
                    const w = dmg.chance?.ally?.kind === "weights" ? dmg.chance.ally.values : null;
                    const tot = w ? w.reduce((a, b) => a + b, 0) : 0;
                    const frac = w && tot ? dmg.fractions.reduce((a, f, i) => a + f * (w[i] ?? 0), 0) / tot : dmg.fractions[0];
                    amount = (dmg.basis === "現在" ? t.hp : t.maxHp) * frac;
                }
                else
                    amount = healAmount(actor, dmg, t);
                const healed = Math.max(0, Math.min(Math.trunc(amount * scale), t.maxHp - t.hp));
                ap.heal.push({ u: t, healed });
                ap.healTotal += healed;
                ap.affected.add(t);
            }
        }
        const ignore = headsOf(action.effects)["状態変化耐性無効"] === true;
        const record = (t, entries, p, grant) => {
            for (const e of entries) {
                const c = condOf(e.name);
                if (!c)
                    continue;
                const bad = csBad(e.name, e.stage);
                const s = csGet(t, e.name);
                if (grant) {
                    if (RULES.code.aiIncapOrder !== false && INCAP.includes(e.name)) {
                        const cur = INCAP.find((n) => csActive(t, n));
                        if (cur && INCAP.indexOf(cur) < INCAP.indexOf(e.name))
                            continue;
                    }
                    const next = Math.max(c.min, Math.min(c.max, s.stage + e.stage));
                    if (next === s.stage)
                        continue;
                    (bad ? ap.debuffG : ap.buffG).push({ u: t, name: e.name, delta: Math.abs(next - s.stage), p });
                }
                else {
                    if (s.stage === 0 || s.count <= 0 || csBad(e.name, s.stage) !== bad)
                        continue;
                    (bad ? ap.debuffR : ap.buffR).push({ u: t, name: e.name, delta: Math.abs(s.stage), p });
                }
                ap.affected.add(t);
            }
        };
        for (const effect of action.effects) {
            if (effect === dmg)
                continue;
            if (dmg && RULES.code.aiSideStatus === false && (effect.kind === "status" || (effect.kind === "raw" && (effect.head === "ランダム状態変化付与" || effect.head === "ランダム状態変化付与効果"))))
                continue;
            if (effect.kind === "status") {
                const entries = csEntries(effect.status.token);
                const targets = dmg && effect.side === "enemy" ? dmgTargets : aiTargetsOf(actor, action, chosen, effect);
                for (const t of targets) {
                    if (!t.alive)
                        continue;
                    if (effect.mode === "解除") {
                        record(t, entries, 100, false);
                        continue;
                    }
                    let p = 100;
                    if (effect.side === "enemy" && t.side !== actor.side) {
                        const base = dmg ? (pickChance(effect.chance) ? csBase(effect, actor) : 1) : csBase(effect, actor);
                        p = 100 * (1 - Math.pow(1 - csChance(actor, t, entries, { base, attrs: dmg ? [] : [action.attributeKey], ignore }), Math.max(1, t.slots ?? 1)));
                    }
                    record(t, entries, p, true);
                }
                continue;
            }
            if (effect.kind === "raw" && (effect.head === "ランダム状態変化付与" || effect.head === "ランダム状態変化付与効果")) {
                const parts = effect.raw.split(",");
                const chance = pickChance(effect.chance);
                const gate = (chance?.kind === "range" ? chance.low : chance?.rate ?? 100) * (RULES.code.randomStatusGate ?? 1);
                const fixed = chance?.kind === "range" ? chance.high : 100;
                const entries = csEntries(parts[2]);
                const targets = parts[1] === "自分" ? [actor] : dmgTargets.length ? dmgTargets : aiTargetsOf(actor, action, chosen, { ...effect, side: "enemy", target: parts[1] });
                for (const t of targets) {
                    for (const e of entries) {
                        const enemy = t.side !== actor.side;
                        const p = enemy ? (100 * (gate / 100) * (1 - Math.pow(1 - csChance(actor, t, [e], { base: fixed / 100, ignore }), Math.max(1, t.slots ?? 1)))) / Math.max(1, entries.length) : (gate / Math.max(1, entries.length));
                        record(t, [e], p, true);
                    }
                }
                continue;
            }
            if (effect.kind === "instant") {
                const base = effect.fixed ? rateFrom(pickChance(effect.chance), null, actor) : csBase(effect, actor);
                for (const t of aiTargetsOf(actor, action, chosen, effect)) {
                    ap.death.push({ u: t, p: 100 * Math.max(0, Math.min(1, base * ((100 - codeAttrR(actor, t, "suddenDeath", false, false)) / 100))) });
                    ap.affected.add(t);
                }
                continue;
            }
            if (effect.kind === "raw" && effect.head === "MP吸収ダメージ") {
                for (const t of aiTargetsOf(actor, action, chosen, { ...effect, side: "enemy", target: effect.raw.split(",")[1] })) {
                    if (t.mp <= 0)
                        continue;
                    ap.mp.push({ u: t, p: 100 * Math.max(0, Math.min(1, csBase(effect, actor) * ((100 - codeAttrR(actor, t, "drainMp", false, false)) / 100))) });
                    ap.affected.add(t);
                }
                continue;
            }
            if (effect.kind === "raw" && (effect.head === "蘇生" || effect.head === "蘇生回復")) {
                const p = 100 * rateFrom(pickChance(effect.chance), null, actor);
                const dead = alliesOf(actor).filter((f) => !f.alive && !f.noRevive);
                const list = effect.raw.split(",")[1].includes("全体") ? dead : chosen && !chosen.alive && chosen.side === actor.side ? [chosen] : dead.slice(0, 1);
                for (const t of list) {
                    ap.revive.push({ u: t, p });
                    ap.affected.add(t);
                }
            }
        }
        return ap;
    }
    function sideTerm(list, col, ap, actor, intel, no) {
        let v = 0;
        const basic = aiTables().basic;
        const wrong = { grantPos: (u) => u.side !== actor.side, grantNeg: (u) => u.side === actor.side, removePos: (u) => u.side === actor.side, removeNeg: (u) => u.side !== actor.side }[col];
        for (const x of list) {
            const per = x.delta * (basic[x.name]?.[col] ?? 0);
            let w = aiWeight(x.u) * per * Math.max(0, Math.min(100, x.p)) / 100;
            if (wrong(x.u)) {
                if (intel === 1)
                    continue;
                if (intel === 2)
                    w = -w;
            }
            v += w;
        }
        const s = Math.trunc(v * ap.scale + 1e-4);
        return s > 0 ? s : no;
    }
    function aiRule(r, c, ctx) {
        const { actor, intel } = ctx;
        const ap = c.ap;
        const action = ap.action;
        const yes = r.yes;
        const no = r.no;
        const N = r.N;
        switch (r.rid) {
            case 1:
                return (ap.scale !== 1) && round >= roundLimit ? yes : no;
            case 2:
                return living(enemiesOf(actor)).some(aiCanAct) ? no : yes;
            case 3:
                return [...ap.affected].some((u) => u.alive && u.hp / u.maxHp <= N / 100) ? yes : no;
            case 4: {
                if (ap.kills.length)
                    return no;
                const units = new Set(ap.hp.map((x) => x.u));
                const max = [...units].reduce((a, u) => a + u.maxHp, 0);
                return max !== 0 && ap.enemyDmg / max <= N / 100 ? yes : no;
            }
            case 5:
                return c.dmgRank != null && c.dmgRank <= Math.max(0, N - 1) ? yes : no;
            case 6:
                return c.healRank != null && c.healRank <= Math.max(0, N - 1) ? yes : no;
            case 7:
                return ap.heal.some((x) => x.healed / x.u.maxHp > N / 100) ? yes : no;
            case 8: {
                const base = yes + (ap.fast ? r.fast : 0);
                let v = ap.kills.reduce((a, u) => a + aiWeight(u) * base, 0);
                if (ap.killsAlly && intel === 2)
                    v -= aiWeight(actor) * base;
                const s = Math.trunc(v * ap.scale + 1e-4);
                return s > 0 ? s : no;
            }
            case 9:
                return ap.kills.length && ap.kills.length >= living(enemiesOf(actor)).length ? Math.trunc((yes + (ap.fast ? r.fast : 0)) * ap.scale) : no;
            case 10:
                return ap.crit * 100 <= N ? yes : no;
            case 11: {
                const v = Math.trunc(ap.revive.reduce((a, x) => a + aiWeight(x.u) * yes * Math.max(0, Math.min(100, x.p)) / 100, 0) * ap.scale + 1e-4);
                return v > 0 ? v : no;
            }
            case 12:
            case 13:
            case 14: {
                const has = (f) => f.t.actions.some((a) => {
                    if (r.rule === "専任回復役_HP")
                        return a.category === "回復" && a.effects.some((e) => DAMAGE_KINDS.has(e.kind) && e.side === "ally" && e.pool !== "MP") && !headsOf(a.effects)["自殺"] === true;
                    if (r.rule === "専任回復役_蘇生")
                        return headsOf(a.effects)["蘇生"] === true;
                    return a.category === "状態回復";
                });
                const able = living(alliesOf(actor)).filter((f) => aiCanAct(f) && has(f));
                return able.length === 1 && able[0] === actor ? yes : no;
            }
            case 15:
                return sideTerm(ap.buffG, "grantPos", ap, actor, intel, no);
            case 16:
                return sideTerm(ap.debuffG, "grantNeg", ap, actor, intel, no);
            case 17:
                return sideTerm(ap.buffR, "removePos", ap, actor, intel, no);
            case 18:
                return sideTerm(ap.debuffR, "removeNeg", ap, actor, intel, no);
            case 19:
                return c.buffBest ? yes : no;
            case 20: {
                if (!actor.t.traits?.includes(r.param))
                    return no;
                if (r.param === "やまびこ")
                    return action.type === "呪文" ? yes : no;
                const t = r.param === "いやがらせ" ? actor.tr.downer : actor.tr.upper;
                const list = t?.list1 ? csEntries(`(${t.list1})`) : [];
                const recs = r.param === "いやがらせ" ? ap.debuffG : ap.buffG;
                return recs.some((x) => list.some((e) => e.name === x.name)) ? yes : no;
            }
            case 21:
                return [...ap.affected].some((u) => u.t.traits?.includes(r.param)) ? yes : no;
            case 22: {
                let v = 0;
                for (const x of ap.death) {
                    let w = aiWeight(x.u) * yes * Math.max(0, Math.min(100, x.p)) / 100;
                    if (x.u.side === actor.side) {
                        if (intel === 1)
                            continue;
                        if (intel === 2)
                            w = -w;
                    }
                    v += w;
                }
                const s = Math.trunc(v * ap.scale + 1e-4);
                return s > 0 ? s : no;
            }
            case 23: {
                const s = Math.trunc(ap.mp.reduce((a, x) => a + aiWeight(x.u) * yes * Math.max(0, Math.min(100, x.p)) / 100, 0) * ap.scale + 1e-4);
                return s > 0 ? s : no;
            }
            case 24:
                return (action.priority ?? 0) < 0 ? yes : no;
            case 25:
                if (RULES.code.aiFreeAttack === false && (action.id === "攻撃" || action.id === "防御"))
                    return 0;
                return mpCost(actor, action) <= N ? yes : no;
            case 26:
                return headsOf(action.effects)["自殺"] === true ? yes : no;
            case 27: {
                const [n1, n2] = String(r.param).split(",").map(Number);
                return living(alliesOf(actor)).filter((f) => f.hp / f.maxHp <= n1 / 100).length >= n2 ? yes : no;
            }
            default:
                return no;
        }
    }
    function aiRules(catIdx, c, ctx) {
        const cat = aiTables().categories[catIdx];
        let t = 0;
        for (const r of cat.byIntel[ctx.intel]) {
            const v = aiRule(r, c, ctx);
            if (ctx.trace && v)
                (c.trace ??= []).push(`${r.rule}${r.param != null && r.param !== "" ? `(${r.param})` : ""}=${v <= -10000 ? "x" : v}`);
            if (v <= -10000)
                return EXCLUDE;
            t += v;
        }
        return t;
    }
    function aiScore(c, ctx) {
        const T = aiTables();
        const action = c.ap.action;
        const catIdx = aiCategory(action);
        const cat = T.categories[catIdx];
        const tier = ctx.tier(action);
        let s = cat.base[tier]?.[ctx.strategy] ?? 0;
        if (s <= -10000)
            return EXCLUDE;
        const apply = (ci) => {
            if (s < -10000)
                return;
            let t = aiRules(ci, c, ctx);
            if (ci !== 0 && ci !== catIdx && t < -10000)
                t = 0;
            s += t;
        };
        apply(0);
        if (AI_NAMED.has(cat.id) || cat.id === "ベース_防御系" || cat.id === "共通判定") {
            if (cat.id !== "共通判定")
                apply(catIdx);
            return s;
        }
        const slots = [["hp", "ベース_HPダメージ"], ["mp", "ベース_MPダメージ"], ["heal", "ベース_HP回復"], ["revive", "ベース_蘇生"], ["death", "ベース_即死"], ["buffG", "ベース_バフ付与"], ["debuffG", "ベース_デバフ付与"], ["buffR", "ベース_バフ解除"], ["debuffR", "ベース_デバフ解除"]];
        for (const [key, name] of slots) {
            const ci = T.catIndex.get(name);
            if (!c.ap[key].length) {
                if (catIdx === ci)
                    return EXCLUDE;
                continue;
            }
            if (s < -10000)
                break;
            let t = aiRules(ci, c, ctx);
            if (t < -10000)
                t = catIdx === ci ? EXCLUDE : 0;
            s += t;
        }
        return s;
    }
    function codeScored(actor, o = {}) {
        if (RULES.code.aiStages !== false)
            return codeScoredInner(actor, o);
        const saved = [...A, ...B].map((f) => [f, { ...f.stages }]);
        for (const [f] of saved)
            for (const k of ["attack", "defence", "agility", "wisdom"])
                f.stages[k] = 0;
        try {
            return codeScoredInner(actor, o);
        }
        finally {
            for (const [f, st] of saved)
                Object.assign(f.stages, st);
        }
    }
    function codeScoredInner(actor, o = {}) {
        const intel = aiIntel(actor);
        const strategy = options.strategy?.[actor.side]?.[actor.index] ?? RULES.code.aiStrategy ?? 0;
        const tiers = options.aiTier?.[actor.side]?.[actor.index] ?? null;
        const tier = (a) => tiers?.[a.id] ?? (actor.t.only ? 2 : RULES.code.aiTier ?? 1);
        let list = strategy === 4 ? actor.t.actions.filter((a) => a.id === "攻撃" || a.id === "防御") : actor.t.actions;
        list = list.filter((a) => tier(a) !== 0 && canUse(actor, a) && (o.allowPriority !== false || (a.priority ?? 0) === 0) && (o.minBucket == null || codeBucket(a) >= o.minBucket));
        const cands = [];
        for (const action of list) {
            const main = action.effects[0];
            const t = main?.target ?? "";
            let targets = [null];
            if (main && !(actor.tr.collective && main.kind === "attack")) {
                if (t === "敵単体")
                    targets = living(enemiesOf(actor));
                else if (t === "味方単体")
                    targets = main.kind === "raw" && main.head === "蘇生" ? alliesOf(actor).filter((f) => !f.alive && !f.noRevive) : living(alliesOf(actor));
            }
            if (!targets.length)
                targets = [null];
            for (const target of targets)
                cands.push({ action, target, ap: aiAppraise(actor, action, target) });
        }
        const dmgKey = (c) => c.ap.enemyDmg - (intel !== 1 ? c.ap.ownDmg : 0);
        for (const c of cands) {
            const k = dmgKey(c);
            c.dmgRank = k ? cands.filter((x) => dmgKey(x) && dmgKey(x) > k).length : null;
            const h = c.ap.healTotal;
            c.healRank = h ? cands.filter((x) => x.ap.healTotal > h).length : null;
        }
        const buffVal = (c) => c.ap.buffG.reduce((a, x) => a + x.delta, 0);
        const bestBuff = Math.max(0, ...cands.map(buffVal));
        for (const c of cands)
            c.buffBest = bestBuff > 0 && buffVal(c) === bestBuff;
        const ctx = { actor, intel, strategy, tier, trace: o.trace };
        for (const c of cands)
            c.s = aiScore(c, ctx);
        return { cands, ctx };
    }
    function codeChoose(actor, o = {}) {
        const { cands } = codeScored(actor, o);
        let best = null;
        const scored = options.explain ? [] : null;
        for (const c of cands) {
            const s = c.s;
            scored?.push(`${c.action.english ?? c.action.id}${c.target ? `>${c.target.name}` : ""}=${s <= -10000 ? "x" : s}${undefined === "2" ? `[d${Math.round(c.ap.enemyDmg)} o${Math.round(c.ap.ownDmg)} k${c.ap.kills.length} r${c.dmgRank}]` : ""}`);
            if (s <= -10001)
                continue;
            const rnd = random();
            if (!best || s > best.s || (s === best.s && rnd > best.rnd))
                best = { s, rnd, c };
        }
        if (scored)
            note(`${actor.name} scores ${scored.join(" ")}`);
        if (best)
            return { action: best.c.action, target: best.c.target, value: best.s, code: true };
        for (const id of ["防御", "攻撃"]) {
            const a = row(id);
            if (!a || !canUse(actor, a))
                continue;
            const pool = id === "攻撃" ? living(enemiesOf(actor)) : [actor];
            return { action: a, target: pool.length ? pool[random.int(0, pool.length - 1)] : null, value: EXCLUDE };
        }
        return { action: row("攻撃"), target: null, value: EXCLUDE };
    }
    function bucketRoundCode() {
        const entries = [];
        const nA = A.length;
        const jit = RULES.code.turnJitter;
        for (const f of living([...A, ...B])) {
            const agi = codeStat(f, "agility");
            const speed = jit != null && jit < 1 ? agi * (jit + (1 - jit) * random()) : agi;
            const first = choose(f);
            if (RULES.code.aiExecDecide !== false && first.code && (first.action.priority ?? 0) === 0) {
                const count = aiCanAct(f) ? random.int(f.t.actionsPerTurn.min, f.t.actionsPerTurn.max) : 1;
                for (let i = 0; i < count; i += 1)
                    entries.push({ f, i, pick: null, bucket: 6, speed, slot: f.side * nA + f.index });
                continue;
            }
            const picks = [first];
            if ((first.action.priority ?? 0) === 0) {
                const count = aiCanAct(f) ? random.int(f.t.actionsPerTurn.min, f.t.actionsPerTurn.max) : 1;
                for (let i = 1; i < count; i += 1) {
                    const p = choose(f);
                    if ((p.action.priority ?? 0) !== 0) {
                        picks.splice(0, picks.length, p);
                        break;
                    }
                    picks.push(p);
                }
            }
            picks.forEach((pick, i) => entries.push({ f, i, pick, bucket: codeBucket(pick.action), prio: RULES.code.priorityFirst !== false ? (pick.action.priority ?? 0) : 0, speed, slot: f.side * nA + f.index }));
        }
        const order = (x, y) => (y.prio ?? 0) - (x.prio ?? 0) || x.bucket - y.bucket || y.speed - x.speed || y.slot - x.slot || x.i - y.i;
        entries.sort(order);
        while (entries.length) {
            const e = entries.shift();
            const f = e.f;
            if (!f.alive)
                continue;
            if (!living(enemiesOf(f)).length)
                break;
            if (!e.pick) {
                e.pick = aiCanAct(f) ? codeChoose(f, { allowPriority: false }) : { action: row("攻撃"), target: null, value: 0 };
                f.killed = false;
                act(f, null, e.pick);
                if (f.killed && f.tr.bloodlust && f.bloodlustRound !== round && f.alive && living(enemiesOf(f)).length) {
                    f.bloodlustRound = round;
                    act(f);
                }
                if (over())
                    break;
                if (codeStatus() && !entries.some((x) => x.f === f))
                    endTurnCode(f);
                if (over())
                    break;
                continue;
            }
            const t = e.pick.target;
            const single = (e.pick.action.effects[0]?.target ?? "") === "敵単体";
            if (aiCanAct(f) && (!canUse(f, e.pick.action) || (single && t && !t.alive))) {
                const p = codeAI() && !options.policy?.[f.side]?.[f.index] ? codeChoose(f, { minBucket: e.bucket, allowPriority: false }) : choose(f);
                const nb = Math.max(e.bucket, codeBucket(p.action));
                e.pick = p;
                if (nb > e.bucket) {
                    e.bucket = nb;
                    for (const x of entries)
                        if (x.f === f && x.bucket < nb)
                            x.bucket = nb;
                    entries.push(e);
                    entries.sort(order);
                    continue;
                }
            }
            f.killed = false;
            act(f, null, e.pick);
            if (f.killed && f.tr.bloodlust && (e.pick.action.priority ?? 0) === 0 && f.bloodlustRound !== round && f.alive && living(enemiesOf(f)).length) {
                f.bloodlustRound = round;
                act(f);
            }
            if (over())
                break;
            if (codeStatus() && !entries.some((x) => x.f === f))
                endTurnCode(f);
            if (over())
                break;
        }
    }
    function trapSnapshot(actor) {
        const snap = Object.create(actor);
        snap.base = { attack: codeStat(actor, "attack"), defence: codeStat(actor, "defence"), agility: codeStat(actor, "agility"), wisdom: codeStat(actor, "wisdom") };
        snap.stages = { attack: 0, defence: 0, agility: 0, wisdom: 0, resist: actor.stages.resist ?? 0 };
        snap.status = { ...actor.status, charge: false, defOne: 0 };
        snap.tr = { ...actor.tr, hidden: null };
        snap.hp = actor.hp;
        snap.mp = actor.mp;
        snap.trapCrit = random.chance(codeSpellCritRate(actor));
        snap.dealt = 0;
        snap.landed = new Map();
        snap.snapshotOf = actor;
        return snap;
    }
    function figures(actor, target, action, options = {}) {
        const effect = action.effects.find((e) => DAMAGE_KINDS.has(e.kind));
        if (codeOn() && effect && effect.kind !== "portion")
            return codeFigures(actor, target, action, effect, options);
        const view = targetView(actor, target, options.resistShift ?? 0);
        const own = (fields) => Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, { value: v, writable: true, enumerable: true }]));
        const seen = options.crit
            ? Object.create(view, own({ defence: -0, stages: { attack: 0, defence: 0, agility: 0, wisdom: 0, resist: view.stages?.resist ?? 0 }, defend: 0 }))
            : actor.tr.trueSight && view.defend
                ? Object.create(view, own({ defend: 0 }))
                : view;
        const result = resolveAction(action, actor, seen, {
            metalRule: "ignore",
            traitMultiplier: damageFactor(actor, target, action, effect),
            levelTrait: RULES.levelTrait,
            spentMp: options.spentMp ?? actor.mp,
            spentMpCap: RULES.spentMpCap,
        });
        if (!result.damage)
            return null;
        let { low, high } = result.damage;
        if (options.crit) {
            low *= 2;
            high *= 2;
        }
        return { low, high, effect, result };
    }
    function gambleWeights(action) {
        const effect = action.effects.find((e) => e.kind === "raw" && e.head === "確率設定");
        const values = effect?.chance?.ally?.values;
        if (!values || values.length < 3)
            return null;
        return { miss: values[0], hit: values[1], crit: values[2] };
    }
    function roll(low, high) {
        if (high <= low)
            return low;
        return random.int(Math.floor(low), Math.floor(high));
    }
    function mpCost(actor, action) {
        let cost = action.mp ?? 0;
        if (action.mpRatio >= 100)
            return Math.max(cost, actor.mp);
        if (action.mpRatio > 0)
            cost = Math.max(cost, Math.floor((actor.mp * action.mpRatio) / 100));
        const kotsu = actor.tr.kotsu[action.attributeKey];
        if (kotsu && action.category === "攻撃")
            cost = Math.floor(cost * kotsu.mp);
        if (actor.tr.healKotsu && action.category === "回復")
            cost = Math.floor(cost * actor.tr.healKotsu.mp);
        if (actor.tr.metalBody && action.mpRatio === 0)
            cost *= actor.tr.metalBody.mp;
        if (actor.tr.mpCut)
            cost = Math.floor(cost * actor.tr.mpCut);
        return cost;
    }
    function canUse(actor, action) {
        if (action.type === "呪文" && actor.status.seal > 0)
            return false;
        if (action.type === "ブレス" && actor.status.breathSeal > 0)
            return false;
        if (headsOf(action.effects)["回数制限"] === true && actor.used.has(action.id))
            return false;
        const cost = mpCost(actor, action);
        if (action.mpRatio > 0)
            return actor.mp >= Math.max(1, action.mp);
        return actor.mp >= cost;
    }
    let performing = null;
    const traps = [];
    let coverSerial = 0;
    function springTraps() {
        for (let i = traps.length - 1; i >= 0; i -= 1) {
            const t = traps[i];
            if (t.round >= round)
                continue;
            traps.splice(i, 1);
            const was = performing;
            performing = t.action;
            note(`${t.action.english ?? t.action.id} goes off`);
            for (const target of living(t.actor.side === 0 ? B : A))
                strike(t.actor, target, t.action, { ...t.damage, hits: { min: 1, max: 1 } }, {});
            if (t.owner) {
                t.owner.dealt += t.actor.dealt;
                t.actor.dealt = 0;
            }
            performing = was;
        }
    }
    function coverAll() {
        return RULES.coverAllEnemyMoves ?? Boolean(RULES.codeExact && !coop);
    }
    function coverFor(actor, target) {
        if (!actor || !target || target.side === actor.side)
            return target;
        if (coverAll() && (actor.tr.trueSight || performing?.effects.some((e) => e.kind === "raw" && e.head === "心眼回避無効")))
            return target;
        if (coverAll() && performing && coverSkips(performing.type))
            return target;
        if (!coverAll() && !RULES.pinpointCovered && performing && headsOf(performing.effects)["特性無効"] === true)
            return target;
        const able = (f) => f.alive && f.status.cover && !(f.status.sleep > 0) && !(f.status.paralysis > 0) && !f.status.stun;
        const coverer = RULES.coverFirst
            ? sides[target.side].filter(able).sort((a, b) => (a.coverAt ?? 0) - (b.coverAt ?? 0))[0]
            : sides[target.side].find((f) => f !== target && able(f));
        if (!coverer || coverer === target)
            return target;
        note(`${coverer.name} covers ${target.name}`);
        return coverer;
    }
    function coverSkips(type) {
        const v = RULES.code.coverSkipTypes;
        return Boolean(v && (Array.isArray(v) ? v : String(v).split("|")).includes(type));
    }
    function groupCovered() {
        if (coverAll())
            return !(performing && coverSkips(performing.type));
        if (RULES.pinpointCovered && performing?.effects.some((e) => e.kind === "raw" && e.head === "特性無効"))
            return true;
        return RULES.coverGroup || Boolean(performing && RULES.coverGroupTypes?.includes(performing.type));
    }
    function coverGroupTargets(actor, group) {
        const hit = group.map((f) => coverFor(actor, f));
        if (coverAll())
            return hit;
        const pinpoint = performing?.effects.some((e) => e.kind === "raw" && e.head === "特性無効");
        return RULES.coverGroupOnce || (pinpoint && RULES.pinpointCoveredOnce) ? [...new Set(hit)] : hit;
    }
    function targetsFor(actor, effect, chosen) {
        const target = effect.target ?? "";
        if (effect.side === "self" || target === "自分")
            return [actor];
        if (effect.side === "enemy") {
            const group = living(enemiesOf(actor));
            if (target.includes("全体"))
                return groupCovered() ? coverGroupTargets(actor, group) : group;
            if (chosen && chosen.alive && chosen.side !== actor.side)
                return [coverFor(actor, chosen)];
            return group.length ? [coverFor(actor, random.pick(group))] : [];
        }
        const group = target.includes("スタンバイ") ? alliesOf(actor) : living(alliesOf(actor));
        if (target.startsWith("自分以外")) {
            const others = group.filter((f) => f !== actor);
            if (target.includes("ランダム"))
                return others.length ? [random.pick(others)] : [];
            return others;
        }
        if (target.includes("全体"))
            return group;
        if (chosen && chosen.side === actor.side)
            return [chosen];
        return [actor];
    }
    const NO_TRAITS = compileTraits([]);
    function strike(actor, target, action, effect, options = {}) {
        if (codeOn() && effect.kind !== "portion")
            return strikeCode(actor, target, action, effect, options);
        if (RULES.traitBypass && actor && target.side !== actor.side && headsOf(action.effects)["特性無効"] === true) {
            const saved = target.tr;
            target.tr = saved.metalBody ? { ...NO_TRAITS, metalBody: saved.metalBody } : NO_TRAITS;
            try {
                return strikeWithTraits(actor, target, action, effect, options);
            }
            finally {
                target.tr = saved;
            }
        }
        return strikeWithTraits(actor, target, action, effect, options);
    }
    function strikeWithTraits(actor, target, action, effect, options = {}) {
        if (!target.alive)
            return 0;
        if (shrouded(actor, target))
            return 0;
        const physical = action.type === "物理";
        if (physical && target.side !== actor.side) {
            let miss = 0;
            if (!actor.tr.antiDodge && !actor.tr.trueSight) {
                miss += RULES.baseDodge * target.tr.dodge;
                if (target.status.evasion > 0)
                    miss += RULES.evasionBuff;
            }
            if (actor.status.dazzle > 0)
                miss = 1 - (1 - miss) * (1 - RULES.dazzleMiss);
            if (random.chance(miss)) {
                note(`${actor.name} misses ${target.name}`);
                return 0;
            }
            if (target.tr.gamble && random.chance(target.tr.gamble)) {
                note(`${target.name} shrugs it off`);
                return 0;
            }
        }
        const gamble = gambleWeights(action);
        let crit = false;
        if (effect.kind === "attack" && (gamble || target.side !== actor.side)) {
            if (gamble) {
                const pick = random() * (gamble.miss + gamble.hit + gamble.crit);
                if (pick < gamble.miss) {
                    note(`${actor.name} whiffs`);
                    return 0;
                }
                crit = pick >= gamble.miss + gamble.hit;
            }
            else
                crit = options.forceCrit || random.chance(critRate(actor));
        }
        const fig = figures(actor, target, action, { crit, spentMp: options.spent });
        if (!fig)
            return 0;
        let amount = roll(fig.low, fig.high);
        if (crit && target.tr.critGuard)
            amount = 0;
        if (effect.kind === "spell" && target.side !== actor.side && random.chance(spellCritRate(actor))) {
            amount = Math.floor(amount * RULES.spellCritFactor);
            if (target.tr.critGuard)
                amount = 0;
            if (actor.tr.trance)
                setStage(actor, "wisdom", 2);
        }
        if (options.squad)
            amount = Math.floor(amount * options.squad);
        if (action.type === "ブレス" && effect.kind !== "damage")
            amount = Math.floor(amount * breathMultiplier(target.breath));
        if (!coop && RULES.pvpHitCap)
            amount = Math.min(amount, RULES.pvpHitCap);
        let back = 0;
        if (physical && target.tr.spiky && target.side !== actor.side && amount > 0) {
            back = Math.floor(amount * (1 - target.tr.spiky));
            amount -= back;
        }
        const poisoned = target.status.poison > 0;
        const dealt = hurt(target, amount, actor);
        if (actor.tr.stench && poisoned && dealt > 0 && target.alive && target.side !== actor.side && poisonBased(action)) {
            if (random.chance(actor.tr.stench * resistFactor(actor, target, "suddenDeath", false))) {
                note(`${target.name} succumbs to the stench`);
                hurt(target, target.hp, actor);
            }
        }
        if (crit && actor.tr.adrenaline)
            setStage(actor, "attack", 2);
        if (back > 0 && actor.alive)
            hurt(actor, back, target);
        if (physical && target.side !== actor.side)
            afterPhysical(actor, target, action, dealt);
        return dealt;
    }
    function poisonBased(action) {
        return action.effects.some((e) => (e.raw ?? "").includes("毒"));
    }
    function afterPhysical(actor, target, action, dealt, code = null) {
        const targetTraits = !code?.traitless;
        const n = code?.n ?? 1;
        const deathSkin = code ? codeLand(target.tr.deathSkin, resistFactor(target, actor, "suddenDeath", false), 1, n) : target.tr.deathSkin * resistFactor(target, actor, "suddenDeath", false);
        if (targetTraits && target.tr.deathSkin && actor.alive && actor.hp > 1 && random.chance(deathSkin)) {
            note(`${target.name}'s skin drops ${actor.name} to 1 HP`);
            hurt(actor, actor.hp - 1, target);
        }
        if (targetTraits && target.tr.staticDischarge && target.status.paralysis > 0 && actor.alive) {
            applyToken(target, actor, target.tr.staticDischarge.token, target.tr.staticDischarge.rate, false);
        }
        const mpBody = code ? codeLand(target.tr.mpBody, resistFactor(target, actor, "drainMp", false), sides[actor.side].length, n) : target.tr.mpBody;
        if (targetTraits && (target.alive || target.hp > 0)) {
            for (const body of target.tr.bodies)
                if (actor.alive && random.chance(body.rate))
                    applyToken(target, actor, body.token, 1, false);
            if (target.tr.mpBody && actor.alive && random.chance(mpBody)) {
                const take = Math.min(actor.mp, 10);
                actor.mp -= take;
                target.mp = Math.min(target.maxMp, target.mp + take);
            }
        }
        if (action.id !== "攻撃")
            return;
        const firstRoll = (name) => {
            if (RULES.touchRoll !== "action")
                return true;
            if (actor.touchAction !== actionSerial) {
                actor.touchAction = actionSerial;
                actor.touchRolled = new Set();
            }
            if (actor.touchRolled.has(name))
                return false;
            actor.touchRolled.add(name);
            return true;
        };
        const weedyRoll = Boolean(actor.tr.weedy) && target.alive && firstRoll("weedy");
        if (weedyRoll && random.chance(actor.tr.weedy.rate)) {
            const stat = STAGE_KEYS[random.pick(actor.tr.weedy.tokens.filter((k) => STAGE_KEYS[k]))];
            if (stat && random.chance(resistFactor(actor, target, "weakness", false))) {
                setStage(target, stat, -1);
                setStage(actor, stat, 1);
            }
        }
        actor.tr.touches.forEach((touch, i) => {
            if (target.alive && firstRoll(`touch${i}`) && random.chance(touch.rate))
                applyToken(actor, target, touch.token, 1, false);
        });
        if (actor.tr.zakiTouch && target.alive && firstRoll("zaki")) {
            const zaki = row("ザキ攻撃");
            const rate = rateFrom(pickChance(zaki?.effects[1]?.chance), null, actor);
            if (random.chance(rate * resistFactor(actor, target, "suddenDeath", false))) {
                note(`${target.name} is struck down`);
                hurt(target, target.hp, actor);
            }
        }
        const stepped = RULES.turnOrder === "steps";
        if (actor.tr.miracle && dealt > 0) {
            const amount = Math.min(dealt * actor.tr.miracle.share, actor.tr.miracle.cap);
            if (stepped)
                leech.push({ f: actor, hp: amount, mp: 0 });
            else
                heal(actor, amount);
        }
        const mpTouch = code ? codeLand(actor.tr.mpTouch, resistFactor(actor, target, "drainMp", false), sides[target.side].length, n) : actor.tr.mpTouch;
        if (actor.tr.mpTouch && target.alive && random.chance(mpTouch)) {
            const take = Math.min(target.mp, 10);
            target.mp -= take;
            if (stepped)
                leech.push({ f: actor, hp: 0, mp: take });
            else
                actor.mp = Math.min(actor.maxMp, actor.mp + take);
        }
    }
    function healAmount(actor, effect, target) {
        if (effect.kind === "spell") {
            const w = wisdomOf(actor);
            const clamped = Math.min(effect.wisdomHigh, Math.max(effect.wisdomLow, w));
            const across = effect.wisdomHigh === effect.wisdomLow ? 0 : (clamped - effect.wisdomLow) / (effect.wisdomHigh - effect.wisdomLow);
            const value = effect.min + across * (effect.max - effect.min);
            return value * (actor.tr.healKotsu?.heal ?? 1);
        }
        if (effect.kind === "fixed")
            return roll(effect.min, effect.max);
        if (effect.kind === "portion") {
            const base = effect.basis === "現在" ? target.hp : target.maxHp;
            const weights = effect.chance?.ally;
            let fraction = effect.fractions[0];
            if (effect.fractions.length > 1 && weights?.kind === "weights") {
                let pick = random() * weights.values.reduce((s, v) => s + v, 0);
                for (let i = 0; i < effect.fractions.length; i += 1) {
                    pick -= weights.values[i] ?? 0;
                    if (pick <= 0) {
                        fraction = effect.fractions[i];
                        break;
                    }
                }
            }
            return base * fraction;
        }
        if (effect.kind === "level")
            return actor.level * effect.coef + effect.add.min;
        return 0;
    }
    let actionSerial = 0;
    let holdToken = null;
    let actionHp = null;
    const hpAtAction = (f) => actionHp?.get(f) ?? f.hp;
    function shrouded(actor, target) {
        if (!target || target.side === actor?.side)
            return false;
        if (codeStatus() && performing) {
            const main = performing.effects[0];
            const blocks = performing.category === "攻撃" || main?.kind === "instant" || (main?.kind === "raw" && (main.head === "メガンテ即死" || main.head === "MP吸収ダメージ"));
            if (!blocks || headsOf(performing.effects)["ダメージ無効無視"] === true)
                return false;
        }
        if (target.mistAction === actionSerial)
            return true;
        if (target.status.mist > 0) {
            target.status.mist = 0;
            target.mistAction = actionSerial;
            note(`${target.name} is shrouded`);
            return true;
        }
        return false;
    }
    function perform(actor, action, chosen, options = {}) {
        if (!coop || options.trait || coop.deferKo)
            return performHp(actor, action, chosen, options);
        coop.deferKo = new Map();
        try {
            return performHp(actor, action, chosen, options);
        }
        finally {
            const pending = coop.deferKo;
            coop.deferKo = null;
            for (const [party, { target, source }] of pending)
                if (party.alive && party.hp <= 0)
                    die(target, source, -party.hp);
        }
    }
    function performHp(actor, action, chosen, options = {}) {
        if (!codeOn())
            return performAction(actor, action, chosen, options);
        const saved = actionHp;
        const savedHold = holdToken;
        actionHp = new Map([...A, ...B].map((f) => [f, f.hp]));
        holdToken = {};
        const outer = RULES.code.deferDeathActions !== false && !coop && deathQueue === null;
        if (outer)
            deathQueue = [];
        try {
            return performAction(actor, action, chosen, options);
        }
        finally {
            actionHp = saved;
            holdToken = savedHold;
            if (outer) {
                const q = deathQueue;
                deathQueue = null;
                for (const [f, entry, extra] of q)
                    runTraitAction(f, entry, extra);
            }
        }
    }
    let deathQueue = null;
    function performAction(actor, action, chosen, options = {}) {
        actionSerial += 1;
        if (onAction)
            onAction(actor, action, { round, trait: Boolean(options.trait) });
        if (codeOn() && !options.trait)
            actor.lastActSerial = actionSerial;
        if (!options.free) {
            const cost = mpCost(actor, action);
            options = { ...options, spent: Math.min(actor.mp, cost) };
            actor.mp = Math.max(0, actor.mp - cost);
        }
        actor.used.add(action.id);
        if (usage && !options.free) {
            const key = `${actor.side}|${actor.index}|${action.id}`;
            usage.set(key, (usage.get(key) ?? 0) + 1);
        }
        note(`${actor.name} uses ${action.english ?? action.id}`);
        let echoes = 1;
        if (actor.tr.echo && action.type === "呪文" && random.chance(actor.tr.echo.rate)) {
            const extra = Math.floor(mpCost(actor, action) * (actor.tr.echo.mp - 1));
            if (actor.mp >= extra) {
                actor.mp -= extra;
                echoes = 2;
            }
        }
        if (coop && actor.side === 0) {
            const hate = coop.data.hates?.[action.category];
            if (hate)
                coop.addRage(hate);
        }
        for (let pass = 0; pass < echoes; pass += 1) {
            if (!actor.alive && !options.dying)
                return;
            performOnce(actor, action, chosen, options);
        }
        if (action.effects.some((e) => e.kind === "attack"))
            actor.status.charge = false;
        if (codeOn() && actor.status.focus && action.effects.some((e) => DAMAGE_KINDS.has(e.kind) && e.side === "enemy"))
            actor.status.focus = false;
        if (actor.status.coopCharge && action.effects.some((e) => DAMAGE_KINDS.has(e.kind) && e.side === "enemy"))
            actor.status.coopCharge = false;
        if (codeStatus()) {
            if (action.type === "ブレス" && actor.status.breathUp > 0 && action.effects.some((e) => DAMAGE_KINDS.has(e.kind) && e.side === "enemy"))
                actor.status.breathUp = 0;
            if (actor.status.rage > 0 && actor.selfApplied?.いかり !== actionSerial)
                actor.status.rage -= 1;
        }
    }
    function performOnce(actor, action, chosen, options) {
        const helped = coop && actor.side === 0 && !options.trait ? new Set() : null;
        const previous = actor.acting;
        actor.acting = action;
        try {
            performEffects(actor, action, chosen, options, helped);
        }
        finally {
            actor.acting = previous;
        }
        if (helped?.size)
            coop.addBond(actor.party, (coop.bondPoints[action.category] ?? 0) * helped.size);
        if (coop && RULES.coop.attackBond && !RULES.coop.attackBondSkip?.includes(coop.parties.indexOf(actor.party)) && !options.trait && actor.side === 0 && action.category === "攻撃" && coop.boss.lastHitBy === actionSerial) {
            coop.addBond(actor.party, RULES.coop.attackBond);
        }
        if (helped && coop.bondPoints[action.category]) {
            const c = (coop.casts[action.category] ??= { casts: 0, helped: 0, wide: 0, wideHelped: 0 });
            c.casts += 1;
            c.helped += helped.size;
            if (action.effects.some((e) => (e.target ?? e.raw?.split(",")[1] ?? "").includes("全体"))) {
                c.wide += 1;
                c.wideHelped = (c.wideHelped ?? 0) + helped.size;
            }
        }
    }
    function performEffects(actor, action, chosen, options, helped) {
        performing = action;
        const damage = action.effects.find((e) => DAMAGE_KINDS.has(e.kind));
        if (codeOn()) {
            actor.landed = new Map();
            actor.boomN = 0;
        }
        if (codeTrig() && !options.release && headsOf(action.effects)["ため行動"] === true) {
            actor.chargeArmed = action;
            note(`${actor.name} gathers its strength`);
            return;
        }
        if (codeTrig() && RULES.trapsNextRound && damage && headsOf(action.effects)["設置"] === true) {
            traps.push({ actor: trapSnapshot(actor), owner: actor, action, damage, round });
            note(`${actor.name} sets ${action.english ?? action.id}`);
            return;
        }
        if (RULES.trapsNextRound && damage && headsOf(action.effects)["設置"] === true) {
            traps.push({ actor, action, damage, round });
            note(`${actor.name} sets ${action.english ?? action.id}`);
            return;
        }
        let hitTargets = [];
        if (damage) {
            if (damage.side === "enemy") {
                let effect = damage;
                let targets;
                const collective = actor.tr.collective && damage.kind === "attack" && damage.target === "敵単体";
                if (damage.target.includes("ランダム")) {
                    const lone = coop && actor.side === 0 && RULES.coop.loneRandomStrikes;
                    const hits = lone ? 1 : random.int(damage.hits.min, damage.hits.max);
                    const single = { ...damage, hits: { min: 1, max: 1 } };
                    const one = { ...action, effects: action.effects.map((e) => (e === damage ? single : e)) };
                    const anyone = damage.target.startsWith("敵味方");
                    for (let i = 0; i < hits; i += 1) {
                        let group = anyone ? anyoneOf(actor) : living(enemiesOf(actor));
                        if (!group.length)
                            break;
                        if (anyone && coop && RULES.coop.snappyFrenzy && actor.party) {
                            const own = group.filter((f) => f.side === actor.side);
                            const ownShare = (actor.slots ?? 1) >= 2 ? 1 / 2 : 3 / 8;
                            if (own.length)
                                group = random.chance(ownShare) ? own : group.filter((f) => f.side !== actor.side);
                        }
                        const target = coverFor(actor, random.pick(group));
                        if (anyone && coop && RULES.coop.snappyFrenzy && actor.party && target.side === actor.side && target.party === actor.party) {
                            for (const m of actor.party.members) {
                                strike(actor, m, one, single, options);
                                hitTargets.push(m);
                            }
                            continue;
                        }
                        const spellTarget = bounce(actor, target, action);
                        strike(actor, spellTarget, one, single, options);
                        hitTargets.push(target);
                    }
                }
                else {
                    targets = collective ? (groupCovered() ? coverGroupTargets(actor, living(enemiesOf(actor))) : living(enemiesOf(actor))) : targetsFor(actor, effect, chosen);
                    if (coop && actor === coop.boss && RULES.coop.partyHits) {
                        targets = targets.flatMap((t) => (t.party ? t.party.members.filter((m) => m.alive) : [t]));
                    }
                    const squad = codeOn() ? squadOf(actor, action, damage) : action.id === "攻撃" && actor.tr.hitSquad > 1 ? actor.tr.hitSquad : 1;
                    const shieldDeaths = new Map();
                    const coveredGroup = RULES.coverFirst && targets.length > new Set(targets).size;
                    if (codeOn() && squad > 1) {
                        for (let i = 0; i < squad; i += 1) {
                            for (const target of targets) {
                                if (coveredGroup) {
                                    if (!shieldDeaths.has(target))
                                        shieldDeaths.set(target, target.deaths ?? 0);
                                    else if ((target.deaths ?? 0) > shieldDeaths.get(target))
                                        continue;
                                }
                                strike(actor, bounce(actor, target, action), action, effect, { ...options, squadN: squad });
                                if (i === 0)
                                    hitTargets.push(target);
                            }
                        }
                        targets = [];
                    }
                    for (const target of targets) {
                        if (coveredGroup) {
                            if (!shieldDeaths.has(target))
                                shieldDeaths.set(target, target.deaths ?? 0);
                            else if ((target.deaths ?? 0) > shieldDeaths.get(target))
                                continue;
                        }
                        const spellTarget = bounce(actor, target, action);
                        if (squad > 1) {
                            for (let i = 0; i < squad; i += 1)
                                strike(actor, spellTarget, action, effect, { ...options, squad: RULES.hitSquad[squad] ?? 0.5, squadN: squad });
                        }
                        else
                            strike(actor, spellTarget, action, effect, options);
                        hitTargets.push(target);
                    }
                }
            }
            else {
                const targets = targetsFor(actor, damage, chosen);
                for (const target of targets) {
                    if (!target.alive)
                        continue;
                    const amount = healAmount(actor, damage, target) * (helped ? coop.mult() : 1);
                    let gained;
                    if (damage.pool === "MP") {
                        const before = target.mp;
                        target.mp = Math.min(target.maxMp, target.mp + Math.floor(amount));
                        gained = target.mp - before;
                    }
                    else
                        gained = heal(target, amount);
                    if (gained > 0 && helped && target.party)
                        helped.add(target.party);
                    hitTargets.push(target);
                }
            }
        }
        for (const effect of action.effects) {
            if (effect === damage)
                continue;
            if (effect.kind === "defend") {
                actor.defend = effect.factor;
                continue;
            }
            if (effect.kind === "status" && codeStatus()) {
                statusEffectCode(actor, action, effect, damage, chosen, helped);
                continue;
            }
            if (effect.kind === "status") {
                const targets = damage && effect.side === "enemy" ? hitTargets.filter((f) => f.alive) : targetsFor(actor, effect, chosen);
                const rate = rateFrom(pickChance(effect.chance), effect, actor);
                const ignore = headsOf(action.effects)["状態変化耐性無効"] === true;
                for (const target of targets) {
                    if (effect.mode === "解除") {
                        const token = effect.status.token;
                        const had = helped && target.side === actor.side && (ailing(target) || Object.values(target.stages).some((v) => v < 0));
                        if (token === "良い効果")
                            clearGood(target);
                        else if (token === "悪い効果")
                            clearBad(target, [...BAD, "debuff"]);
                        else
                            clearBad(target, token.replace(/^\((.*)\)$/, "$1").split("&").map((p) => AILMENTS[p]?.key).filter(Boolean));
                        if (had && target.party)
                            helped.add(target.party);
                        continue;
                    }
                    const view = target.side !== actor.side ? bounce(actor, target, action) : target;
                    const landed = applyToken(actor, view, effect.status.token, damage ? (pickChance(effect.chance) ? rate : 1) : rate, ignore);
                    if (landed && helped && view.side === actor.side && view.party)
                        helped.add(view.party);
                }
                continue;
            }
            if (effect.kind === "instant") {
                const targets = targetsFor(actor, effect, chosen);
                const rate = effect.fixed ? rateFrom(pickChance(effect.chance), null, actor) : rateFrom(pickChance(effect.chance), effect, actor);
                for (const target of targets) {
                    if (!target.alive || shrouded(actor, target))
                        continue;
                    const view = bounce(actor, target, action);
                    if (random.chance(rate * resistFactor(actor, view, "suddenDeath", false))) {
                        note(`${view.name} is felled outright`);
                        hurt(view, view.hp, actor);
                    }
                }
                continue;
            }
            if (effect.kind !== "raw")
                continue;
            if (effect.head === "MP吸収ダメージ" && RULES.mpDrain !== false) {
                const parts = effect.raw.split(",");
                const reps = Number(parts[2]) || 1;
                const factor = Number(parts[5]) || 0.75;
                const base = (options.spent ?? 0) * factor;
                const absorb = action.effects.find((e) => e.kind === "raw" && e.head === "吸収");
                const share = absorb ? Number(absorb.raw.split(",")[1]) || 0 : 0;
                const chance = csBase(effect, actor, pickChance(effect.chance) ?? pickChance(action.chance));
                for (let i = 0; i < reps; i += 1) {
                    const pool = living(enemiesOf(actor));
                    if (!pool.length || base <= 0)
                        break;
                    const t = pool[random.int(0, pool.length - 1)];
                    if (!random.chance(Math.max(0, Math.min(1, chance * resistFactor(actor, t, "drainMp", false))))) {
                        note(`${actor.name} misses ${t.name}`);
                        continue;
                    }
                    const amount = Math.min(t.mp, Math.max(0, Math.trunc(base * (1 + 0.0303 * (2 * random() - 1)))));
                    t.mp -= amount;
                    if (share)
                        actor.mp = Math.min(actor.maxMp, actor.mp + Math.floor(amount * share));
                    note(`${t.name} loses ${amount} MP`);
                }
                continue;
            }
            if (effect.head === "蘇生" || effect.head === "蘇生回復") {
                const rate = rateFrom(pickChance(effect.chance), null, actor);
                const dead = targetsFor(actor, { side: "ally", target: effect.raw.split(",")[1] }, chosen).filter((f) => !f.alive);
                const pick = effect.head === "蘇生" && !effect.raw.includes("全体") ? dead.slice(0, 1) : dead;
                for (const target of pick) {
                    if (random.chance(rate) && revive(target, effect.head === "蘇生回復" ? 1 : reviveShare(effect, actor)) && helped && target.party)
                        helped.add(target.party);
                }
                continue;
            }
            if (effect.head === "激怒ゲージ上昇") {
                if (coop)
                    coop.addRage(Number(effect.raw.split(",")[2]) || 0);
                continue;
            }
            if (effect.head === "メガンテ即死") {
                const base = Math.min(1, (options.spent ?? 0) / RULES.kamikazeeMp);
                for (const target of living(enemiesOf(actor))) {
                    if (shrouded(actor, target))
                        continue;
                    if (random.chance(base * resistFactor(actor, target, "suddenDeath", false)))
                        hurt(target, target.hp, actor);
                }
                continue;
            }
            if (effect.head === "自殺") {
                actor.hp = 0;
                actor.alive = false;
                actor.noRevive = action.id === "メガンテ";
                note(`${actor.name} gives everything`);
                continue;
            }
            if (effect.head === "最後のあがき") {
                const parts = effect.raw.split(",");
                const share = random.int(Number(parts[2]), Number(parts[3])) / 100;
                const store = (actor.party ?? actor).overkillStore;
                const base = coop && RULES.snappyStore !== false && store != null ? store : coop && actor.side === 0 && RULES.coop.snappyBase ? RULES.coop.snappyBase : options.overkill ?? 0;
                const amount = Math.floor(base * share);
                const allyKiller = options.killer && options.killer.side === actor.side;
                const targets = parts[1].includes("全体")
                    ? living(enemiesOf(actor))
                    : options.killer?.alive && !allyKiller
                        ? [options.killer]
                        : allyKiller
                            ? living(enemiesOf(actor)).slice(0, 1)
                            : [];
                for (const target of targets) {
                    const traitMult = coop && RULES.snappyStore !== false ? damageFactor(actor, target, action, effect) : 1;
                    const boost = (coop && actor.side === 0 && target === coop.boss ? coop.mult() * coop.taken() : 1) * traitMult;
                    if (globalThis.__snappyHits && target === coop?.boss)
                        globalThis.__snappyHits.push({ base, hit: Math.min(99999, Math.floor(amount * boost)), mult: coop.mult(), round });
                    hurt(target, Math.min(Math.floor(amount * boost), coop ? 99999 : !RULES.pvpHitCap ? Infinity : RULES.pvpHitCap), actor);
                }
                continue;
            }
            if ((effect.head === "ランダム状態変化付与" || effect.head === "ランダム状態変化付与効果") && codeStatus()) {
                const parts = effect.raw.split(",");
                const chance = pickChance(effect.chance);
                const gate = (chance?.kind === "range" ? chance.low : chance?.rate ?? 100) * (RULES.code.randomStatusGate ?? 1);
                const fixed = chance?.kind === "range" ? chance.high : 100;
                const entries = csEntries(parts[2]);
                const ignore = headsOf(action.effects)["状態変化耐性無効"] === true;
                const list = parts[1] === "自分" ? [[actor, 1]] : damage ? [...(actor.landed ?? new Map())] : targetsFor(actor, { side: "enemy", target: parts[1] }, chosen).map((t) => [t, 1]);
                for (const [t, times] of list) {
                    for (let k = 0; k < times && t.alive && entries.length; k += 1) {
                        if (!random.chance(gate / 100))
                            continue;
                        const pick = entries[random.int(0, entries.length - 1)];
                        csApply(actor, t, [pick], t.side !== actor.side ? { mode: "enemy", base: fixed / 100, ignore } : { mode: "ally" });
                    }
                }
                continue;
            }
            if (effect.head === "ランダム状態変化付与" || effect.head === "ランダム状態変化付与効果") {
                const parts = effect.raw.split(",");
                const targets = parts[1] === "自分" ? [actor] : hitTargets.filter((f) => f.alive);
                for (const target of targets) {
                    if (parts[2] === "悪い効果")
                        applyToken(actor, target, random.pick(["眠り", "マヒ", "混乱", "毒", "休み", "幻惑(-1)"]), 1, true);
                    else
                        applyToken(actor, target, random.pick(parts[2].replace(/^\((.*)\)$/, "$1").split("&")), 1, true);
                }
                continue;
            }
            if (effect.head === "累乗レベル") {
                const share = action.id === "魔力の強風" ? 0.1 : 0.05;
                for (const ally of living(alliesOf(actor)))
                    ally.mp = Math.min(ally.maxMp, ally.mp + Math.max(1, Math.floor(ally.maxMp * share)));
            }
        }
    }
    function statusEffectCode(actor, action, effect, damage, chosen, helped) {
        const entries = csEntries(effect.status.token);
        const ignore = headsOf(action.effects)["状態変化耐性無効"] === true;
        if (damage && effect.side === "enemy") {
            const base = pickChance(effect.chance) ? csBase(effect, actor) : 1;
            for (const [t, hits] of actor.landed ?? []) {
                if (effect.mode === "解除") {
                    if (t.alive)
                        csRemove(t, entries);
                    continue;
                }
                for (let h = 0; h < hits && t.alive; h += 1)
                    csApply(actor, t, entries, { mode: "enemy", base, ignore });
            }
            return;
        }
        for (const target of targetsFor(actor, effect, chosen)) {
            if (effect.mode === "解除") {
                if (csRemove(target, entries) && helped && target.party && target.side === actor.side)
                    helped.add(target.party);
                continue;
            }
            if (effect.side === "enemy" && target.side !== actor.side) {
                const view = bounce(actor, target, action);
                if (view === actor)
                    csApply(actor, actor, entries, { mode: "enemy", base: csBase(effect, actor), attrs: [action.attributeKey], ignore });
                else
                    csApply(actor, target, entries, { mode: "enemy", base: csBase(effect, actor), attrs: [action.attributeKey], ignore });
            }
            else
                csApply(actor, target, entries, { mode: "ally" });
        }
    }
    function bounce(actor, target, action) {
        if (codeStatus()) {
            if (!actor || target.side === actor.side || actor.snapshotOf)
                return target;
            const key = action.type === "呪文" ? "bounce" : action.type === "ブレス" ? "breathBounce" : action.type === "踊り" ? "danceBounce" : null;
            if (!key || !(target.status[key] > 0))
                return target;
            if (key !== "bounce")
                target.status[key] = 0;
            note(`${target.name} bounces ${action.english ?? action.id}`);
            return actor;
        }
        const reflects = action.type === "呪文" ? target.status.bounce > 0 : action.type === "ブレス" && target.status.breathBounce > 0;
        if (target.side !== actor.side && reflects) {
            note(`${target.name} bounces ${action.english ?? action.id}`);
            return actor;
        }
        return target;
    }
    function runTraitAction(f, entry, extra = {}) {
        const action = row(entry.action);
        if (!action)
            return;
        if (!extra.dying && !random.chance(entry.rate))
            return;
        if (extra.dying && entry.rate < 1 && !random.chance(entry.rate))
            return;
        perform(f, action, extra.killer ?? null, { free: true, trait: true, dying: extra.dying, killer: extra.killer, overkill: extra.overkill });
    }
    function roundStart() {
        if (coop)
            (coop.multByRound ??= []).push(+coop.mult().toFixed(3));
        springTraps();
        if (coop) {
            coop.exhaustedNow = coop.exhausted > 0;
            if (coop.exhaustedNow)
                note(`${coop.boss.name} is too exhausted to move`);
        }
        for (const f of [...A, ...B]) {
            refresh(f);
            if (!f.alive)
                continue;
            if (round === 1) {
                for (const entry of f.tr.battleStart)
                    if (random.chance(entry.rate))
                        applyToken(f, f, entry.token, 1, true);
            }
            for (const entry of f.tr.roundStart) {
                if (entry.token) {
                    if (entry.below != null && hpShare(f) > entry.below)
                        continue;
                    if (entry.once && f.used.has(entry.id))
                        continue;
                    if (!random.chance(entry.rate))
                        continue;
                    if (entry.once)
                        f.used.add(entry.id);
                    applyToken(f, f, entry.token, 1, true);
                    continue;
                }
                if (entry.parity != null && round % 2 !== entry.parity)
                    continue;
                if (entry.watch) {
                    const allies = living(alliesOf(f));
                    const need = entry.action === "ひかりのはどう" ? allies.some((a) => BAD.some((k) => (k === "stun" ? a.status.stun : a.status[k] > 0))) : allies.some(ailing);
                    if (!need)
                        continue;
                }
                runTraitAction(f, entry);
            }
        }
    }
    function roundEnd() {
        const turnHeal = codeStatus() && codeTrig() && RULES.autoHealTurnEnd !== false && codeOn() && !coop;
        if (RULES.turnOrder !== "steps" && !turnHeal)
            for (const f of [...A, ...B])
                autoRecover(f);
        for (const f of [...A, ...B]) {
            if (!f.alive && f.reanimateAt === round) {
                f.reanimateAt = null;
                revive(f, 0);
            }
            if (!f.alive)
                continue;
            for (const entry of f.tr.roundEnd) {
                if (entry.parity != null && round % 2 !== entry.parity)
                    continue;
                if (entry.action === "ちからため") {
                    if (random.chance(entry.rate))
                        f.status.charge = true;
                    continue;
                }
                if (entry.action === "星のおくりもの") {
                    if (codeStatus()) {
                        if (random.chance(entry.rate))
                            csApply(f, f, [{ name: random.pick(["攻撃力補正", "守備力補正", "すばやさ補正", "かしこさ補正"]), stage: 2 }], { mode: "direct" });
                    }
                    else if (random.chance(entry.rate))
                        setStage(f, random.pick(["attack", "defence", "agility", "wisdom"]), 2);
                    continue;
                }
                runTraitAction(f, entry);
            }
            if (f.party && f !== f.party.members[0]) {
                f.defend = 0;
                continue;
            }
            if (f.party)
                f.status.stun = false;
            if (!codeStatus() && f.status.poison > 0) {
                const amount = Math.min(RULES.poisonCap * f.status.poisonLevel, f.maxHp * RULES.poisonShare * f.status.poisonLevel);
                hurt(f, amount, null);
            }
            if (!f.alive)
                continue;
            if (!codeStatus()) {
                for (const stat of Object.keys(f.stageTurns)) {
                    if (f.stageTurns[stat] > 0 && --f.stageTurns[stat] === 0)
                        f.stages[stat] = 0;
                }
                if (f.breathTurns > 0 && --f.breathTurns === 0)
                    f.breath = 0;
                if (f.status.defOne > 0)
                    f.status.defOne -= 1;
                for (const key of ["sleep", "paralysis", "confusion", "seal", "breathSeal", "critSeal", "dazzle", "bounce", "breathBounce", "mist", "evasion"]) {
                    if (f.status[key] > 0)
                        f.status[key] -= 1;
                }
            }
            f.defend = 0;
            f.status.cover = false;
        }
        if (coop)
            coopRoundEnd();
    }
    function coopRoundEnd() {
        if (coop.exhaustedNow) {
            coop.exhausted -= 1;
            if (coop.exhausted <= 0) {
                coop.exhaustedNow = false;
                coop.exhausted = 0;
            }
        }
        else if (coop.enraged > 0) {
            coop.enraged -= 1;
            if (coop.enraged === 0) {
                coop.exhausted = RULES.coop.exhaustedRounds ?? coop.wither.count[0] ?? 1;
                note(`${coop.boss.name} is exhausted`);
            }
        }
        else if (coop.gauge >= 1 && coop.boss.alive) {
            coop.level = Math.min(3, coop.level + 1);
            coop.peakLevel = Math.max(coop.peakLevel, coop.level);
            coop.enraged = coop.rage.count[0];
            coop.enrages = (coop.enrages ?? 0) + 1;
            coop.gauge = 0;
            note(`${coop.boss.name} is enraged (level ${coop.level})`);
        }
        for (const party of coop.parties) {
            if (party.alive)
                continue;
            if (round > party.downSince)
                coop.addBond(party, RULES.coop.cheerPoints);
            if (round - party.downSince >= RULES.coop.reviveRounds) {
                party.alive = true;
                party.hp = Math.max(1, Math.floor(party.maxHp * RULES.coop.reviveHp));
                party.mp = party.maxMp;
                note(`party ${party.id} is back at ${party.hp}/${party.maxHp} HP`);
            }
        }
    }
    function bossMove() {
        if (coop.level > 0) {
            const weights = coop.rageWeights[coop.level];
            let pick = random() * weights.reduce((s, v) => s + v, 0);
            let index = 0;
            for (; index < weights.length - 1; index += 1) {
                pick -= weights[index];
                if (pick < 0)
                    break;
            }
            const table = coop.data.rage[index] ?? coop.data.rage.find(Boolean);
            if (table && table !== coop.tableRef) {
                coop.tableRef = table;
                coop.table = table.actions;
                coop.pointer = table.start === "ランダム" ? random.int(0, 9) : Number(table.start) || 0;
            }
        }
        const id = coop.table[coop.pointer % coop.table.length];
        coop.pointer += 1;
        return row(`共闘_${id}`) ?? row(id) ?? row("攻撃");
    }
    function bestDamage(f, enemies) {
        let best = 0;
        for (const action of f.t.actions) {
            const effect = action.effects.find((e) => DAMAGE_KINDS.has(e.kind));
            if (!effect || effect.side !== "enemy")
                continue;
            let total = 0;
            for (const target of enemies) {
                const fig = figures(f, target, action);
                if (!fig)
                    continue;
                total += (fig.low + fig.high) / 2;
                if (!effect.target.includes("全体") && !(f.tr.collective && effect.kind === "attack"))
                    break;
            }
            best = Math.max(best, total);
        }
        return best;
    }
    function physicalShare(f) {
        if (f._physical != null)
            return f._physical;
        let physical = 0;
        let magic = 0;
        for (const action of f.t.actions) {
            const effect = action.effects.find((e) => DAMAGE_KINDS.has(e.kind));
            if (!effect || effect.side !== "enemy")
                continue;
            if (effect.kind === "spell")
                magic += 1;
            else if (action.type === "物理")
                physical += 1;
        }
        f._physical = physical + magic === 0 ? 0.5 : physical / (physical + magic);
        return f._physical;
    }
    function hasType(list, type) {
        return list.some((f) => f.t.actions.some((a) => a.type === type && a.category === "攻撃"));
    }
    function statusWorth(target, key) {
        const p = target.power;
        switch (key) {
            case "sleep":
                return target.status.sleep > 0 ? 0 : (RULES.wakeOnHit ? 0.6 : 1.1) * p;
            case "paralysis":
                return target.status.paralysis > 0 ? 0 : 1.1 * p;
            case "confusion":
                return target.status.confusion > 0 ? 0 : 0.7 * p;
            case "stun":
                return target.status.stun ? 0 : 0.5 * p;
            case "seal":
                return target.status.seal > 0 ? 0 : 0.8 * p * (1 - physicalShare(target));
            case "breathSeal":
                return 0;
            case "critSeal":
                return 0;
            case "dazzle":
                return target.status.dazzle > 0 ? 0 : 0.5 * p * physicalShare(target);
            case "poison":
                return target.status.poison > 0 ? 0 : Math.min(target.hp, target.maxHp * RULES.poisonShare * 3);
            default:
                return 0;
        }
    }
    function tokenWorth(actor, target, token, rate, ignore) {
        if (target.party && target.side === actor.side && !target._partyView) {
            const view = Object.create(target);
            view._partyView = true;
            view.power = target.party.members.filter((f) => f.alive).reduce((s, f) => s + f.power, 0);
            return tokenWorth(actor, view, token, rate, ignore);
        }
        const inner = token.replace(/^\((.*)\)$/, "$1");
        let worth = 0;
        for (const piece of inner.split("&")) {
            const stageMatch = /^(.*補正)(?:\((-?\d+)\))?$/.exec(piece);
            if (stageMatch) {
                const step = stageMatch[2] == null ? 1 : Number(stageMatch[2]);
                if (stageMatch[1] === "息ダメージ軽減補正") {
                    if (target.breath >= 2 || !hasType(enemiesOf(actor), "ブレス"))
                        continue;
                    worth += rate * 0.12 * target.maxHp * Math.min(step, 2 - target.breath);
                    continue;
                }
                const stat = STAGE_KEYS[stageMatch[1]];
                if (!stat)
                    continue;
                const now = target.stages[stat];
                const next = Math.max(-2, Math.min(2, now + step));
                const gain = Math.abs(next - now);
                if (!gain)
                    continue;
                const enemy = target.side !== actor.side;
                if (enemy && step > 0)
                    continue;
                if (!enemy && step < 0)
                    continue;
                const chance = enemy ? rate * resistFactor(actor, target, "weakness", ignore) : rate;
                let per = 0;
                if (stat === "attack")
                    per = 0.25 * target.power * physicalShare(target);
                else if (stat === "wisdom")
                    per = 0.12 * target.power * (1 - physicalShare(target));
                else if (stat === "defence")
                    per = enemy ? 0.08 * (coop && RULES.coop.buffBonus && target === coop.boss && !snappyParty(actor) ? living(A).reduce((s, f) => s + f.power, 0) : avgPower(alliesOf(actor))) : 0.06 * target.maxHp;
                else if (stat === "resist") {
                    worth += chance * Math.max(1, resistStageGain(actor, target, enemy ? -1 : 1, now, next));
                    continue;
                }
                else
                    per = 0.05 * target.power;
                if (coop && RULES.coop.buffBonus && actor.side === 0 && !snappyParty(actor) && (stat === "attack" || stat === "wisdom" || (enemy && target === coop.boss)))
                    per *= coop.mult() * (enemy ? coop.taken() : 1);
                worth += chance * per * gain * (round <= 10 ? 1 : 0.4);
                continue;
            }
            const ailment = AILMENTS[piece.replace(/\(.*\)$/, "")];
            if (ailment) {
                if (target.side === actor.side)
                    continue;
                const chance = rate * resistFactor(actor, target, ailment.resist, ignore);
                worth += chance * statusWorth(target, ailment.key);
                continue;
            }
            if (piece === "呪文反射")
                worth += target.status.bounce > 0 || !hasType(enemiesOf(actor), "呪文") ? 0 : 0.12 * target.maxHp;
            else if (piece === "全行動無効")
                worth += target.status.mist > 0 ? 0 : 0.1 * target.maxHp;
            else if (piece === "集中" && codeOn())
                worth += target.status.focus ? 0 : 0.5 * target.power;
            else if (piece === "ちからため" || piece === "共闘_ちからため")
                worth += target.status.charge ? 0 : 0.6 * target.power * physicalShare(target);
            else if (piece === "回避率")
                worth += target.status.evasion > 0 ? 0 : 0.05 * target.maxHp;
            else if (piece === "リザオラル")
                worth += target.status.reraise ? 0 : 0.3 * target.maxHp;
        }
        return worth;
    }
    function resistStageRounds() {
        const [low, high, weighting] = RULES.turns.stage.resist;
        const weights = COUNT_WEIGHTS[weighting] ?? [1];
        let total = 0;
        let sum = 0;
        for (let n = low; n <= high; n += 1) {
            const w = weights[Math.min(n - low, weights.length - 1)] ?? 0;
            total += w;
            sum += w * n;
        }
        return total ? sum / total : low;
    }
    function resistStageGain(actor, target, sign, now, next) {
        const side = sign < 0 ? actor.side : 1 - actor.side;
        const shift = next - now;
        const key = `${round}|${side}|${target.side}|${target.index}|${now}|${next}|${coop ? coop.bond : 0}`;
        const cached = resistGainCache.get(key);
        if (cached != null)
            return cached;
        const hitters = living(sides[side]);
        const spread = Math.max(1, coop && side === 1 ? coop.parties.filter((p) => p.alive).length : living(sides[1 - side]).length);
        const left = Math.max(1, Math.min(roundLimit - round + 1, resistStageRounds()));
        let total = 0;
        for (const f of hitters) {
            let before = 0;
            let after = 0;
            let once = false;
            for (const action of f.t.actions) {
                if (!action.attributeKey)
                    continue;
                const effect = action.effects.find((e) => DAMAGE_KINDS.has(e.kind));
                if (!effect || effect.side !== "enemy" || effect.kind === "fixed")
                    continue;
                if (!canUse(f, action))
                    continue;
                const spent = effect.kind === "spentMp";
                if (spent && f.t.variant !== "burst" && burstMate(f))
                    continue;
                const a = figures(f, target, action);
                const b = figures(f, target, action, { resistShift: shift });
                if (!a || !b)
                    continue;
                const wide = effect.target.includes("全体") || effect.target.includes("ランダム");
                const scale = wide ? 1 : 1 / spread;
                const x = ((a.low + a.high) / 2) * scale;
                const y = ((b.low + b.high) / 2) * scale;
                if (Math.max(x, y) > Math.max(before, after)) {
                    before = x;
                    after = y;
                    once = spent;
                }
            }
            const gain = (after - before) * (sign < 0 ? 1 : -1);
            if (gain <= 0)
                continue;
            total += once ? gain : gain * ((f.t.actionsPerTurn.min + f.t.actionsPerTurn.max) / 2) * left;
        }
        resistGainCache.set(key, total);
        if (resistGainCache.size > 4096)
            resistGainCache.clear();
        return total;
    }
    function avgPower(list) {
        const alive = living(list);
        return alive.length ? alive.reduce((s, f) => s + f.power, 0) / alive.length : 0;
    }
    function expectedHit(actor, target, action) {
        if (!target.alive)
            return 0;
        if (target.status.mist > 0)
            return 0;
        const fig = figures(actor, target, action);
        if (!fig)
            return 0;
        let value = (fig.low + fig.high) / 2;
        if (action.type === "ブレス" && fig.effect.kind !== "damage" && !fig.code)
            value *= breathMultiplier(target.breath);
        const hitsOf = fig.effect.hits ? (fig.effect.hits.min + fig.effect.hits.max) / 2 : 1;
        const capped = (v) => (!coop && RULES.pvpHitCap ? Math.min(v / hitsOf, RULES.pvpHitCap) * hitsOf : v);
        value = capped(value);
        if (action.type === "呪文" && target.status.bounce > 0)
            return -value * 0.5;
        if (action.type === "物理" && actor.status.dazzle > 0)
            value *= 1 - RULES.dazzleMiss;
        const gamble = gambleWeights(action);
        if (gamble) {
            const total = gamble.miss + gamble.hit + gamble.crit;
            const critFig = figures(actor, target, action, { crit: true });
            const critValue = critFig && !target.tr.critGuard ? capped((critFig.low + critFig.high) / 2) : 0;
            value = (value * gamble.hit + critValue * gamble.crit) / total;
        }
        return value;
    }
    function damageWorth(actor, target, amount) {
        if (amount <= 0)
            return amount;
        const capped = Math.min(amount, target.hp);
        const kill = amount >= target.hp ? 0.4 * target.power + 0.15 * target.maxHp : 0;
        const wake = RULES.wakeOnHit && target.status.sleep > 0 && !kill ? 0.6 * target.power : 0;
        return capped + kill - wake;
    }
    function appraise(actor, action) {
        const allies = living(alliesOf(actor));
        const enemies = living(enemiesOf(actor));
        const dead = alliesOf(actor).filter((f) => !f.alive);
        const damage = action.effects.find((e) => DAMAGE_KINDS.has(e.kind));
        let best = { value: 0, target: null };
        const consider = (value, target) => {
            if (value > best.value)
                best = { value, target };
        };
        if (headsOf(action.effects)["自殺"] === true) {
            if (headsOf(action.effects)["メガンテ即死"] === true) {
                const base = Math.min(1, mpCost(actor, action) / RULES.kamikazeeMp);
                const gain = enemies.reduce((s, t) => s + base * resistFactor(actor, t, "suddenDeath", false) * (t.hp + t.power), 0);
                consider(gain - actor.hp - 2 * actor.power, null);
            }
            else if (dead.length >= 2) {
                consider(dead.reduce((s, f) => s + f.maxHp, 0) - actor.hp - actor.power, null);
            }
            return best;
        }
        if (damage && damage.side === "enemy") {
            const collective = actor.tr.collective && damage.kind === "attack" && damage.target === "敵単体";
            const squad = action.id === "攻撃" && actor.tr.hitSquad > 1 ? (codeOn() ? 1 : actor.tr.hitSquad * (RULES.hitSquad[actor.tr.hitSquad] ?? 0.5)) : 1;
            const statusEffect = action.effects.find((e) => e.kind === "status");
            const extra = (target) => {
                if (!statusEffect || statusEffect.mode !== "付与")
                    return 0;
                return tokenWorth(actor, target, statusEffect.status.token, rateFrom(pickChance(statusEffect.chance), statusEffect, actor), false);
            };
            if (damage.target.includes("全体") || collective) {
                let total = 0;
                for (const target of enemies)
                    total += damageWorth(actor, target, expectedHit(actor, target, action) * squad) + extra(target);
                consider(total, null);
            }
            else if (damage.target.includes("ランダム")) {
                const hits = (damage.hits.min + damage.hits.max) / 2;
                const pool = damage.target.startsWith("敵味方") ? (coop && RULES.coop.snappyFrenzy && actor.party ? anyoneOf(actor) : [...enemies, ...allies.filter((f) => f !== actor)]) : enemies;
                let total = 0;
                for (const target of pool) {
                    const per = expectedHit(actor, target, action) / Math.max(1, damage.hits.max);
                    const share = (per * hits) / pool.length;
                    total += target.side === actor.side ? (snappyParty(actor) ? damageWorth(actor, coop.boss, share) : -1.2 * Math.min(target.hp, share)) : damageWorth(actor, target, share);
                }
                consider(total, null);
            }
            else {
                for (const target of enemies)
                    consider(damageWorth(actor, target, expectedHit(actor, target, action) * squad) + extra(target), target);
            }
        }
        else if (damage) {
            const targets = damage.target.includes("全体") ? allies : null;
            if (damage.pool === "MP") {
                const missing = allies.reduce((s, f) => s + (f.maxMp - f.mp), 0);
                consider(Math.min(missing, 100) * 0.3, null);
            }
            else if (targets) {
                let total = 0;
                for (const target of targets) {
                    if (hpShare(target) > 0.8)
                        continue;
                    total += Math.min(target.maxHp - target.hp, healAmount(actor, damage, target));
                }
                consider(total * 1.1, null);
            }
            else {
                for (const target of damage.target === "自分" ? [actor] : allies) {
                    if (hpShare(target) > 0.7)
                        continue;
                    const need = target.maxHp - target.hp;
                    consider(Math.min(need, healAmount(actor, damage, target)) * (hpShare(target) < 0.35 ? 1.5 : 1.1), target);
                }
            }
        }
        for (const effect of action.effects) {
            if (effect === damage)
                continue;
            if (effect.kind === "status" && !damage) {
                const ignore = headsOf(action.effects)["状態変化耐性無効"] === true;
                const rate = rateFrom(pickChance(effect.chance), effect, actor);
                const group = effect.side === "enemy" ? enemies : effect.side === "self" ? [actor] : allies;
                const all = (effect.target ?? "").includes("全体");
                if (effect.mode === "解除") {
                    const token = effect.status.token;
                    let total = 0;
                    for (const target of group) {
                        if (token === "良い効果") {
                            total += Object.values(target.stages).reduce((s, v) => s + Math.max(0, v), 0) * 0.15 * target.power;
                            if (target.status.bounce > 0 && hasType(allies, "呪文"))
                                total += 0.2 * target.power;
                        }
                        else {
                            const keys = token === "悪い効果" ? BAD : token.replace(/^\((.*)\)$/, "$1").split("&").map((p) => AILMENTS[p]?.key).filter(Boolean);
                            for (const key of keys)
                                if (key === "stun" ? target.status.stun : target.status[key] > 0)
                                    total += 0.8 * target.power;
                        }
                    }
                    consider(total, null);
                    continue;
                }
                if (all || effect.side === "self") {
                    let total = 0;
                    for (const target of group)
                        total += tokenWorth(actor, target, effect.status.token, rate, ignore);
                    consider(total, null);
                }
                else {
                    for (const target of group)
                        consider(tokenWorth(actor, target, effect.status.token, rate, ignore), target);
                }
                continue;
            }
            if (effect.kind === "instant") {
                const rate = effect.fixed ? rateFrom(pickChance(effect.chance), null, actor) : rateFrom(pickChance(effect.chance), effect, actor);
                const all = effect.target.includes("全体");
                let total = 0;
                for (const target of enemies) {
                    const v = rate * resistFactor(actor, target, "suddenDeath", false) * (target.hp + target.power);
                    if (all)
                        total += v;
                    else
                        consider(v, target);
                }
                if (all)
                    consider(total, null);
                continue;
            }
            if (effect.kind === "raw" && (effect.head === "蘇生" || effect.head === "蘇生回復") && dead.length) {
                const rate = rateFrom(pickChance(effect.chance), null, actor);
                consider(rate * (dead[0].maxHp * 0.5 + dead[0].power * 2), dead[0]);
            }
            if (effect.kind === "defend") {
                consider(hpShare(actor) < 0.25 && action.id === "だいぼうぎょ" ? 0.3 * actor.maxHp : 1, null);
            }
        }
        if (coop && actor.side === 0)
            best.value += bondWorth(actor, action);
        const cost = mpCost(actor, action);
        if (cost > 0) {
            const scarcity = 1 + (1 - actor.mp / Math.max(1, actor.maxMp));
            const left = Math.max(1, roundLimit - round + 1);
            const drain = Math.min(1, cost / Math.max(1, actor.maxMp));
            best.value -= cost * 0.5 * scarcity * (1 + RULES.mpFuture * (left - 1) * drain);
        }
        return best;
    }
    function bondWorth(actor, action) {
        const points = coop.bondPoints[action.category] ?? 0;
        if (!points || coop.mult() >= RULES.coop.bondCap)
            return 0;
        const reps = coop.reps;
        const wide = (e) => (e.target ?? "").includes("全体");
        const count = (e, list) => (wide(e) ? list.length : Math.min(1, list.length));
        let parties = 0;
        const damage = action.effects.find((e) => DAMAGE_KINDS.has(e.kind));
        if (damage && damage.side !== "enemy") {
            parties = count(damage, reps.filter((f) => f.alive && (damage.pool === "MP" ? f.mp < f.maxMp : f.hp < f.maxHp)));
        }
        for (const e of action.effects) {
            if (e.kind === "status" && e.side !== "enemy") {
                const group = e.side === "self" ? [actor] : reps.filter((f) => f.alive);
                const need = e.mode === "解除" ? group.filter((f) => ailing(f)) : group.filter((f) => tokenWorth(actor, f, e.status.token, 1, true) > 0);
                parties = Math.max(parties, e.side === "self" ? Math.min(1, need.length) : count(e, need));
            }
            if (e.kind === "raw" && (e.head === "蘇生" || e.head === "蘇生回復")) {
                const dead = reps.filter((f) => !f.alive);
                parties = Math.max(parties, e.raw.includes("全体") ? dead.length : Math.min(1, dead.length));
            }
        }
        if (!parties)
            return 0;
        const perRound = living(A).reduce((s, f) => s + f.power * ((f.t.actionsPerTurn.min + f.t.actionsPerTurn.max) / 2), 0);
        const roundsLeft = Math.max(0, RULES.maxRounds - round);
        return points * parties * RULES.coop.bondRate * perRound * roundsLeft * 0.5;
    }
    function hitsOwnSide(action) {
        return action.effects.some((e) => typeof e.target === "string" && e.target.startsWith("敵味方"));
    }
    function snappyParty(actor) {
        if (!coop || !actor.party)
            return false;
        return (actor.party.snappy ??= actor.party.members.some((f) => f.tr.onDeath.some((e) => e.action === "わるあがき" || e.action === "最後のあがき")));
    }
    function anyoneOf(actor) {
        if (coop && RULES.coop.snappyFrenzy && actor.party)
            return living([coop.boss, ...actor.party.members]).filter((f) => f !== actor);
        return living([...A, ...B]).filter((f) => f !== actor);
    }
    function burstMate(actor) {
        const team = actor.party ? actor.party.members : alliesOf(actor);
        return team.some((f) => f !== actor && f.alive && f.t.variant === "burst");
    }
    function choose(actor, attackOnly = false) {
        const order = round === firstRound && actor.side === 0 && !actor.orderUsed ? options.forced?.[actor.index] : null;
        if (order) {
            actor.orderUsed = true;
            const action = actor.t.actions.find((a) => a.id === order.actionId) ?? row(order.actionId);
            if (action && canUse(actor, action)) {
                const t = order.target ? sides[order.target.side]?.[order.target.index] : null;
                return { action, value: Infinity, target: t && t.alive ? t : appraise(actor, action).target };
            }
        }
        const prio = coop && RULES.coop.priority && actor.party && !attackOnly && RULES.coop.priority.parties.includes(coop.parties.indexOf(actor.party)) ? RULES.coop.priority : null;
        if (prio) {
            const usable = actor.t.actions.filter((a) => canUse(actor, a));
            const reps = coop.reps;
            const down = reps.filter((f) => !f.alive && !f.noRevive);
            if (down.length) {
                const revive = usable.find((a) => a.id === "ザオリク") ?? usable.find((a) => a.id === "ザオラル") ?? usable.find((a) => a.category === "蘇生" && !a.effects.some((e) => e.head === "自殺"));
                if (revive)
                    return { action: revive, value: Infinity, target: down[0] };
            }
            if (reps.some((f) => f.alive && f.hp < f.maxHp * prio.heal)) {
                const heals = usable.filter((a) => a.category === "回復" && a.effects.some((e) => DAMAGE_KINDS.has(e.kind) && (e.target ?? "").includes("全体")));
                const heal = heals.sort((a, b) => (b.id === "ベホマズン") - (a.id === "ベホマズン"))[0];
                if (heal)
                    return { action: heal, value: Infinity, target: null };
            }
            let best = null;
            for (const a of usable) {
                if (a.category !== "援護" && a.category !== "弱体")
                    continue;
                const v = appraise(actor, a);
                if (v.value > 0 && (!best || v.value > best.value))
                    best = { action: a, value: v.value, target: v.target };
            }
            if (best)
                return best;
        }
        const policy = options.policy?.[actor.side]?.[actor.index];
        if (policy && !actor.t.only && random() < (options.policyFollow ?? 1)) {
            const usable = actor.t.actions.filter((a) => policy[a.id] > 0 && canUse(actor, a));
            const total = usable.reduce((n, a) => n + policy[a.id], 0);
            if (total > 0) {
                let r = random() * total;
                const action = usable.find((a) => (r -= policy[a.id]) <= 0) ?? usable[usable.length - 1];
                return { action, value: 0, target: appraise(actor, action).target };
            }
        }
        const rot = actor.t.rotation;
        if (rot) {
            const table = rot.half && actor.hp < actor.maxHp / 2 ? rot.half : rot.base;
            if (actor.rotTable !== table) {
                actor.rotTable = table;
                actor.rotPtr = table.start === "ランダム" ? random.int(0, table.actions.length - 1) : Number(table.start) || 0;
            }
            for (let tries = 0; tries < table.actions.length; tries += 1) {
                const id = table.actions[actor.rotPtr % table.actions.length];
                actor.rotPtr += 1;
                const action = actor.t.actions.find((a) => a.id === id) ?? row(id);
                if (action && canUse(actor, action))
                    return { action, value: 0, target: appraise(actor, action).target };
            }
            return { action: row("攻撃"), value: 0, target: appraise(actor, row("攻撃")).target };
        }
        if (codeAI())
            return codeChoose(actor);
        if (actor.t.only) {
            const fixed = actor.t.actions.find((action) => canUse(actor, action));
            return { action: fixed ?? row("防御"), value: 0, target: null };
        }
        let pick = { action: row("攻撃"), value: -Infinity, target: null };
        let trap = null;
        const weighed = options.explain ? [] : null;
        for (const action of actor.t.actions) {
            if (!canUse(actor, action))
                continue;
            if (coop && RULES.coop.ordered && hitsOwnSide(action) && !(RULES.coop.snappyFrenzy && snappyParty(actor)))
                continue;
            if (RULES.coop.snappyFrenzy && snappyParty(actor) && action.category === "回復")
                continue;
            const holdUntil = RULES.supportUntil?.[actor.t.id];
            if (holdUntil && round <= holdUntil && action.category === "攻撃")
                continue;
            if (attackOnly && action.category !== "攻撃")
                continue;
            if (actor.t.variant !== "burst" && action.effects.some((e) => e.kind === "spentMp") && burstMate(actor))
                continue;
            const score = appraise(actor, action);
            const value = score.value * (1 + 0.08 * random());
            weighed?.push(`${action.english ?? action.id}=${Math.round(value)}`);
            const isTrap = RULES.trapFocus > 0 && headsOf(action.effects)["設置"] === true && action.effects.some((e) => DAMAGE_KINDS.has(e.kind));
            if (isTrap) {
                if (value > 0 && (!trap || value > trap.value))
                    trap = { action, value, target: score.target };
            }
            else if (value > pick.value)
                pick = { action, value, target: score.target };
        }
        if (weighed)
            note(`${actor.name} weighs ${weighed.join(" ")}`);
        if (trap && (trap.value >= RULES.trapFocus * pick.value || trap.value > pick.value))
            return trap;
        return pick;
    }
    function act(actor, step = null, preset = null) {
        if (!actor.alive)
            return;
        if (coop && actor === coop.boss) {
            if (step === "attack") {
                const move = actor.pendingMoves?.shift();
                if (move)
                    perform(actor, move, null);
                return;
            }
            if (coop.exhaustedNow)
                return;
            if (actor.status.stun) {
                actor.status.stun = false;
                return;
            }
            const m = RULES.coop.massacre;
            if (m && coop.enraged > 0 && coop.level >= m.level && coop.massacreAt !== coop.enrages && step !== "attack") {
                coop.massacreAt = coop.enrages;
                note(`${actor.name} uses Massacre`);
                for (const party of coop.parties)
                    if (party.alive)
                        hurt(party.members[0], m.damage, actor);
                return;
            }
            const move = bossMove();
            if (step === "support" && move.category === "攻撃") {
                (actor.pendingMoves ??= []).push(move);
                return;
            }
            perform(actor, move, null);
            return;
        }
        if (step === "attack") {
            if (actor.status.stun || actor.status.sleep > 0 || actor.status.paralysis > 0)
                return;
            const pick = choose(actor, true);
            if (headsOf(pick.action.effects)["回数制限"] === true)
                actor.used.add(pick.action.id);
            perform(actor, pick.action, pick.target);
            return;
        }
        if (actor.status.stun) {
            if (!actor.party && !codeStatus())
                actor.status.stun = false;
            note(`${actor.name} is stunned`);
            return;
        }
        if (actor.status.sleep > 0) {
            note(`${actor.name} is asleep`);
            if (actor.tr.sleepTwitch) {
                for (const target of living(enemiesOf(actor)))
                    strike(actor, target, row("攻撃"), row("攻撃").effects[0]);
            }
            return;
        }
        if (actor.status.paralysis > 0) {
            note(`${actor.name} is paralysed`);
            return;
        }
        if (RULES.confusedAlways && codeStatus() && actor.status.confusion > 0 && !actor.tr.agentOfChaos) {
            if (random.chance(0.05)) {
                note(`${actor.name} cowers`);
                return;
            }
            strike(actor, random.pick(living([...A, ...B])), row("攻撃"), row("攻撃").effects[0]);
            return;
        }
        if (actor.status.confusion > 0 && (actor.tr.agentOfChaos || random.chance(0.5))) {
            const pool = actor.tr.agentOfChaos ? living(enemiesOf(actor)) : living([...A, ...B]).filter((f) => f !== actor);
            if (pool.length)
                strike(actor, random.pick(pool), row("攻撃"), row("攻撃").effects[0], { forceCrit: actor.tr.agentOfChaos });
            return;
        }
        if (codeTrig() && actor.chargeArmed) {
            const charged = actor.chargeArmed;
            actor.chargeArmed = null;
            perform(actor, charged, null, { free: true, release: true });
            return;
        }
        const pick = preset && canUse(actor, preset.action) ? preset : choose(actor);
        if (step === "support" && pick.action.category === "攻撃") {
            actor.attackSlots = (actor.attackSlots ?? 0) + 1;
            return;
        }
        if (headsOf(pick.action.effects)["回数制限"] === true)
            actor.used.add(pick.action.id);
        perform(actor, pick.action, pick.target);
    }
    function autoRecover(f) {
        if (codeTrig()) {
            for (const [t, pool, max] of [[f.tr.autoHp, "hp", f.maxHp], [f.tr.autoMp, "mp", f.maxMp]]) {
                if (!f.alive || !t)
                    continue;
                const amount = Math.max(1, Math.min(t.cap, Math.round(max * t.share * (t.low + random() * (t.high - t.low)))));
                if (pool === "hp") {
                    if (f.hp < f.maxHp)
                        note(`${f.name} Auto-Restora`);
                    heal(f, amount);
                }
                else {
                    if (f.mp < f.maxMp)
                        note(`${f.name} Auto-Cadabra`);
                    f.mp = Math.min(f.maxMp, f.mp + amount);
                }
            }
            return;
        }
        if (f.alive && f.tr.autoHp) {
            const amount = Math.min(f.tr.autoHp.cap, f.maxHp * f.tr.autoHp.share) * (f.tr.autoHp.low + random() * (f.tr.autoHp.high - f.tr.autoHp.low));
            heal(f, amount);
        }
        if (f.alive && f.tr.autoMp) {
            const amount = Math.min(f.tr.autoMp.cap, f.maxMp * f.tr.autoMp.share) * (f.tr.autoMp.low + random() * (f.tr.autoMp.high - f.tr.autoMp.low));
            f.mp = Math.min(f.maxMp, f.mp + Math.floor(amount));
        }
    }
    function leadOf(f) {
        if (RULES.burstLast && f.t.variant === "burst")
            return -1;
        return RULES.selflessPriority && f.t.only ? (f.t.actions[0]?.priority ?? 0) : 0;
    }
    const BUCKET = { その他: 0, 効果なし: 0, システム: 0, 援護: 1, 蘇生: 2, 状態回復: 3, 回復: 4, 弱体: 6, 攻撃: 6 };
    function bucketRound() {
        const entries = [];
        for (const f of living([...A, ...B])) {
            const count = random.int(f.t.actionsPerTurn.min, f.t.actionsPerTurn.max);
            for (let i = 0; i < count; i += 1) {
                const pick = choose(f);
                entries.push({ f, i, pick, bucket: BUCKET[pick.action.category] ?? 6, speed: staged(f.agility, f.stages.agility, "agility") });
            }
        }
        entries.sort((x, y) => x.bucket - y.bucket || y.speed - x.speed || x.f.side - y.f.side || x.f.index - y.f.index || x.i - y.i);
        for (const e of entries) {
            const f = e.f;
            if (!f.alive)
                continue;
            if (!living(enemiesOf(f)).length)
                break;
            f.killed = false;
            act(f, null, e.pick);
            if (f.killed && f.tr.bloodlust && f.bloodlustRound !== round && f.alive && living(enemiesOf(f)).length) {
                f.bloodlustRound = round;
                act(f);
            }
            if (over())
                break;
        }
    }
    const leech = [];
    const speedOf = (f) => staged(f.agility, f.stages.agility, "agility");
    function steppedRound() {
        const teams = new Map();
        for (const f of living([...A, ...B])) {
            const key = f.party ?? (f.side === 0 ? A : B);
            if (!teams.has(key))
                teams.set(key, []);
            teams.get(key).push(f);
        }
        const order = [...teams.values()]
            .map((list) => ({ list, speed: (list.reduce((s, f) => s + speedOf(f), 0) / list.length) * (0.75 + 0.25 * random()) }))
            .sort((x, y) => y.speed - x.speed);
        for (const { list } of order) {
            const members = list
                .map((f) => ({ f, lead: leadOf(f), speed: speedOf(f) * (0.75 + 0.25 * random()) }))
                .sort((x, y) => y.lead - x.lead || y.speed - x.speed)
                .map((x) => x.f);
            for (const f of members) {
                f.attackSlots = 0;
                f.pendingMoves = [];
            }
            for (const f of members) {
                if (!f.alive)
                    continue;
                const count = random.int(f.t.actionsPerTurn.min, f.t.actionsPerTurn.max);
                for (let i = 0; i < count && f.alive; i += 1) {
                    if (!living(enemiesOf(f)).length)
                        break;
                    act(f, "support");
                }
                if (over())
                    return;
            }
            for (const f of members) {
                const slots = f.pendingMoves.length || f.attackSlots;
                for (let i = 0; i < slots && f.alive; i += 1) {
                    if (!living(enemiesOf(f)).length)
                        break;
                    f.killed = false;
                    act(f, "attack");
                    if (f.killed && f.tr.bloodlust && f.bloodlustRound !== round && f.alive && living(enemiesOf(f)).length) {
                        f.bloodlustRound = round;
                        act(f, "attack");
                    }
                }
                if (over())
                    return;
            }
            for (const { f, hp, mp } of leech.splice(0)) {
                if (!f.alive)
                    continue;
                heal(f, hp);
                f.mp = Math.min(f.maxMp, f.mp + mp);
            }
            for (const f of members)
                autoRecover(f);
            if (over())
                return;
        }
    }
    if (options.start) {
        for (const [list, rows] of [[A, options.start.A], [B, options.start.B]]) {
            (rows ?? []).forEach((s, i) => {
                const f = list[i];
                if (!f || !s)
                    return;
                for (const k of s.used ?? [])
                    f.used.add(k);
                if (s.deaths) {
                    f.deaths = s.deaths;
                    kills[1 - f.side] += s.deaths;
                }
                if (!f.alive)
                    return;
                if (options.start.battleStart)
                    for (const entry of f.tr.battleStart)
                        if (random.chance(entry.rate))
                            applyToken(f, f, entry.token, 1, true);
                for (const token of s.tokens ?? [])
                    applyToken(f, f, token, 1, true);
            });
        }
    }
    for (const f of [...A, ...B])
        refresh(f);
    for (const f of A)
        f.power = Math.max(1, bestDamage(f, B));
    for (const f of B)
        f.power = Math.max(1, bestDamage(f, A));
    if (options.probe)
        return { power: A.map((f) => bestDamage(f, B)) };
    const over = () => !living(A).length || !living(B).length || Boolean(coop && RULES.coop.endOnWipe && !coop.parties[0].alive);
    let winner = null;
    let trackedRounds = null;
    const roundLimit = coop && RULES.coop.maxRounds ? RULES.coop.maxRounds : RULES.maxRounds;
    round = Math.max(0, (options.round ?? 1) - 1);
    const firstRound = round + 1;
    const stopAt = options.rounds ? Math.min(roundLimit, round + options.rounds) : roundLimit;
    if (options.hitProbe) {
        const pr = options.hitProbe;
        if (coop) {
            coop.bond = Math.max(0, ((pr.bonus ?? 1) - 1) / RULES.coop.bondRate);
            coop.level = pr.rage ?? 0;
            coop.enraged = pr.rage ? 1 : 0;
        }
        const actor = A[pr.index];
        if (pr.stats)
            for (const [k, v] of Object.entries(pr.stats))
                if (k in actor.base)
                    actor.base[k] = actor[k] = v;
        const action = actor.t.actions.find((x) => x.id === pr.action || x.english === pr.action);
        if (!action)
            return { probe: null, error: `no action ${pr.action}`, actions: actor.t.actions.map((x) => x.english ?? x.id) };
        actor.acting = action;
        if (pr.round)
            round = pr.round;
        if (pr.setup)
            pr.setup(A, B);
        const victim = B[pr.target ?? 0];
        const fx = action.effects.find((e) => DAMAGE_KINDS.has(e.kind));
        if (!fx)
            return { probe: null, error: `no damage effect in ${pr.action}` };
        const sq = codeOn() ? squadOf(actor, action, fx) : 1;
        const code = codeOn() && fx ? { normal: codeWindow(actor, victim, action, fx, { spent: actor.mp, n: sq }), crit: codeWindow(actor, victim, action, fx, { crit: true, spent: actor.mp, n: sq }), squad: sq } : null;
        if (code) {
            code.dodge = action.type === "物理" && victim.side !== actor.side ? codeDodge(actor, victim, action) : 0;
            code.dodge = fx.kind === "attack" || (fx.kind === "statAttack" && fx.stat === "attack") ? (victim.side !== actor.side ? codeDodge(actor, victim, action) : 0) : 0;
            code.critRate = fx.kind === "attack" ? codeCritRate(actor) : fx.kind === "spell" || action.type === "呪文" ? codeSpellCritRate(actor) : 0;
        }
        if (code)
            return { probe: { normal: figures(actor, victim, action), crit: figures(actor, victim, action, { crit: true }), hits: fx?.hits ?? null, code } };
        return { probe: { normal: figures(actor, B[0], action), crit: figures(actor, B[0], action, { crit: true }), hits: action.effects.find((e) => DAMAGE_KINDS.has(e.kind))?.hits ?? null } };
    }
    if (options.aiProbe) {
        const pr = options.aiProbe;
        round = pr.round ?? 1;
        if (pr.roundStart)
            roundStart();
        if (pr.setup)
            pr.setup(A, B);
        for (const f of [...A, ...B])
            refresh(f);
        const actor = (pr.side === 1 ? B : A)[pr.index];
        const { cands, ctx } = codeScored(actor, { ...(pr.o ?? {}), trace: true });
        const T0 = aiTables();
        return { ai: { intel: ctx.intel, strategy: ctx.strategy, cands: cands.map((c) => ({ id: c.action.id, name: c.action.english ?? c.action.id, target: c.target ? { side: c.target.side, index: c.target.index } : null, s: c.s, base: T0.categories[aiCategory(c.action)].base[ctx.tier(c.action)]?.[ctx.strategy], cat: T0.categories[aiCategory(c.action)].id, trace: c.trace, dmg: c.ap.enemyDmg, own: c.ap.ownDmg, kills: c.ap.kills.length, rank: c.dmgRank })) } };
    }
    while (round < stopAt) {
        round += 1;
        roundStart();
        if (RULES.turnOrder === "buckets" || (codeOn() && !coop)) {
            if (codeOn() && !coop)
                bucketRoundCode();
            else
                bucketRound();
            if (options.onRound)
                options.onRound(round, A, B, kills, "actions");
            if (over()) {
                if (options.trackRounds)
                    (trackedRounds ??= []).push({ A: A.map((f) => (f.alive ? f.hp : 0)), B: B.map((f) => (f.alive ? f.hp : 0)) });
                break;
            }
            roundEnd();
            if (options.onRound)
                options.onRound(round, A, B, kills, "end");
            if (options.trackRounds)
                (trackedRounds ??= []).push({ A: A.map((f) => (f.alive ? f.hp : 0)), B: B.map((f) => (f.alive ? f.hp : 0)) });
            if (over())
                break;
            continue;
        }
        if (RULES.turnOrder === "steps") {
            steppedRound();
            if (over())
                break;
            roundEnd();
            if (over())
                break;
            continue;
        }
        const order = living([...A, ...B])
            .map((f) => ({ f, lead: leadOf(f), speed: staged(f.agility, f.stages.agility, "agility") * (RULES.speedJitter ? 1 - RULES.speedJitter + RULES.speedJitter * random() : 1) + (RULES.speedJitter ? 0 : -(f.side * 8 + f.index) * 1e-6) }))
            .sort((x, y) => y.lead - x.lead || y.speed - x.speed);
        for (const { f } of order) {
            if (!f.alive)
                continue;
            const count = random.int(f.t.actionsPerTurn.min, f.t.actionsPerTurn.max);
            for (let i = 0; i < count && f.alive; i += 1) {
                if (!living(enemiesOf(f)).length)
                    break;
                f.killed = false;
                act(f);
                if (f.killed && f.tr.bloodlust && f.bloodlustRound !== round && f.alive && living(enemiesOf(f)).length) {
                    f.bloodlustRound = round;
                    act(f);
                }
            }
            if (over())
                break;
        }
        if (over())
            break;
        roundEnd();
        if (over())
            break;
    }
    const share = (list) => list.reduce((s, f) => s + (f.alive ? (f.hp / f.maxHp) * f.slots : 0), 0) / list.reduce((s, f) => s + f.slots, 0);
    const hpA = share(A);
    const hpB = share(B);
    if (coop) {
        const boss = coop.boss;
        return {
            winner: boss.alive ? "B" : "A",
            rounds: round,
            hpA: share(A),
            hpB: boss.alive ? boss.hp / boss.maxHp : 0,
            timedOut: boss.alive && coop.parties[0].alive,
            wiped: !coop.parties[0].alive,
            bossMaxHp: boss.maxHp,
            total: coop.parties.reduce((s, p) => s + p.dealt, 0),
            coop: {
                bond: coop.bond,
                mult: coop.mult(),
                multByRound: coop.multByRound,
                rageLevel: coop.peakLevel,
                killRound: coop.killRound ?? null,
                casts: coop.casts,
                parties: coop.parties.map((p) => ({ id: p.id, dealt: p.dealt, bond: p.bond, wipes: p.wipes, hpLost: p.hpLost, maxHp: p.maxHp, maxMp: p.maxMp })),
            },
            dealt: { A: A.map((f) => f.dealt), B: B.map((f) => f.dealt) },
            log,
        };
    }
    if (!living(B).length && living(A).length)
        winner = "A";
    else if (!living(A).length && living(B).length)
        winner = "B";
    else if (RULES.timeoutKills && living(A).length && living(B).length) {
        winner = kills[0] !== kills[1] ? (kills[0] > kills[1] ? "A" : "B") : Math.abs(hpA - hpB) < 1e-9 ? "draw" : hpA > hpB ? "A" : "B";
    }
    else if (RULES.timeoutDraw && living(A).length && living(B).length)
        winner = "draw";
    else if (Math.abs(hpA - hpB) < 1e-9)
        winner = "draw";
    else
        winner = hpA > hpB ? "A" : "B";
    return {
        winner,
        rounds: round,
        hpA,
        hpB,
        timedOut: living(A).length > 0 && living(B).length > 0,
        kills: [...kills],
        end: { A: A.map((f) => ({ hp: f.alive ? f.hp : 0, mp: f.mp })), B: B.map((f) => ({ hp: f.alive ? f.hp : 0, mp: f.mp })) },
        ...(trackedRounds ? { byRound: trackedRounds } : {}),
        dealt: { A: A.map((f) => f.dealt), B: B.map((f) => f.dealt) },
        log,
    };
}
