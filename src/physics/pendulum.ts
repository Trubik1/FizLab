export const EARTH_G = 9.81;

export interface PendulumParams {
  /** String length in meters (m) */
  lengthM: number;
  /** Bob mass in kg (does not affect period T = 2π√(l/g)!) */
  massKg: number;
  /** Damping coefficient (0 = ideal mathematical pendulum) */
  damping: number;
}

export interface PendulumState {
  /** Angle from vertical in radians */
  angleRad: number;
  /** Angular velocity in rad/s */
  angularVelRadS: number;
  /** Elapsed simulation time in seconds */
  timeS: number;
}

export interface PendulumMetrics {
  angleDeg: number;
  periodTheoreticalS: number;
  frequencyHz: number;
  potentialEnergyJ: number;
  kineticEnergyJ: number;
  totalEnergyJ: number;
  maxSpeedMs: number;
  tensionN?: number;
}

export function computePendulumMetrics(
  state: PendulumState,
  params: PendulumParams
): PendulumMetrics {
  const l = Math.max(params.lengthM, 0.05);
  const m = Math.max(params.massKg, 0.01);
  const periodTheoreticalS = 2 * Math.PI * Math.sqrt(l / EARTH_G);
  const frequencyHz = periodTheoreticalS > 0 ? 1 / periodTheoreticalS : 0;

  const h = l * (1 - Math.cos(state.angleRad));
  const v = state.angularVelRadS * l;
  const potentialEnergyJ = m * EARTH_G * h;
  const kineticEnergyJ = 0.5 * m * v * v;

  return {
    angleDeg: (state.angleRad * 180) / Math.PI,
    periodTheoreticalS,
    frequencyHz,
    potentialEnergyJ,
    kineticEnergyJ,
    totalEnergyJ: potentialEnergyJ + kineticEnergyJ,
    maxSpeedMs: Math.abs(v),
    tensionN: m * (EARTH_G * Math.cos(state.angleRad) + v * v / l),
  };
}

/**
 * Advances nonlinear mathematical pendulum using RK4 integration
 * and detects completed full oscillation cycles (zero crossing with positive velocity).
 */
export function stepPendulum(
  state: PendulumState,
  params: PendulumParams,
  dt: number
): { nextState: PendulumState; completedFullCycle: boolean } {
  const clampedDt = Math.min(Math.max(dt, 0.0005), 0.033);
  const l = Math.max(params.lengthM, 0.05);
  const c = Math.max(params.damping, 0);

  const accel = (theta: number, omega: number): number =>
    -(EARTH_G / l) * Math.sin(theta) - c * omega;

  const th1 = state.angleRad;
  const om1 = state.angularVelRadS;
  const a1 = accel(th1, om1);

  const th2 = th1 + 0.5 * clampedDt * om1;
  const om2 = om1 + 0.5 * clampedDt * a1;
  const a2 = accel(th2, om2);

  const th3 = th1 + 0.5 * clampedDt * om2;
  const om3 = om1 + 0.5 * clampedDt * a2;
  const a3 = accel(th3, om3);

  const th4 = th1 + clampedDt * om3;
  const om4 = om1 + clampedDt * a3;
  const a4 = accel(th4, om4);

  const nextAngle = th1 + (clampedDt / 6) * (om1 + 2 * om2 + 2 * om3 + om4);
  const nextOmega = om1 + (clampedDt / 6) * (a1 + 2 * a2 + 2 * a3 + a4);

  const completedFullCycle = th1 < 0 && nextAngle >= 0 && nextOmega > 0.02;

  return {
    nextState: {
      angleRad: nextAngle,
      angularVelRadS: nextOmega,
      timeS: state.timeS + clampedDt,
    },
    completedFullCycle,
  };
}
