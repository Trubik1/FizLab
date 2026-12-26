export const RV_WATER_VAPOR = 461.5;

/** Saturation vapor pressure in kPa using Magnus-Tetens approximation (0..50 °C) */
export function saturationPressureKpa(tempC: number): number {
  return 0.61078 * Math.exp((17.27 * tempC) / (tempC + 237.3));
}

export interface HumidityParams {
  initialTempC: number;
  initialRhPct: number;
  plateTempC: number;
}

export interface HumidityResult {
  /** Partial vapor pressure of the original room air. */
  airVaporPressureKpa: number;
  /** Partial pressure at the cooled plate after local saturation. */
  vaporPressureKpa: number;
  satPressureAtPlateKpa: number;
  effectiveRhAtPlatePct: number;
  absoluteHumidityGm3: number;
  dewPointC: number;
  hasCondensation: boolean;
}

export function computeHumidity(params: HumidityParams): HumidityResult {
  const pSatInit = saturationPressureKpa(params.initialTempC);
  const pVaporInit = (Math.min(100, Math.max(1, params.initialRhPct)) / 100) * pSatInit;

  // Dew point inversion of Magnus formula
  const lnRatio = Math.log(pVaporInit / 0.61078);
  const dewPointC = (237.3 * lnRatio) / (17.27 - lnRatio);

  const satPressureAtPlateKpa = saturationPressureKpa(params.plateTempC);
  // At equality the mirror reaches saturation (onset of condensation).
  // Compare pressures with a relative tolerance to suppress round-off at 100% RH.
  const hasCondensation = pVaporInit >= satPressureAtPlateKpa * (1 - 1e-12);
  const effectiveVaporKpa = Math.min(pVaporInit, satPressureAtPlateKpa);
  const effectiveRhAtPlatePct = Math.min(100, (effectiveVaporKpa / satPressureAtPlateKpa) * 100);

  const tempK = params.initialTempC + 273.15;
  const absoluteHumidityGm3 = ((pVaporInit * 1000) / (RV_WATER_VAPOR * tempK)) * 1000;

  return {
    airVaporPressureKpa: pVaporInit,
    vaporPressureKpa: effectiveVaporKpa,
    satPressureAtPlateKpa,
    effectiveRhAtPlatePct,
    absoluteHumidityGm3,
    dewPointC,
    hasCondensation,
  };
}
