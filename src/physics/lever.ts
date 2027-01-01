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

/** Guided lever experiment: keep three independent settings fixed and find balance. */
export const LEVER_LAB_SETUP: LeverParams = { m1Kg:2, l1M:.6, m2Kg:3, l2M:.3 };
export interface LeverObservation extends LeverParams {
  state: 'left' | 'balance' | 'right';
}
const sameLabSetup = (p: LeverParams) => p.m1Kg === LEVER_LAB_SETUP.m1Kg && p.l1M === LEVER_LAB_SETUP.l1M && p.m2Kg === LEVER_LAB_SETUP.m2Kg;
const requiredArms = [.3,.4,.5] as const;
const expectedStates: LeverObservation['state'][] = ['left','balance','right'];
/** Progress is reconstructed from the actual settings and recorded observations,
 * never from manually checked or restored completion flags. */
export function leverLabProgress(records: readonly LeverObservation[], current: LeverParams): readonly [boolean, boolean, boolean] {
  const setupReady = sameLabSetup(current);
  const observationsReady = setupReady && requiredArms.every((arm,i) => records.some(r =>
    sameLabSetup(r) && Math.abs(r.l2M - arm) < 1e-8 && r.state === expectedStates[i]));
  return [setupReady, observationsReady, observationsReady && computeLever(current).isBalanced];
}
export function leverLabReference(records: readonly LeverObservation[], current: LeverParams): number | null {
  if (!leverLabProgress(records,current)[2]) return null;
  const equilibrium = records.find(r => sameLabSetup(r) && r.state === 'balance' && Math.abs(r.l2M - .4) < 1e-8)!;
  return computeLever(equilibrium).moment2Nm;
}
