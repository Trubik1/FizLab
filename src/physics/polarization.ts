/** Ideal lossless linear polarizers illuminated by unpolarized light.
 * The source and sensor use arbitrary but consistent intensity units (u.a.).
 * One ideal polarizer transmits I0/2; Malus's law applies to the second.
 */
export interface PolarizationResult {
  incident: number;
  angleDeg: number;
  afterPolarizer: number;
  afterAnalyzer: number;
  relativeToPolarizer: number;
  relativeToSource: number;
}
export function computePolarization(incident: number, angleDeg: number): PolarizationResult {
  const i0 = Math.max(0, Number.isFinite(incident) ? incident : 0);
  const theta = Number.isFinite(angleDeg) ? angleDeg : 0;
  const cos2 = Math.cos(theta * Math.PI / 180) ** 2;
  const factor = cos2 < 1e-14 ? 0 : cos2 > 1 - 1e-14 ? 1 : cos2;
  return {
    incident: i0,
    angleDeg: theta,
    afterPolarizer: i0 / 2,
    afterAnalyzer: i0 / 2 * factor,
    relativeToPolarizer: factor,
    relativeToSource: factor / 2,
  };
}
export const POLARIZATION_REQUIRED_ANGLES = [0, 60, 90] as const;
/** Model sensor resolution is 0.1 arbitrary intensity unit. */
export const sensorReading = (value: number) => Math.round(value * 10) / 10;
export interface PolarizationReading {
  angleDeg: number;
  i0: number;
  i1: number;
  i2: number;
}
export function measurePolarization(i0: number, angleDeg: number): PolarizationReading {
  const r = computePolarization(i0, angleDeg);
  return {angleDeg: r.angleDeg, i0: sensorReading(r.incident), i1: sensorReading(r.afterPolarizer), i2: sensorReading(r.afterAnalyzer)};
}
/** The lab compares two actual recorded readings under the same source setting. */
export function measuredMalusRatio(readings: readonly PolarizationReading[]): number | null {
  const at = (target: number) => readings.find(r => Math.abs(r.angleDeg - target) < .001);
  const zero=at(0), sixty=at(60), ninety=at(90);
  if (!zero || !sixty || !ninety || zero.i2 <= 0 || zero.i0 !== sixty.i0 || zero.i0 !== ninety.i0) return null;
  return sixty.i2/zero.i2;
}
