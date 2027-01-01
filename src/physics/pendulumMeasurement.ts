/** Stopwatch based entirely on the simulation's clock, not wall-clock intervals. */
export interface PendulumMeasurement {
  phase: 'idle' | 'waiting' | 'running' | 'stopped';
  startS: number | null;
  cycles: number;
  elapsedS: number;
  completeElapsedS: number;
}

export const TARGET_CYCLES = 10;

export function emptyMeasurement(): PendulumMeasurement {
  return { phase: 'idle', startS: null, cycles: 0, elapsedS: 0, completeElapsedS: 0 };
}

export function startMeasurement(): PendulumMeasurement {
  return { ...emptyMeasurement(), phase: 'waiting' };
}

export function tickMeasurement(measurement: PendulumMeasurement, simTimeS: number): PendulumMeasurement {
  if (measurement.phase !== 'running' || measurement.startS === null) return measurement;
  return { ...measurement, elapsedS: Math.max(measurement.completeElapsedS, simTimeS - measurement.startS) };
}

/** First same-direction crossing defines t=0. Each subsequent crossing is a full period. */
export function registerCrossing(measurement: PendulumMeasurement, crossingS: number): PendulumMeasurement {
  if (measurement.phase === 'waiting') {
    return { ...measurement, phase: 'running', startS: crossingS };
  }
  if (measurement.phase !== 'running' || measurement.startS === null) return measurement;
  const elapsedS = crossingS - measurement.startS;
  if (elapsedS <= measurement.completeElapsedS) return measurement;
  const cycles = measurement.cycles + 1;
  return {
    ...measurement,
    phase: cycles >= TARGET_CYCLES ? 'stopped' : 'running',
    cycles,
    elapsedS,
    completeElapsedS: elapsedS,
  };
}

/** Ignore the unfinished part of a period when the learner manually stops. */
export function stopMeasurement(measurement: PendulumMeasurement): PendulumMeasurement {
  if (measurement.phase !== 'waiting' && measurement.phase !== 'running') return measurement;
  return { ...measurement, phase: 'stopped', elapsedS: measurement.completeElapsedS };
}

export function measuredPeriod(measurement: PendulumMeasurement): number | null {
  if (measurement.phase !== 'stopped' || measurement.cycles <= 0) return null;
  return measurement.completeElapsedS / measurement.cycles;
}

export interface PendulumRecord {
  id: number;
  lengthM: number;
  massGrams: number;
  cycles: number;
  elapsedS: number;
  measuredPeriodS: number;
  /** Initial release amplitude (absolute angle from equilibrium, degrees).
   * Missing only for archived records from versions that did not record it. */
  initialAngleDeg?: number;
}

export const MIN_MEASUREMENT_ANGLE_DEG = 3;
export const MAX_GUIDED_ANGLE_DEG = 15;
export const MAX_RELEASE_ANGLE_DEG = 55;
export interface PendulumSetup { lengthM: number; massGrams: number; initialAngleDeg: number }

/** The model and table use the same release-angle resolution, one tenth of a degree. */
export function releaseAmplitudeDeg(angleRad:number):number {
  return Math.min(MAX_RELEASE_ANGLE_DEG,Math.round(Math.abs(angleRad)*180/Math.PI*10)/10);
}

export function knownPendulumAmplitude(record:PendulumRecord):boolean {
  return typeof record.initialAngleDeg==='number' && Number.isFinite(record.initialAngleDeg)
    && record.initialAngleDeg>=MIN_MEASUREMENT_ANGLE_DEG && record.initialAngleDeg<=MAX_RELEASE_ANGLE_DEG;
}

export function validMeasurementSetup(setup:PendulumSetup,guided:boolean):boolean {
  return Number.isFinite(setup.initialAngleDeg) && setup.initialAngleDeg>=MIN_MEASUREMENT_ANGLE_DEG
    && setup.initialAngleDeg<=(guided?MAX_GUIDED_ANGLE_DEG:MAX_RELEASE_ANGLE_DEG)
    && Number.isFinite(setup.lengthM) && setup.lengthM>=.15 && setup.lengthM<=2.5 && Number.isFinite(setup.massGrams) && setup.massGrams>=20 && setup.massGrams<=2000;
}

export function samePendulumSetup(a:PendulumSetup,b:PendulumSetup):boolean {
  return a.lengthM===b.lengthM&&a.massGrams===b.massGrams&&a.initialAngleDeg===b.initialAngleDeg;
}

export function recordMatchesPendulumSetup(record:PendulumRecord,setup:PendulumSetup):boolean {
  return knownPendulumAmplitude(record) && record.lengthM===setup.lengthM && record.massGrams===setup.massGrams
    && record.initialAngleDeg===setup.initialAngleDeg;
}

export function guidedPendulumReference(records:readonly PendulumRecord[],setup:PendulumSetup):number|null {
  if(!validMeasurementSetup(setup,true))return null;
  const row=records.find(r=>recordMatchesPendulumSetup(r,setup)&&r.cycles===TARGET_CYCLES&&Number.isFinite(r.elapsedS)&&r.elapsedS>0);
  return row ? Number(row.elapsedS.toFixed(3))/TARGET_CYCLES : null;
}

/** Excel-compatible Russian CSV: UTF-8 BOM, semicolon delimiter, decimal comma. */
export function pendulumRecordsCsv(records: readonly PendulumRecord[]): string {
  const decimal = (value: number, places: number) => value.toFixed(places).replace('.', ',');
  const rows = records.map((r) => [
    decimal(r.lengthM, 2), decimal(r.massGrams, 0), String(r.cycles),
    decimal(r.elapsedS, 3), decimal(r.measuredPeriodS, 3),
    knownPendulumAmplitude(r) ? decimal(r.initialAngleDeg!,1) : 'Не записан',
  ].join(';'));
  return '\uFEFF' + ['Длина нити l (м);Масса m (г);Число колебаний N;Время t (с);Период T (с);Начальная амплитуда α₀ (°)', ...rows].join('\r\n') + '\r\n';
}

/** A shorter stopwatch reading may be useful for exploration, but cannot complete the prescribed work. */
export function completeLabPeriod(measurement: PendulumMeasurement): number | null {
  return measurement.cycles === TARGET_CYCLES ? measuredPeriod(measurement) : null;
}
