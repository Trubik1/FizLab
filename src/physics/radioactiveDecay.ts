export interface DecayParams {
  initialCount: number;
  halfLifeS: number;
}

export function decayConstant(halfLifeS: number): number {
  return Math.LN2 / Math.max(0.2, halfLifeS);
}

export function expectedRemaining(initialCount: number, halfLifeS: number, tS: number): number {
  const lambda = decayConstant(halfLifeS);
  return initialCount * Math.exp(-lambda * Math.max(0, tS));
}

export function expectedActivity(initialCount: number, halfLifeS: number, tS: number): number {
  const lambda = decayConstant(halfLifeS);
  return lambda * expectedRemaining(initialCount, halfLifeS, tS);
}

/** Deterministic PRNG (Mulberry32) so seed reproduces the exact decay sequence */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Precomputes exact decay timestamp for each nucleus using exponential distribution */
export function generateDecayTimes(
  count: number,
  halfLifeS: number,
  seed: number
): Float32Array {
  const rng = createSeededRng(seed);
  const lambda = decayConstant(halfLifeS);
  const times = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const u = Math.max(1e-7, rng());
    times[i] = -Math.log(u) / lambda;
  }
  return times;
}
