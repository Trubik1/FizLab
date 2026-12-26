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
