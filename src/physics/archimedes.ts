export const EARTH_G = 9.81;

export interface LiquidSpec {
  id: 'water' | 'oil' | 'alcohol' | 'mercury';
  name: string;
  densityKgM3: number;
  color: string;
  surfaceColor: string;
  viscosity: number;
}

export const LIQUIDS: LiquidSpec[] = [
  {
    id: 'water',
    name: 'Вода',
    densityKgM3: 1000,
    color: 'rgba(14, 165, 233, 0.34)',
    surfaceColor: 'rgba(2, 132, 199, 0.72)',
    viscosity: 3.2,
  },
  {
    id: 'oil',
    name: 'Масло',
    densityKgM3: 800,
    color: 'rgba(234, 179, 8, 0.34)',
    surfaceColor: 'rgba(202, 138, 4, 0.75)',
    viscosity: 5.5,
  },
  {
    id: 'alcohol',
    name: 'Спирт',
    densityKgM3: 790,
    color: 'rgba(56, 189, 248, 0.22)',
    surfaceColor: 'rgba(56, 189, 248, 0.55)',
    viscosity: 2.6,
  },
  {
    id: 'mercury',
    name: 'Ртуть',
    densityKgM3: 13600,
    color: 'rgba(100, 116, 139, 0.58)',
    surfaceColor: 'rgba(71, 85, 105, 0.88)',
    viscosity: 4.5,
  },
];

export interface MaterialSpec {
  id: 'cork' | 'wood' | 'aluminum' | 'iron' | 'custom';
  name: string;
  densityKgM3: number;
  fillColor: string;
  strokeColor: string;
}

export const MATERIALS: MaterialSpec[] = [
  {
    id: 'cork',
    name: 'Пробка',
    densityKgM3: 240,
    fillColor: '#D6B98C',
    strokeColor: '#9A7B4F',
  },
  {
    id: 'wood',
    name: 'Дерево',
    densityKgM3: 650,
    fillColor: '#C68B59',
    strokeColor: '#865439',
  },
  {
    id: 'aluminum',
    name: 'Алюминий',
    densityKgM3: 2700,
    fillColor: '#CBD5E1',
    strokeColor: '#64748B',
  },
  {
    id: 'iron',
    name: 'Железо',
    densityKgM3: 7800,
    fillColor: '#64748B',
    strokeColor: '#334155',
  },
  {
    id: 'custom',
    name: 'Свой материал',
    densityKgM3: 1200,
    fillColor: '#0EA5E9',
    strokeColor: '#0369A1',
  },
];

export interface ArchimedesParams {
  liquidDensityKgM3: number;
  liquidViscosity: number;
  bodyDensityKgM3: number;
  /** Body volume in cubic centimeters (cm^3 = ml) */
  bodyVolumeCm3: number;
  /** True = suspended on dynamometer hook; False = free-floating in vessel */
  isSuspended: boolean;
  /** Controlled immersion ratio (0..1) when suspended on dynamometer */
  targetSubmergedFraction: number;
}

export interface ArchimedesState {
  /** Vertical position of body center in normalized vessel coords (0 = top of air, 1 = bottom of vessel) */
  yNorm: number;
  velocityNorm: number;
}

export interface ArchimedesForces {
  massKg: number;
  gravityN: number;
  submergedFraction: number;
  submergedVolumeCm3: number;
  buoyancyN: number;
  dynamometerN: number;
  /** Liquid level rise in ml (equal to submergedVolumeCm3) */
  displacedMl: number;
  willFloat: boolean;
}

export const VESSEL_BASE_ML = 400;
export const VESSEL_MAX_ML = 800;
export const LIQUID_SURFACE_Y_NORM_BASE = 0.48;
export const BODY_HEIGHT_NORM = 0.17;

/**
 * Computes submerged fraction [0..1] given body center yNorm and liquid surface yNorm.
 */
export function computeSubmergedFraction(yNorm: number, surfaceYNorm: number): number {
  const topY = yNorm - BODY_HEIGHT_NORM / 2;
  const bottomY = yNorm + BODY_HEIGHT_NORM / 2;
  if (bottomY <= surfaceYNorm) return 0;
  if (topY >= surfaceYNorm) return 1;
  return Math.min(1, Math.max(0, (bottomY - surfaceYNorm) / BODY_HEIGHT_NORM));
}

/**
 * Computes all Archimedes forces and displaced volume.
 */
export function computeArchimedesForces(
  submergedFraction: number,
  params: ArchimedesParams
): ArchimedesForces {
  const volumeM3 = params.bodyVolumeCm3 * 1e-6;
  const massKg = params.bodyDensityKgM3 * volumeM3;
  const gravityN = massKg * EARTH_G;
  const clampedFrac = Math.min(1, Math.max(0, submergedFraction));
  const submergedVolumeCm3 = params.bodyVolumeCm3 * clampedFrac;
  const submergedVolumeM3 = volumeM3 * clampedFrac;
  const buoyancyN = params.liquidDensityKgM3 * EARTH_G * submergedVolumeM3;
  const dynamometerN = params.isSuspended ? Math.max(0, gravityN - buoyancyN) : 0;

  return {
    massKg,
    gravityN,
    submergedFraction: clampedFrac,
    submergedVolumeCm3,
    buoyancyN,
    dynamometerN,
    displacedMl: submergedVolumeCm3,
    willFloat: params.bodyDensityKgM3 < params.liquidDensityKgM3,
  };
}

/**
 * Computes current liquid surface yNorm accounting for displaced volume rise.
 */
export function computeLiquidSurfaceYNorm(submergedVolumeCm3: number): number {
  // 400 ml -> 0.48, 800 ml -> 0.22
  const rise = (submergedVolumeCm3 / 400) * 0.26;
  return Math.max(0.2, LIQUID_SURFACE_Y_NORM_BASE - rise);
}

export function suspendedBodyY(params: ArchimedesParams): number {
  const fraction = Math.min(1, Math.max(0, params.targetSubmergedFraction));
  const surface = computeLiquidSurfaceYNorm(params.bodyVolumeCm3 * fraction);
  return Math.min(0.92 - BODY_HEIGHT_NORM / 2, Math.max(0.14, surface + (fraction - 0.5) * BODY_HEIGHT_NORM));
}

/**
 * Advances free-floating or suspended body in the vessel.
 */
export function stepArchimedes(
  state: ArchimedesState,
  params: ArchimedesParams,
  dt: number
): { nextState: ArchimedesState; surfaceYNorm: number; forces: ArchimedesForces } {
  const clampedDt = Math.min(Math.max(dt, 0.001), 0.033);

  // Estimate surface level iteratively (2 passes)
  let surfaceY = LIQUID_SURFACE_Y_NORM_BASE;
  let frac = computeSubmergedFraction(state.yNorm, surfaceY);
  surfaceY = computeLiquidSurfaceYNorm(params.bodyVolumeCm3 * frac);
  frac = computeSubmergedFraction(state.yNorm, surfaceY);

  if (params.isSuspended) {
    // Smoothly approach target immersion position
    const targetY = suspendedBodyY(params);
    const nextY = state.yNorm + (targetY - state.yNorm) * Math.min(1, clampedDt * 10);
    const nextSurface = computeLiquidSurfaceYNorm(
      params.bodyVolumeCm3 * computeSubmergedFraction(nextY, surfaceY)
    );
    const nextFrac = computeSubmergedFraction(nextY, nextSurface);
    return {
      nextState: { yNorm: nextY, velocityNorm: 0 },
      surfaceYNorm: nextSurface,
      forces: computeArchimedesForces(nextFrac, params),
    };
  }

  // Free floating physics: F_net = F_g - F_A - F_drag
  const forces = computeArchimedesForces(frac, params);
  const netForceN = forces.gravityN - forces.buoyancyN;
  const accelMs2 = netForceN / Math.max(forces.massKg, 0.005);

  // Scale m/s^2 into normalized vessel coordinates/s^2
  const dragCoeff = frac > 0 ? params.liquidViscosity * (0.6 + frac * 1.4) : 0.2;
  const accelNorm = accelMs2 * 0.14 - dragCoeff * state.velocityNorm;

  let nextV = state.velocityNorm + accelNorm * clampedDt;
  let nextY = state.yNorm + nextV * clampedDt;

  const minCenterY = 0.12;
  const maxCenterY = 0.94 - BODY_HEIGHT_NORM / 2;

  if (nextY > maxCenterY) {
    nextY = maxCenterY;
    if (nextV > 0) nextV = -nextV * 0.2;
  } else if (nextY < minCenterY) {
    nextY = minCenterY;
    if (nextV < 0) nextV = 0;
  }

  const nextSurface = computeLiquidSurfaceYNorm(
    params.bodyVolumeCm3 * computeSubmergedFraction(nextY, surfaceY)
  );
  const nextFrac = computeSubmergedFraction(nextY, nextSurface);

  return {
    nextState: { yNorm: nextY, velocityNorm: nextV },
    surfaceYNorm: nextSurface,
    forces: computeArchimedesForces(nextFrac, params),
  };
}
