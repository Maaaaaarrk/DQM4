// @ts-nocheck
import { readFileSync } from "./files.js";
import { dirname, join } from "./files.js";
import { fileURLToPath } from "./files.js";
const root = join(dirname("./engine.js"), "..", "..", "src", "data", "dqm4", "GrowthCurve.json");
export const growthCurves = JSON.parse(readFileSync(root, "utf8"));
export function growthFraction(curveId, level) {
    const curve = growthCurves[String(curveId)];
    if (!curve?.length || level == null)
        return 1;
    const last = curve[curve.length - 1];
    if (!last)
        return 1;
    const step = curve[Math.max(0, Math.min(curve.length - 1, level - 1))] ?? 0;
    return step / last;
}
