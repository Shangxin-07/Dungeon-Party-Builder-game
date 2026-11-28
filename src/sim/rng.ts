/**
 * Seeded random number generator (mulberry32).
 *
 * Every random choice in the simulation goes through an Rng, so the same seed
 * always produces the same expedition. Never use Math.random() in src/sim.
 */
export interface Rng {
  /** Float in [0, 1). */
  next(): number;
  /** Integer in [min, max], inclusive. */
  int(min: number, max: number): number;
  /** True with the given probability (0..1). */
  chance(probability: number): boolean;
  /** A random element of a non-empty array. */
  pick<T>(items: readonly T[]): T;
  /** Current internal state, for saving and resuming. */
  state(): number;
}

export function createRng(seed: number): Rng {
  let s = seed >>> 0;

  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    int(min, max) {
      if (max < min) throw new RangeError(`int(${min}, ${max}): max < min`);
      return min + Math.floor(next() * (max - min + 1));
    },
    chance(probability) {
      return next() < probability;
    },
    pick(items) {
      if (items.length === 0) throw new RangeError("pick() on an empty array");
      return items[Math.floor(next() * items.length)] as (typeof items)[number];
    },
    state: () => s,
  };
}

/**
 * A 32-bit hash of some text (FNV-1a), for seeds worked out from ids and
 * names rather than the shared dice (personalities, alignments, faces...).
 */
export function hashText(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * One of `list`, picked by weight with a single roll (the last one if rounding
 * runs past the end). `list` must not be empty.
 */
export function pickWeighted<T>(
  rng: Rng,
  list: readonly T[],
  weight: (t: T) => number = (t) => (t as { weight: number }).weight,
): T {
  let roll = rng.next() * list.reduce((s, t) => s + weight(t), 0);
  return list.find((t) => (roll -= weight(t)) < 0) ?? list.at(-1)!;
}
