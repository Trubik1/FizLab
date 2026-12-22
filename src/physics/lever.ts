export const EARTH_G = 9.81;

export interface LeverParams {
  m1Kg: number;
  /** Left arm distance l1 in m (0.1..1.0) */
  l1M: number;
  m2Kg: number;
  /** Right arm distance l2 in m (0.1..1.0) */
  l2M: number;
}

export interface LeverMetrics {
  f1N: number;
  f2N: number;
  moment1Nm: number;
  moment2Nm: number;
  netMomentNm: number;
  supportReactionN: number;
  isBalanced: boolean;
  /** Target tilt angle in degrees (-18..+18) */
  targetTiltDeg: number;
}

export function computeLever(params: LeverParams): LeverMetrics {
  const f1N = params.m1Kg * EARTH_G;
  const f2N = params.m2Kg * EARTH_G;
  const moment1Nm = f1N * params.l1M;
  const moment2Nm = f2N * params.l2M;
  const netMomentNm = moment2Nm - moment1Nm; // positive = clockwise (right side down)
  const supportReactionN = f1N + f2N;
  const isBalanced = Math.abs(netMomentNm) < 0.08;
  const targetTiltDeg = isBalanced ? 0 : Math.sign(netMomentNm) * Math.min(18, 5 + Math.abs(netMomentNm) * 1.4);

  return {
    f1N,
    f2N,
    moment1Nm,
    moment2Nm,
    netMomentNm,
    supportReactionN,
    isBalanced,
    targetTiltDeg,
  };
}
