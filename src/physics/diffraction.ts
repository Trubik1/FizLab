export interface DiffractionParams {
  /** Wavelength in nm (380..780) */
  wavelengthNm: number;
  /** Lines per mm (100..1000) */
  linesPerMm: number;
  /** Distance to screen L in m (0.2..2.0) */
  screenDistanceM: number;
}

export interface DiffractionOrder {
  order: number;
  thetaDeg: number;
  positionCm: number;
}

export interface DiffractionResult {
  periodUm: number;
  maxOrder: number;
  orders: DiffractionOrder[];
}

export function computeDiffraction(params: DiffractionParams): DiffractionResult {
  const dMeters = 1e-3 / Math.max(50, params.linesPerMm);
  const lambdaM = Math.max(100, params.wavelengthNm) * 1e-9;
  // Count the limiting (grazing) order despite floating-point roundoff.
  const ratio = dMeters / lambdaM;
  const maxOrder = Math.floor(ratio + Number.EPSILON * ratio * 8);
  const orders: DiffractionOrder[] = [];

  for (let m = -maxOrder; m <= maxOrder; m++) {
    const sinTheta = (m * lambdaM) / dMeters;
    // A grazing ray at 90° never reaches a finite planar screen.
    if (Math.abs(sinTheta) >= 1 - Number.EPSILON * 8) continue;
    const thetaRad = Math.asin(sinTheta);
    const positionCm = params.screenDistanceM * Math.tan(thetaRad) * 100;
    orders.push({
      order: m,
      thetaDeg: (thetaRad * 180) / Math.PI,
      positionCm,
    });
  }

  return {
    periodUm: dMeters * 1e6,
    maxOrder,
    orders,
  };
}
