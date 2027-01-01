/** Standard gravitational parameter for 1 Solar Mass in AU^3 / year^2 */
export const MU_SOLAR = 4 * Math.PI * Math.PI;
/** Solar radius in AU */
export const SOLAR_RADIUS_AU = 0.00465;

export interface OrbitParams {
  /** Star mass in Solar masses (0.5..3) */
  starMassSolar: number;
  /** Semi-major axis a in AU (0.2..3) */
  semiMajorAu: number;
  /** Eccentricity e (0..0.9) */
  eccentricity: number;
}

export interface OrbitPoint {
  xAu: number;
  yAu: number;
  rAu: number;
  vxAuYr: number;
  vyAuYr: number;
  speedAuYr: number;
  accelAuYr2: number;
  trueAnomalyRad: number;
}

export interface OrbitSummary {
  mu: number;
  semiMinorAu: number;
  periapsisAu: number;
  apoapsisAu: number;
  periodYears: number;
  speedPeriapsisAuYr: number;
  speedApoapsisAuYr: number;
  arealVelocityAu2Yr: number;
}

export function computeOrbitSummary(params: OrbitParams): OrbitSummary {
  const mu = MU_SOLAR * Math.max(0.1, params.starMassSolar);
  const a = Math.max(0.1, params.semiMajorAu);
  const e = Math.min(0.95, Math.max(0, params.eccentricity));
  const semiMinorAu = a * Math.sqrt(1 - e * e);
  const periapsisAu = a * (1 - e);
  const apoapsisAu = a * (1 + e);
  const periodYears = Math.sqrt((4 * Math.PI * Math.PI * a * a * a) / mu);
  const speedPeriapsisAuYr = Math.sqrt(mu * (2 / periapsisAu - 1 / a));
  const speedApoapsisAuYr = Math.sqrt(mu * (2 / apoapsisAu - 1 / a));
  const arealVelocityAu2Yr = 0.5 * periapsisAu * speedPeriapsisAuYr;

  return {
    mu,
    semiMinorAu,
    periapsisAu,
    apoapsisAu,
    periodYears,
    speedPeriapsisAuYr,
    speedApoapsisAuYr,
    arealVelocityAu2Yr,
  };
}

/**
 * Solves Kepler's Equation M = E - e * sin(E) via Newton-Raphson
 * and returns exact orbital position and velocity at time tYears.
 */
export function evaluateKeplerOrbit(params: OrbitParams, tYears: number): OrbitPoint {
  const summary = computeOrbitSummary(params);
  const a = Math.max(0.1, params.semiMajorAu);
  const e = Math.min(0.95, Math.max(0, params.eccentricity));
  const T = summary.periodYears;

  const meanAnomaly = (((2 * Math.PI * tYears) / T) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);

  // Newton-Raphson for eccentric anomaly E
  let E = e > 0.8 ? Math.PI : meanAnomaly;
  for (let i = 0; i < 8; i++) {
    const f = E - e * Math.sin(E) - meanAnomaly;
    const fp = 1 - e * Math.cos(E);
    E -= f / fp;
  }

  const cosE = Math.cos(E);
  const sinE = Math.sin(E);
  const sqrtOneMinusE2 = Math.sqrt(1 - e * e);

  // Star at origin (0, 0), periapsis on +x axis
  const xAu = a * (cosE - e);
  const yAu = a * sqrtOneMinusE2 * sinE;
  const rAu = Math.hypot(xAu, yAu);

  const n = (2 * Math.PI) / T;
  const factor = (n * a) / (1 - e * cosE);
  const vxAuYr = -factor * sinE;
  const vyAuYr = factor * sqrtOneMinusE2 * cosE;
  const speedAuYr = Math.hypot(vxAuYr, vyAuYr);
  const accelAuYr2 = summary.mu / (rAu * rAu);
  const trueAnomalyRad = Math.atan2(yAu, xAu);

  return {
    xAu,
    yAu,
    rAu,
    vxAuYr,
    vyAuYr,
    speedAuYr,
    accelAuYr2,
    trueAnomalyRad,
  };
}

export interface RadialFallState {
  rAu: number;
  vAuYr: number;
  timeYears: number;
  impacted: boolean;
}

/**
 * Advances radial infall toward the star using Velocity Verlet substeps,
 * stopping cleanly at SOLAR_RADIUS_AU.
 */
export function stepRadialFall(
  state: RadialFallState,
  starMassSolar: number,
  dtYears: number
): RadialFallState {
  if (state.impacted) return state;
  const mu = MU_SOLAR * Math.max(0.1, starMassSolar);
  const substeps = 12;
  const h = Math.min(dtYears, 0.01) / substeps;

  let r = state.rAu;
  let v = state.vAuYr;
  let t = state.timeYears;

  for (let i = 0; i < substeps; i++) {
    if (r <= SOLAR_RADIUS_AU) {
      return { rAu: SOLAR_RADIUS_AU, vAuYr: 0, timeYears: t, impacted: true };
    }
    const a1 = -mu / (r * r);
    const rNext = r + v * h + 0.5 * a1 * h * h;
    if (rNext <= SOLAR_RADIUS_AU) {
      return { rAu: SOLAR_RADIUS_AU, vAuYr: 0, timeYears: t + h, impacted: true };
    }
    const a2 = -mu / (rNext * rNext);
    v = v + 0.5 * (a1 + a2) * h;
    r = rNext;
    t += h;
  }

  return { rAu: r, vAuYr: v, timeYears: t, impacted: false };
}


/** Clock reading at the observed positive-x orbital marker on the upward
 * crossing. Uses sampled positions, never the analytically calculated period. */
export function observedMarkerCrossing(
  before: {xAu:number;yAu:number;timeYears:number},
  after: {xAu:number;yAu:number;timeYears:number}
): number|null {
  if(!(before.yAu<0&&after.yAu>=0&&before.xAu>0&&after.xAu>0&&after.timeYears>before.timeYears)) return null;
  const fraction=-before.yAu/(after.yAu-before.yAu);
  return before.timeYears+fraction*(after.timeYears-before.timeYears);
}

export const KEPLER_TARGET_AXES = [1,1.6,2] as const;

/** Grade the three assigned orbits, not arbitrary supplemental observations.
 * Use the same displayed numerical resolution as the exported journal. */
export function recordedKeplerRatios(rows:readonly {massSolar:number;aAu:number;periodYr:number}[]):number[] {
  return KEPLER_TARGET_AXES.flatMap(axis=>{
    const row=rows.find(r=>Math.abs(r.aAu-axis)<.001&&Math.abs(r.massSolar-1)<.001&&r.periodYr>0);
    if(!row)return [];
    const a=Number(row.aAu.toFixed(2)),T=Number(row.periodYr.toFixed(3));
    return [T*T/(a*a*a)];
  });
}
