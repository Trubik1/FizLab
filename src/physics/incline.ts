export const EARTH_G = 9.81;

export interface InclineParams {
  massKg: number;
  angleDeg: number;
  lengthM: number;
  muStatic: number;
  muKinetic: number;
  pullForceN: number;
}

/** The force instrument and its slider resolve hundredths of a newton.
 * A preset must use that same reading, not an inaccessible internal value.
 * Older records can retain their previously calculated exact force. */
export function inclinePullReadingN(forceN: number): number {
  return Number(forceN.toFixed(2));
}

export function sameInclineSetup(a: Omit<InclineParams,'lengthM'>, b: Omit<InclineParams,'lengthM'>): boolean {
  return a.angleDeg === b.angleDeg && a.massKg === b.massKg &&
    a.muKinetic === b.muKinetic && a.muStatic === b.muStatic &&
    inclinePullReadingN(a.pullForceN) === inclinePullReadingN(b.pullForceN);
}

export interface InclineMetrics {
  normalN: number;
  gravityParallelN: number;
  maxStaticFrictionN: number;
  kineticFrictionN: number;
  actualFrictionN: number; // signed along the positive uphill axis
  criticalAngleDeg: number;
  accelerationMs2: number;
  heightM: number;
  uniformPullN: number;
  efficiencyPct: number;
  isSliding: boolean;
}

export function computeIncline(params: InclineParams, velocityMs = 0): InclineMetrics {
  const m = Math.max(0.05, params.massKg);
  const rad = (Math.min(75, Math.max(0, params.angleDeg)) * Math.PI) / 180;
  const muS = Math.max(params.muKinetic, params.muStatic);
  const muK = Math.max(0, params.muKinetic);

  const normalN = m * EARTH_G * Math.cos(rad);
  const gravityParallelN = m * EARTH_G * Math.sin(rad);
  const maxStaticFrictionN = muS * normalN;
  const kineticFrictionN = muK * normalN;
  const criticalAngleDeg = (Math.atan(muS) * 180) / Math.PI;

  const netDrive = params.pullForceN - gravityParallelN;
  const moving = Math.abs(velocityMs) > 1e-8;
  const isSliding = moving || Math.abs(netDrive) > maxStaticFrictionN + 1e-9;
  const direction = moving ? Math.sign(velocityMs) : Math.sign(netDrive);
  const actualFrictionN = isSliding ? -direction * kineticFrictionN : -netDrive;
  const accelerationMs2 = (netDrive + actualFrictionN) / m;

  const heightM = params.lengthM * Math.sin(rad);
  const uniformPullN = gravityParallelN + kineticFrictionN;
  const efficiencyPct = uniformPullN > 0 ? ((m * EARTH_G * heightM) / (uniformPullN * params.lengthM)) * 100 : 100;

  return {
    normalN,
    gravityParallelN,
    maxStaticFrictionN,
    kineticFrictionN,
    actualFrictionN,
    criticalAngleDeg,
    accelerationMs2,
    heightM,
    uniformPullN,
    efficiencyPct,
    isSliding,
  };
}

export interface InclineState {
  distanceM: number;
  velocityMs: number;
  atEnd: boolean;
}

export function stepIncline(state: InclineState, params: InclineParams, dt: number): InclineState {
  const duration = Math.min(0.033, Math.max(0, dt));
  const metrics = computeIncline(params, state.velocityMs);
  const v = state.velocityMs;
  const a = metrics.accelerationMs2;
  let nextV = v + a * duration;
  let displacement = (v + nextV) * duration / 2;
  // Re-evaluate static/kinetic regime at the exact stopping instant.
  if (v * nextV < 0 && Math.abs(a) > 1e-8) {
    const tStop = -v / a;
    const accelerationAfter = computeIncline(params, 0).accelerationMs2;
    const remainder = duration - tStop;
    nextV = accelerationAfter * remainder;
    displacement = v * tStop / 2 + nextV * remainder / 2;
  }
  const left = params.lengthM * 0.06;
  const right = params.lengthM * 0.92;
  const nextDistance = state.distanceM + displacement;
  if (nextDistance < left || nextDistance > right) {
    return { distanceM: Math.min(right, Math.max(left, nextDistance)), velocityMs: 0, atEnd: true };
  }
  return { distanceM: nextDistance, velocityMs: nextV, atEnd: state.atEnd && Math.abs(nextV) < 1e-8 };
}
