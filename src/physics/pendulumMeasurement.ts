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
}

/** Excel-compatible Russian CSV: UTF-8 BOM, semicolon delimiter, decimal comma. */
export function pendulumRecordsCsv(records: readonly PendulumRecord[]): string {
  const decimal = (value: number, places: number) => value.toFixed(places).replace('.', ',');
  const rows = records.map((r) => [
    decimal(r.lengthM, 2), decimal(r.massGrams, 0), String(r.cycles),
    decimal(r.elapsedS, 3), decimal(r.measuredPeriodS, 3),
  ].join(';'));
  return '\uFEFF' + ['Длина нити l (м);Масса m (г);Число колебаний N;Время t (с);Период T (с)', ...rows].join('\r\n') + '\r\n';
}

/** A shorter stopwatch reading may be useful for exploration, but cannot complete the prescribed work. */
export function completeLabPeriod(measurement: PendulumMeasurement): number | null {
  return measurement.cycles === TARGET_CYCLES ? measuredPeriod(measurement) : null;
}
