export const R_GAS = 8.314;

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
