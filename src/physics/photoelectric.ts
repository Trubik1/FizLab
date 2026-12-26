/** Planck's constant * c in eV * nm */
export const HC_EV_NM = 1239.842;

export interface PhotoelectricParams {
  /** Wavelength in nm (200..750) */
  wavelengthNm: number;
  /** Work function A in eV (1.5..5.0) */
  workFunctionEv: number;
  /** Relative light intensity (0..100%) */
  intensityPct: number;
  /** Anode-Cathode voltage U in V (-6..+6) */
  voltageV: number;
}

export interface PhotoelectricResult {
  photonEnergyEv: number;
  frequencyThz: number;
  thresholdWavelengthNm: number;
  hasEmission: boolean;
  maxKineticEv: number;
  stoppingVoltageV: number;
  currentMa: number;
  /** Fraction of the model saturation current collected by the anode. */
  collectionFraction: number;
}

/**
 * Computes Einstein's photoelectric equation: E_gamma = hc / lambda, K_max = E_gamma - A.
 */
export function computePhotoelectric(params: PhotoelectricParams): PhotoelectricResult {
  const lambda = Math.max(150, params.wavelengthNm);
  const A = Math.max(0.5, params.workFunctionEv);
  const intensity = Math.min(100, Math.max(0, params.intensityPct));

  const photonEnergyEv = HC_EV_NM / lambda;
  const frequencyThz = 299792.458 / lambda;
  const thresholdWavelengthNm = HC_EV_NM / A;
  const hasEmission = photonEnergyEv >= A && intensity > 0;
  const maxKineticEv = hasEmission ? photonEnergyEv - A : 0;
  const stoppingVoltageV = hasEmission ? maxKineticEv : 0;

  let currentMa = 0;
  if (hasEmission) {
    const saturationMa = (intensity / 100) * 12;
    if (params.voltageV <= -stoppingVoltageV) {
      currentMa = 0;
    } else if (params.voltageV >= 2.0) {
      currentMa = saturationMa;
    } else {
      // Smooth simplified I-V curve between -U_stop and saturation
      const span = 2.0 + stoppingVoltageV;
      const frac = Math.min(1, Math.max(0, (params.voltageV + stoppingVoltageV) / span));
      currentMa = saturationMa * Math.pow(frac, 0.65);
    }
  }

  return {
    collectionFraction: hasEmission ? currentMa / (intensity / 100 * 12) : 0,
    photonEnergyEv,
    frequencyThz,
    thresholdWavelengthNm,
    hasEmission,
    maxKineticEv,
    stoppingVoltageV,
    currentMa,
  };
}


/** Midpoint of an observed retarding-voltage bracket at the instrument resolution. */
export function observedStoppingVoltage(rows:readonly {voltageV:number;currentMa:number}[]):number|null {
  for(const a of rows)for(const b of rows){
    if(a.voltageV<0&&a.currentMa<.005&&b.currentMa>=.005&&b.voltageV>a.voltageV&&b.voltageV-a.voltageV<=.101)
      return Math.abs((a.voltageV+b.voltageV)/2);
  }
  return null;
}
