export interface GeneratorParams {
  /** Number of turns N (1..200) */
  turns: number;
  /** Magnetic field B in Tesla (0.05..0.5) */
  magneticFieldT: number;
  /** Loop area S in cm^2 (10..200) */
  areaCm2: number;
  /** Rotation frequency f in Hz (0..5) */
  frequencyHz: number;
  /** Load resistance R in Ohm (5..100) */
  resistanceOhm: number;
  /** Rotation direction (+1 or -1) */
  direction: 1 | -1;
}

export interface GeneratorInstant {
  angleRad: number;
  fluxMwb: number;
  emfV: number;
  currentA: number;
  peakEmfV: number;
  peakCurrentA: number;
  rmsCurrentA: number;
  periodS: number;
}

export function evaluateGenerator(params: GeneratorParams, timeS: number): GeneratorInstant {
  const sM2 = params.areaCm2 * 1e-4;
  const omega = 2 * Math.PI * params.frequencyHz * params.direction;
  const angleRad = omega * timeS;

  const peakEmfV = params.turns * params.magneticFieldT * sM2 * Math.abs(omega);
  const peakCurrentA = peakEmfV / Math.max(0.5, params.resistanceOhm);
  const rmsCurrentA = peakCurrentA / Math.SQRT2;
  const periodS = params.frequencyHz > 0 ? 1 / params.frequencyHz : 0;

  const fluxMwb = params.magneticFieldT * sM2 * Math.cos(angleRad) * 1000;
  const emfV = params.turns * params.magneticFieldT * sM2 * omega * Math.sin(angleRad);
  const currentA = emfV / Math.max(0.5, params.resistanceOhm);

  return {
    angleRad,
    fluxMwb,
    emfV,
    currentA,
    peakEmfV,
    peakCurrentA,
    rmsCurrentA,
    periodS,
  };
}
