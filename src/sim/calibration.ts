/**
 * Win-chance calibration: the raw battle result is mapped through σ(A·logit(p) + B), fitted on real ranked results
 * (3,489 matches). The raw sim is too sure of itself; real battles are noisier. Tested out of sample: fitted on one
 * team's matches it predicts the other team's win rate within a point.
 */
export const CAL = { A: 0.423, B: -0.151, EPS: 1 / 64 } as const;

export function calibrate(p: number): number {
  const q = Math.min(1 - CAL.EPS, Math.max(CAL.EPS, p));
  return 1 / (1 + Math.exp(-(CAL.A * Math.log(q / (1 - q)) + CAL.B)));
}
