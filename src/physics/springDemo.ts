export interface GravityPreset {
  id: 'earth' | 'moon' | 'mars' | 'jupiter';
  name: string;
  g: number;
  badge: string;
}

export const GRAVITY_PRESETS: GravityPreset[] = [
  { id: 'earth', name: 'Земля', g: 9.81, badge: '9.81' },
  { id: 'moon', name: 'Луна', g: 1.62, badge: '1.62' },
  { id: 'mars', name: 'Марс', g: 3.71, badge: '3.71' },
  { id: 'jupiter', name: 'Юпитер', g: 24.79, badge: '24.79' },
];

export interface SpringDemoParams {
  /** Mass in kilograms (kg) */
  massKg: number;
  /** Spring stiffness in N/m */
  stiffnessNm: number;
  /** Gravitational acceleration in m/s^2 */
  gravityMs2: number;
  /** Viscous damping coefficient in N*s/m */
  damping: number;
}

export interface SpringDemoState {
  /** Current extension from natural length in meters (m) */
  extensionM: number;
  /** Current vertical velocity in m/s (positive downward) */
  velocityMs: number;
}

export interface SpringForces {
  gravityN: number;
  elasticN: number;
  netN: number;
  equilibriumExtensionM: number;
  periodS: number;
}

export interface MeasurementRecord {
  id: number;
  massGrams: number;
  stiffnessNm: number;
  forceGravityN: number;
  extensionCm: number;
  amplitudeCm: number;
}

/**
 * Computes static equilibrium extension: Δx = (m * g) / k.
 */
export function computeEquilibriumExtension(params: SpringDemoParams): number {
  if (params.stiffnessNm <= 0) return 0;
  return (params.massKg * params.gravityMs2) / params.stiffnessNm;
}

/**
 * Computes natural oscillation period of a spring pendulum: T = 2π * sqrt(m / k).
 */
export function computeSpringPeriod(params: SpringDemoParams): number {
  if (params.stiffnessNm <= 0 || params.massKg <= 0) return 0;
  return 2 * Math.PI * Math.sqrt(params.massKg / params.stiffnessNm);
}

/**
 * Computes instantaneous forces acting on the suspended mass.
 */
export function computeSpringForces(
  state: SpringDemoState,
  params: SpringDemoParams
): SpringForces {
  const gravityN = params.massKg * params.gravityMs2;
  const elasticN = params.stiffnessNm * Math.max(0, state.extensionM);
  const netN = gravityN - elasticN;
  const equilibriumExtensionM = computeEquilibriumExtension(params);
  const periodS = computeSpringPeriod(params);

  return {
    gravityN,
    elasticN,
    netN,
    equilibriumExtensionM,
    periodS,
  };
}

/**
 * Advances the damped spring-mass system by dt seconds using RK4 integration
 * for smooth, energy-accurate 60 FPS motion.
 */
export function stepSpringDemo(
  state: SpringDemoState,
  params: SpringDemoParams,
  dt: number
): SpringDemoState {
  const clampedDt = Math.min(Math.max(dt, 0.0005), 0.033);
  const m = Math.max(params.massKg, 0.005);
  const k = Math.max(params.stiffnessNm, 0.5);
  const c = Math.max(params.damping, 0);
  const g = params.gravityMs2;

  const acceleration = (x: number, v: number): number => {
    const springForce = x >= 0 ? k * x : k * 0.25 * x;
    return g - (springForce + c * v) / m;
  };

  const x1 = state.extensionM;
  const v1 = state.velocityMs;
  const a1 = acceleration(x1, v1);

  const x2 = x1 + 0.5 * clampedDt * v1;
  const v2 = v1 + 0.5 * clampedDt * a1;
  const a2 = acceleration(x2, v2);

  const x3 = x1 + 0.5 * clampedDt * v2;
  const v3 = v1 + 0.5 * clampedDt * a2;
  const a3 = acceleration(x3, v3);

  const x4 = x1 + clampedDt * v3;
  const v4 = v1 + clampedDt * a3;
  const a4 = acceleration(x4, v4);

  let nextX = x1 + (clampedDt / 6) * (v1 + 2 * v2 + 2 * v3 + v4);
  let nextV = v1 + (clampedDt / 6) * (a1 + 2 * a2 + 2 * a3 + a4);

  if (nextX < -0.02) {
    nextX = -0.02;
    if (nextV < 0) nextV = -nextV * 0.3;
  }

  return {
    extensionM: nextX,
    velocityMs: nextV,
  };
}
