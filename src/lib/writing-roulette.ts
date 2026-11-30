/**
 * "Surprise me" and the roulette for the Writing Lab: pick a format and a
 * topic at random, but favour the ones the learner has practised least, so
 * the three kinds of essay don't keep winning over emails, reports or reviews.
 */

type Rng = () => number;

/**
 * Weighted random choice: each option weighs 1 / (1 + times practised).
 * A format never written weighs 1, one written three times weighs 0.25.
 */
export function balancedPick<T extends string>(options: readonly T[], practised: Record<string, number>, rng: Rng = Math.random): T {
  if (options.length === 0) throw new Error("balancedPick needs at least one option");
  const weights = options.map((o) => 1 / (1 + Math.max(0, practised[o] ?? 0)));
  let r = rng() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < options.length; i++) {
    r -= weights[i];
    if (r < 0) return options[i];
  }
  return options[options.length - 1];
}

/** How many times each value appears (genres or topics of past practices). */
export function countBy(values: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const v of values) out[v] = (out[v] ?? 0) + 1;
  return out;
}

export interface Spin {
  /** Option index shown at each tick; the last one is the winner. */
  path: number[];
  /** Milliseconds each index stays on screen: fast at first, slowing down like a real wheel. */
  delays: number[];
}

/**
 * The ticks of one reel from `start` to `target`, going round at least
 * `minSteps` times through `length` options, with an ease-out slowdown.
 */
export function spinPath(length: number, target: number, start: number, { minSteps = 18, fast = 55, slow = 420 } = {}): Spin {
  if (length <= 0 || target < 0 || target >= length) return { path: [], delays: [] };
  const from = ((start % length) + length) % length;
  const toTarget = (target - from + length) % length;
  const steps = toTarget + length * Math.max(0, Math.ceil((minSteps - toTarget) / length));
  const path: number[] = [];
  const delays: number[] = [];
  for (let i = 1; i <= steps; i++) {
    path.push((from + i) % length);
    const t = steps === 1 ? 1 : (i - 1) / (steps - 1);
    delays.push(Math.round(fast + (slow - fast) * t ** 3));
  }
  if (path.length === 0) {
    path.push(target);
    delays.push(slow);
  }
  return { path, delays };
}
