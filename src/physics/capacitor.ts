export const EPSILON_0 = 8.8541878e-12;

export interface CapacitorParams {
  /** Plate area in cm^2 (100..400) */
  areaCm2: number;
  /** Plate gap d in mm (0.3..3.0) */
  gapMm: number;
  /** Relative permittivity epsilon_r (1..8) */
  epsilonR: number;
  /** Connected to voltage source (U=const) vs Isolated (q=const) */
  isConnected: boolean;
  /** Source voltage U in V (when connected) */
  sourceVoltageV: number;
  /** Stored charge in nC (when isolated) */
  isolatedChargeNc: number;
}

export interface CapacitorMetrics {
  capacitancePf: number;
  voltageV: number;
  chargeNc: number;
  fieldStrengthVm: number;
  energyNj: number;
}

export function computeCapacitor(params: CapacitorParams): CapacitorMetrics {
  const sM2 = params.areaCm2 * 1e-4;
  const dM = Math.max(0.1e-3, params.gapMm * 1e-3);
  const cFarad = (EPSILON_0 * params.epsilonR * sM2) / dM;
  const capacitancePf = cFarad * 1e12;

  let voltageV: number;
  let chargeNc: number;

  if (params.isConnected) {
    voltageV = params.sourceVoltageV;
    chargeNc = cFarad * voltageV * 1e9;
  } else {
    chargeNc = params.isolatedChargeNc;
    voltageV = cFarad > 0 ? (chargeNc * 1e-9) / cFarad : 0;
  }

  const fieldStrengthVm = voltageV / dM;
  const energyNj = 0.5 * cFarad * voltageV * voltageV * 1e9;

  return {
    capacitancePf,
    voltageV,
    chargeNc,
    fieldStrengthVm,
    energyNj,
  };
}
