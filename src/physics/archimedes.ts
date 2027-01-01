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
export const LIQUID_SURFACE_Y_NORM_BASE = 0.65;
export const VOLUME_TO_NORM = (1 - LIQUID_SURFACE_Y_NORM_BASE) / VESSEL_BASE_ML;
export const BODY_HEIGHT_NORM = 0.34;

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
  return LIQUID_SURFACE_Y_NORM_BASE - submergedVolumeCm3 * VOLUME_TO_NORM;
}

/** Self-consistent liquid surface and submerged fraction for a prismatic body.
 * f*h = y+h/2 - (surface_base - f*V*s), solved algebraically.
 * The permitted volume (<=350 cm³) leaves the body's section smaller than the vessel.
 */
export function computeImmersion(yNorm: number, bodyVolumeCm3: number) {
  const wetHeight = yNorm + BODY_HEIGHT_NORM / 2 - LIQUID_SURFACE_Y_NORM_BASE;
  const fraction = Math.min(1, Math.max(0, wetHeight / (BODY_HEIGHT_NORM - bodyVolumeCm3 * VOLUME_TO_NORM)));
  return { fraction, surfaceYNorm: computeLiquidSurfaceYNorm(bodyVolumeCm3 * fraction) };
}

/** A hanging thread cannot push a buoyant body deeper than its floating equilibrium. */
export function achievableSuspendedFraction(params: ArchimedesParams): number {
  return Math.min(1, Math.max(0, params.targetSubmergedFraction), params.bodyDensityKgM3 / params.liquidDensityKgM3);
}

export function stepArchimedes(
  state: ArchimedesState,
  params: ArchimedesParams,
  dt: number
): { nextState: ArchimedesState; surfaceYNorm: number; forces: ArchimedesForces } {
  const frameDt = Math.min(Math.max(dt, 0), 0.033);
  let nextState = state;
  if (params.isSuspended) {
    const targetFraction = achievableSuspendedFraction(params);
    const targetY = computeLiquidSurfaceYNorm(params.bodyVolumeCm3 * targetFraction)
      + (targetFraction - 0.5) * BODY_HEIGHT_NORM;
    nextState = { yNorm: state.yNorm + (targetY - state.yNorm) * (1 - Math.exp(-frameDt * 12)), velocityNorm: 0 };
  } else if (frameDt > 0) {
    // Small substeps keep light cork in dense liquids stable, too.
    const count = Math.ceil(frameDt / (1 / 120));
    const h = frameDt / count;
    let { yNorm, velocityNorm } = state;
    for (let i = 0; i < count; i++) {
      const { fraction } = computeImmersion(yNorm, params.bodyVolumeCm3);
      const forces = computeArchimedesForces(fraction, params);
      const accel = (forces.gravityN - forces.buoyancyN) / forces.massKg;
      const drag = fraction > 0 ? params.liquidViscosity * (0.6 + fraction * 1.4) : 0.2;
      velocityNorm += h * (accel * 0.14 - drag * velocityNorm);
      yNorm += velocityNorm * h;
      const minCenter = BODY_HEIGHT_NORM / 2;
      const maxCenter = 1 - BODY_HEIGHT_NORM / 2;
      if (yNorm > maxCenter) {
        yNorm = maxCenter;
        if (velocityNorm > 0) velocityNorm = 0;
      } else if (yNorm < minCenter) {
        yNorm = minCenter;
        if (velocityNorm < 0) velocityNorm = 0;
      }
    }
    nextState = { yNorm, velocityNorm };
  }

  const immersion = computeImmersion(nextState.yNorm, params.bodyVolumeCm3);
  return {
    nextState,
    surfaceYNorm: immersion.surfaceYNorm,
    forces: computeArchimedesForces(immersion.fraction, params),
  };
}

/** Supporting force for the static/quasistatic display. A hanging thread
 * can pull but cannot push; a resting vessel bottom provides the remaining
 * upward normal force. Drag during free motion is intentionally not drawn. */
export function archimedesSupportForce(state:ArchimedesState, params:ArchimedesParams, forces:ArchimedesForces):{kind:'tension'|'normal';newtons:number}|null {
  const netWeight=Math.max(0,forces.gravityN-forces.buoyancyN);
  if(params.isSuspended)return netWeight>0?{kind:'tension',newtons:netWeight}:null;
  const onBottom=state.yNorm >= 1-BODY_HEIGHT_NORM/2-1e-6 && Math.abs(state.velocityNorm)<.003;
  return onBottom&&netWeight>0?{kind:'normal',newtons:netWeight}:null;
}

/** Zero speed alone is not equilibrium: it is also attained at release and
 * at every turning point. For a free sample require support or force balance. */
export function archimedesReadingSettled(
  state: ArchimedesState, params: ArchimedesParams, forces: ArchimedesForces,
): boolean {
  if (params.isSuspended) {
    return Math.abs(forces.submergedFraction - achievableSuspendedFraction(params)) < 0.005;
  }
  if (Math.abs(state.velocityNorm) >= 0.003) return false;
  if (archimedesSupportForce(state, params, forces)?.kind === 'normal') return true;
  return Math.abs(forces.gravityN - forces.buoyancyN) <= 0.005 * forces.gravityN;
}

export function archimedesRunId(params: ArchimedesParams): string {
  return [params.liquidDensityKgM3, params.bodyDensityKgM3, params.bodyVolumeCm3, params.isSuspended, params.targetSubmergedFraction].join('|');
}

/** Both arrows share one scale even for a very light floating body.
 * Zero means no arrow; the largest force fits in the available scene space. */
export function archimedesVectorLengths(gravityN: number, buoyancyN: number, availablePx: number) {
  const scale = Math.max(0, availablePx) / Math.max(gravityN, buoyancyN, Number.EPSILON);
  return { gravityPx: gravityN * scale, buoyancyPx: buoyancyN * scale };
}
