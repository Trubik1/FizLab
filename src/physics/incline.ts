export const EARTH_G = 9.81;

export interface InclineParams {
  massKg: number;
  angleDeg: number;
  lengthM: number;
  muStatic: number;
  muKinetic: number;
  pullForceN: number;
}

export interface InclineMetrics {
  normalN: number;
  gravityParallelN: number;
  maxStaticFrictionN: number;
  kineticFrictionN: number;
  criticalAngleDeg: number;
  accelerationMs2: number;
  heightM: number;
  uniformPullN: number;
  efficiencyPct: number;
  isSliding: boolean;
}

export function computeIncline(params: InclineParams): InclineMetrics {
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
  let accelerationMs2 = 0;
  let isSliding = false;

  if (Math.abs(netDrive) > maxStaticFrictionN) {
    isSliding = true;
    const dir = Math.sign(netDrive);
    accelerationMs2 = (netDrive - dir * kineticFrictionN) / m;
  }

  const heightM = params.lengthM * Math.sin(rad);
  const uniformPullN = gravityParallelN + kineticFrictionN;
  const efficiencyPct = uniformPullN > 0 ? ((m * EARTH_G * heightM) / (uniformPullN * params.lengthM)) * 100 : 100;

  return {
    normalN,
    gravityParallelN,
    maxStaticFrictionN,
    kineticFrictionN,
    criticalAngleDeg,
    accelerationMs2,
    heightM,
    uniformPullN,
    efficiencyPct,
    isSliding,
  };
}
