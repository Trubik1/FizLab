export const C_LIGHT_KMS = 299792.458;

export interface RefractionParams {
  n1: number;
  n2: number;
  /** Incident angle in degrees (0..89.9) */
  incidentDeg: number;
}

export interface RefractionResult {
  incidentDeg: number;
  reflectionDeg: number;
  refractedDeg: number | null;
  isTotalInternalReflection: boolean;
  criticalAngleDeg: number | null;
  speed1Kms: number;
  speed2Kms: number;
}

/**
 * Computes Snell's law: n1 * sin(alpha) = n2 * sin(beta).
 * Handles total internal reflection (TIR) cleanly when n1 > n2 and alpha > alpha_crit.
 */
export function computeRefraction(params: RefractionParams): RefractionResult {
  const n1 = Math.max(1, params.n1);
  const n2 = Math.max(1, params.n2);
  const alphaDeg = Math.min(89.9, Math.max(0, params.incidentDeg));
  const alphaRad = (alphaDeg * Math.PI) / 180;

  const criticalAngleDeg = n1 > n2 ? (Math.asin(n2 / n1) * 180) / Math.PI : null;
  const sinBeta = (n1 / n2) * Math.sin(alphaRad);

  if (sinBeta > 1 + Number.EPSILON * 8) {
    return {
      incidentDeg: alphaDeg,
      reflectionDeg: alphaDeg,
      refractedDeg: null,
      isTotalInternalReflection: true,
      criticalAngleDeg,
      speed1Kms: C_LIGHT_KMS / n1,
      speed2Kms: C_LIGHT_KMS / n2,
    };
  }

  const refractedDeg = (Math.asin(Math.min(1, sinBeta)) * 180) / Math.PI;
  return {
    incidentDeg: alphaDeg,
    reflectionDeg: alphaDeg,
    refractedDeg,
    isTotalInternalReflection: false,
    criticalAngleDeg,
    speed1Kms: C_LIGHT_KMS / n1,
    speed2Kms: C_LIGHT_KMS / n2,
  };
}

/** Estimate n2/n1 from displayed angle measurements. A normal-incidence
 * measurement is indeterminate, and tiny angles are poorly resolved. */
export function measuredIndexRatio(alphaDeg: number, betaDeg: number): number | null {
  if (alphaDeg < 1 || betaDeg < 1) return null;
  return Math.sin(alphaDeg * Math.PI / 180) / Math.sin(betaDeg * Math.PI / 180);
}
