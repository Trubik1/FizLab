export const EARTH_G = 9.81;

export interface HookeParams {
  massKg: number;
  stiffnessNm: number;
  damping: number;
  /** Maximum elastic force (N) before plastic deformation */
  elasticLimitN: number;
  /** Breaking force (N) where spring snaps */
  breakingLimitN: number;
  extremeEnabled: boolean;
}

export interface HookeState {
  extensionM: number;
  velocityMs: number;
  isDeformed: boolean;
  isBroken: boolean;
  plasticOffsetM: number;
}

export interface HookeForces {
  gravityN: number;
  elasticN: number;
  equilibriumExtensionM: number;
  periodS: number;
  stressRatio: number;
}

export function computeHookeForces(state: HookeState, params: HookeParams): HookeForces {
  const gravityN = params.massKg * EARTH_G;
  const effectiveExt = Math.max(0, state.extensionM - state.plasticOffsetM);
  const elasticN = state.isBroken ? 0 : params.stiffnessNm * effectiveExt;
  const equilibriumExtensionM = gravityN / Math.max(params.stiffnessNm, 0.5);
  const periodS = 2 * Math.PI * Math.sqrt(Math.max(params.massKg, 0.005) / Math.max(params.stiffnessNm, 0.5));
  const stressRatio = gravityN / Math.max(params.elasticLimitN, 0.1);

  return {
    gravityN,
    elasticN,
    equilibriumExtensionM,
    periodS,
    stressRatio,
  };
}

export function stepHooke(
  state: HookeState,
  params: HookeParams,
  dt: number
): { nextState: HookeState; justDeformed: boolean; justBroken: boolean } {
  const clampedDt = Math.min(Math.max(dt, 0.0005), 0.033);
  const m = Math.max(params.massKg, 0.005);
  const k = Math.max(params.stiffnessNm, 0.5);
  const c = Math.max(params.damping, 0);

  let isDeformed = state.isDeformed;
  let isBroken = state.isBroken;
  let plasticOffsetM = state.plasticOffsetM;
  let justDeformed = false;
  let justBroken = false;

  const gravityN = m * EARTH_G;
  if (params.extremeEnabled && !isBroken) {
    if (gravityN >= params.breakingLimitN) {
      isBroken = true;
      isDeformed = true;
      justBroken = true;
    } else if (gravityN >= params.elasticLimitN && !isDeformed) {
      isDeformed = true;
      plasticOffsetM = 0.045;
      justDeformed = true;
    }
  }

  if (isBroken) {
    const nextV = state.velocityMs + EARTH_G * clampedDt;
    const nextX = Math.min(0.45, state.extensionM + nextV * clampedDt);
    return {
      nextState: {
        extensionM: nextX,
        velocityMs: nextX >= 0.45 ? 0 : nextV,
        isDeformed,
        isBroken,
        plasticOffsetM,
      },
      justDeformed,
      justBroken,
    };
  }

  const accel = (x: number, v: number): number => {
    const dx = x - plasticOffsetM;
    const springF = dx >= 0 ? k * dx : k * 0.25 * dx;
    return EARTH_G - (springF + c * v) / m;
  };

  const x1 = state.extensionM;
  const v1 = state.velocityMs;
  const a1 = accel(x1, v1);

  const x2 = x1 + 0.5 * clampedDt * v1;
  const v2 = v1 + 0.5 * clampedDt * a1;
  const a2 = accel(x2, v2);

  const x3 = x1 + 0.5 * clampedDt * v2;
  const v3 = v1 + 0.5 * clampedDt * a2;
  const a3 = accel(x3, v3);

  const x4 = x1 + clampedDt * v3;
  const v4 = v1 + clampedDt * a3;
  const a4 = accel(x4, v4);

  let nextX = x1 + (clampedDt / 6) * (v1 + 2 * v2 + 2 * v3 + v4);
  let nextV = v1 + (clampedDt / 6) * (a1 + 2 * a2 + 2 * a3 + a4);

  if (nextX < -0.02) {
    nextX = -0.02;
    if (nextV < 0) nextV = -nextV * 0.3;
  }

  return {
    nextState: {
      extensionM: nextX,
      velocityMs: nextV,
      isDeformed,
      isBroken,
      plasticOffsetM,
    },
    justDeformed,
    justBroken,
  };
}
