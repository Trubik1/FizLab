import { amplitudeAt, combinedAmplitude, TANK_WIDTH, TANK_HEIGHT, type Point, type WaveParams } from './wavePhysics.ts';

export const ENHANCEMENT_MIN = 1.85;
export const CANCELLATION_MAX = .20;
export const START_PROBE: Point = { x: 120, y: 51 };
export type Finding = 'enhancement' | 'cancellation';
export interface ProbeReading { point: Point; amplitude: number; delta: number; wavelength: number; id?: string }

export function measureInterference(params: WaveParams, point: Point): ProbeReading | null {
  if (params.mode !== 'double' || !Number.isFinite(point.x) || !Number.isFinite(point.y) ||
      point.x < 0 || point.x > TANK_WIDTH || point.y < 0 || point.y > TANK_HEIGHT) return null;
  const [a,b] = params.sources;
  return {
    point: { ...point },
    amplitude: combinedAmplitude(amplitudeAt(params, point.x, point.y)),
    delta: Math.abs(Math.hypot(point.x-a.x, point.y-a.y)-Math.hypot(point.x-b.x, point.y-b.y)),
    wavelength: params.wavelength,
  };
}

export function classifyReading(reading: ProbeReading): Finding | null {
  if (reading.amplitude >= ENHANCEMENT_MIN) return 'enhancement';
  if (reading.amplitude <= CANCELLATION_MAX) return 'cancellation';
  return null;
}

export type Findings = Partial<Record<Finding, ProbeReading>>;
export function recordFinding(current: Findings, reading: ProbeReading): Findings {
  const kind = classifyReading(reading);
  return kind ? { ...current, [kind]: reading } : current;
}

export function completedFindings(findings: Findings): boolean {
  return !!findings.enhancement && !!findings.cancellation;
}

export function challengeKey(params: WaveParams, speed: number): string {
  return [params.mode, params.wavelength, speed, params.sources[0].x, params.sources[0].y, params.sources[1].x, params.sources[1].y].join('|');
}

export function moveProbe(point: Point | null, key: string, portrait: boolean, step: number): Point {
  const p = point ?? START_PROBE;
  const horizontal = key === 'ArrowRight' ? step : key === 'ArrowLeft' ? -step : 0;
  const vertical = key === 'ArrowDown' ? step : key === 'ArrowUp' ? -step : 0;
  return {
    x: Math.max(0, Math.min(TANK_WIDTH, Math.round((p.x+(portrait?vertical:horizontal))*10)/10)),
    y: Math.max(0, Math.min(TANK_HEIGHT, Math.round((p.y+(portrait?horizontal:vertical))*10)/10)),
  };
}
