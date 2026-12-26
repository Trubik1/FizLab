export interface CollisionParams {
  m1Kg: number;
  m2Kg: number;
  u1Ms: number;
  u2Ms: number;
  /** Coefficient of restitution e in [0..1] */
  restitution: number;
}

export interface CollisionOutcome {
  v1Ms: number;
  v2Ms: number;
  pBefore: number;
  pAfter: number;
  kBeforeJ: number;
  kAfterJ: number;
  heatLossJ: number;
  willCollide: boolean;
}

/**
 * Computes 1D collision outcome using momentum conservation and restitution e.
 */
export function computeCollisionOutcome(params: CollisionParams): CollisionOutcome {
  const m1 = Math.max(0.05, params.m1Kg);
  const m2 = Math.max(0.05, params.m2Kg);
  const u1 = params.u1Ms;
  const u2 = params.u2Ms;
  const e = Math.min(1, Math.max(0, params.restitution));

  const pBefore = m1 * u1 + m2 * u2;
  const kBeforeJ = 0.5 * m1 * u1 * u1 + 0.5 * m2 * u2 * u2;
  const willCollide = u1 > u2;

  if (!willCollide) {
    return {
      v1Ms: u1,
      v2Ms: u2,
      pBefore,
      pAfter: pBefore,
      kBeforeJ,
      kAfterJ: kBeforeJ,
      heatLossJ: 0,
      willCollide: false,
    };
  }

  const v1Ms = (m1 * u1 + m2 * u2 - e * m2 * (u1 - u2)) / (m1 + m2);
  const v2Ms = (m1 * u1 + m2 * u2 + e * m1 * (u1 - u2)) / (m1 + m2);
  const pAfter = m1 * v1Ms + m2 * v2Ms;
  const kAfterJ = 0.5 * m1 * v1Ms * v1Ms + 0.5 * m2 * v2Ms * v2Ms;
  const heatLossJ = Math.max(0, kBeforeJ - kAfterJ);

  return {
    v1Ms,
    v2Ms,
    pBefore,
    pAfter,
    kBeforeJ,
    kAfterJ,
    heatLossJ,
    willCollide: true,
  };
}

export const COLLISION_CART_WIDTH_M = 0.52;
export interface CollisionState {
  x1M: number; x2M: number; v1Ms: number; v2Ms: number; collided: boolean;
}
export function stepCollision(state: CollisionState, params: CollisionParams, dt: number): CollisionState {
  const s = { ...state };
  const relativeSpeed = s.v1Ms - s.v2Ms;
  const timeToImpact = !s.collided && relativeSpeed > 0
    ? Math.max(0, (s.x2M - s.x1M - COLLISION_CART_WIDTH_M) / relativeSpeed) : Infinity;
  if (timeToImpact <= dt) {
    s.x1M += s.v1Ms * timeToImpact;
    s.x2M += s.v2Ms * timeToImpact;
    const outcome = computeCollisionOutcome(params);
    s.v1Ms = outcome.v1Ms; s.v2Ms = outcome.v2Ms; s.collided = true;
    dt -= timeToImpact;
  }
  s.x1M += s.v1Ms * dt; s.x2M += s.v2Ms * dt;
  return s;
}
export function collisionRunId(params: CollisionParams, resetSignal: number): string {
  return [params.m1Kg, params.m2Kg, params.u1Ms, params.u2Ms, params.restitution, resetSignal].join('|');
}
