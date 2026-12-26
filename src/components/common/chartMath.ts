export interface ChartPoint {
  x: number;
  y: number;
}

export interface AxisRange {
  min: number;
  max: number;
}

export function finitePoints(points: readonly ChartPoint[]): ChartPoint[] {
  return points.filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
}

/** Preserve the sign and all finite measurements; supplied bounds are minimum extents, not clamps. */
export function axisRange(values: readonly number[], min?: number, max?: number): AxisRange {
  const finite = values.filter(Number.isFinite);
  let low = Number.isFinite(min) ? min! : Math.min(0, ...finite);
  let high = Number.isFinite(max) ? max! : Math.max(0, ...finite);
  for (const value of finite) {
    low = Math.min(low, value);
    high = Math.max(high, value);
  }
  if (low >= high) {
    const pad = Math.max(1e-9, Math.abs(low) * 0.1, low === 0 ? 1 : 0);
    low -= pad; high += pad;
  }
  return { min: low, max: high };
}

export function axisTicks(range: AxisRange, count: number): number[] {
  const n = Math.max(1, Math.floor(count));
  return Array.from({length:n + 1}, (_, i) => range.min + (range.max - range.min) * (i / n));
}

/**
 * Use simple, exact decimal divisions without changing measured coordinates.
 * For scatter/ordinate axes, expand the actual numeric domain outward to the
 * new ticks. For a rolling time axis, keep its exact domain and draw only the
 * nice ticks that are inside it.
 */
export function niceAxis(range: AxisRange, targetCount: number, expand = true): { range: AxisRange; ticks: number[] } {
  const span = range.max - range.min;
  const desired = span / Math.max(1, targetCount);
  const magnitude = 10 ** Math.floor(Math.log10(desired));
  if (!(magnitude > 0) || !Number.isFinite(desired)) return { range, ticks: axisTicks(range, targetCount) };
  const normalized = desired / magnitude;
  const candidates = [1, 2, 2.5, 5, 10];
  const factor = candidates.reduce((best, current) =>
    Math.abs(Math.log(current / normalized)) < Math.abs(Math.log(best / normalized)) ? current : best);
  const step = factor * magnitude;
  const first = expand ? Math.floor(range.min / step) : Math.ceil(range.min / step);
  const last = expand ? Math.ceil(range.max / step) : Math.floor(range.max / step);
  if (!Number.isFinite(first) || !Number.isFinite(last) || last < first || last - first > 20) {
    return { range, ticks: axisTicks(range, targetCount) };
  }
  // Eliminate binary floating-point residue so labels such as 0.3 remain 0.3.
  const ticks = Array.from({ length: last - first + 1 }, (_, i) => Number(((i + first) * step).toPrecision(12)));
  if (!expand) return { range, ticks: ticks.filter(tick => tick >= range.min && tick <= range.max) };
  return {
    range: { min: Math.min(range.min, ticks[0]), max: Math.max(range.max, ticks[ticks.length - 1]) },
    ticks,
  };
}

export function chartFormat(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (Math.abs(value) >= 1e6 || (Math.abs(value) > 0 && Math.abs(value) < 1e-4)) {
    return value.toExponential(2).replace('.', ',').replace('e+', 'e');
  }
  return Number(value.toPrecision(5)).toLocaleString('ru-RU', { useGrouping: false, maximumFractionDigits: 9 });
}

export function mapPoint(point: ChartPoint, x: AxisRange, y: AxisRange, plot: { left: number; top: number; width: number; height: number }): ChartPoint {
  return {
    x: plot.left + ((point.x - x.min) / (x.max - x.min)) * plot.width,
    y: plot.top + (1 - (point.y - y.min) / (y.max - y.min)) * plot.height,
  };
}
