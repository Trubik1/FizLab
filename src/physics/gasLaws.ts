export const R_GAS = 8.314;
export const GAS_VOLUME_RANGE = { min: 0.25, max: 3, step: 0.05 } as const;
export const GAS_TEMPERATURE_RANGE = { min: 250, max: 600, step: 10 } as const;

export type GasScale = Readonly<{ min: number; max: number; step: number }>;
/** Match keyboard, touch and numeric entry to a real division of the instrument. */
export function snapGasSetting(value: number, range: GasScale): number {
  const clamped = Math.max(range.min, Math.min(range.max, value));
  const ticks = Math.round((clamped - range.min) / range.step);
  return Number((range.min + ticks * range.step).toFixed(2));
}

export type GasProcess = 'isothermal' | 'isobaric' | 'isochoric';

export interface GasParams {
  process: GasProcess;
  /** Moles (0.01..0.08 mol) */
  moles: number;
  /** Volume in liters (0.25..3.0 L) */
  volumeL: number;
  /** Temperature in Kelvin (250..600 K) */
  temperatureK: number;
  /** Fixed pressure in kPa when process === 'isobaric' */
  fixedPressureKpa: number;
}

export interface GasMetrics {
  moles: number;
  pressureKpa: number;
  volumeL: number;
  temperatureK: number;
  pvProductJ: number;
  avgKineticEnergyJ: number;
}

/**
 * Computes ideal gas state pV = νRT.
 * In isobaric mode, volume V = νRT / p is derived; otherwise p = νRT / V.
 */
export function computeGasState(params: GasParams): GasMetrics {
  const nu = Math.max(0.005, params.moles);
  const T = Math.max(100, params.temperatureK);

  let V = Math.max(0.2, params.volumeL);
  let pKpa = (nu * R_GAS * T) / V; // since 1 mol*K*J/(L) = 1 kPa

  if (params.process === 'isobaric') {
    pKpa = Math.max(20, params.fixedPressureKpa);
    V = (nu * R_GAS * T) / pKpa;
  }

  const pvProductJ = pKpa * V; // kPa * L = J
  const kBoltzmann = 1.380649e-23;
  const avgKineticEnergyJ = 1.5 * kBoltzmann * T;

  return {
    moles: nu,
    pressureKpa: pKpa,
    volumeL: V,
    temperatureK: T,
    pvProductJ,
    avgKineticEnergyJ,
  };
}

/** Model line over the controllable part of one series, not a fit to its measurements. */
export function gasProcessCurve(params: GasParams): { x: number; y: number }[] {
  const point = (p: GasParams) => {
    const { volumeL, pressureKpa } = computeGasState(p);
    return { x: volumeL, y: pressureKpa };
  };
  if (params.process === 'isothermal') {
    const { min, max, step } = GAS_VOLUME_RANGE;
    return Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) =>
      point({ ...params, volumeL: min + i * step }));
  }
  // An isobar / isochore is a straight segment. Neither reaches T = 0 in this lab.
  return [GAS_TEMPERATURE_RANGE.min, GAS_TEMPERATURE_RANGE.max].map(temperatureK =>
    point({ ...params, temperatureK }));
}

/** A series is determined by the held quantity, not the one being varied. */
export function gasSeriesKey(params: GasParams):string {
  const fixed=params.process==='isothermal'?params.temperatureK:params.process==='isobaric'?params.fixedPressureKpa:params.volumeL;
  return JSON.stringify([params.process,params.moles,fixed]);
}

/** Decode only the supported instrument settings; never re-open a corrupt draft. */
export function readGasSeriesKey(key:string):{process:GasProcess;moles:number;fixed:number}|null {
  try {
    const value:unknown=JSON.parse(key);
    if(!Array.isArray(value)||value.length!==3)return null;
    const [process,moles,fixed]=value;
    if(process!=='isothermal'&&process!=='isobaric'&&process!=='isochoric')return null;
    if(typeof moles!=='number'||!Number.isFinite(moles)||moles<.01||moles>.08||typeof fixed!=='number'||!Number.isFinite(fixed))return null;
    const [min,max]=process==='isothermal'?[250,600]:process==='isobaric'?[50,250]:[.25,3];
    return fixed>=min&&fixed<=max?{process,moles,fixed}:null;
  } catch {return null;}
}
