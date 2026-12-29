/** Shared horizontal rail manipulation, in logical CSS pixels. */
export type OpticsHolder = 'object' | 'screen';
type Point = { x: number; y: number };
export type HolderSegment = readonly [Point, Point];

export function segmentDistance(point: Point, segment: HolderSegment): number {
  const [a, b] = segment;
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((point.x-a.x)*dx + (point.y-a.y)*dy) / (dx*dx + dy*dy || 1)));
  return Math.hypot(point.x - a.x - t*dx, point.y - a.y - t*dy);
}

/** Select an actual visible instrument, not an arbitrary vertical strip of blank canvas. */
export function pickOpticsHolder(point: Point, segments: Record<OpticsHolder, HolderSegment>, radius: number): OpticsHolder | null {
  const object = segmentDistance(point, segments.object);
  const screen = segmentDistance(point, segments.screen);
  if (Math.min(object, screen) > radius) return null;
  return object <= screen ? 'object' : 'screen';
}

/** Keep the initial grasp offset and projection scale throughout a gesture. */
export function draggedOpticsDistance(target: OpticsHolder, initialCm: number, displacementPx: number, pixelsPerCm: number): number {
  if (!Number.isFinite(pixelsPerCm) || Math.abs(pixelsPerCm) < 1e-6 || !Number.isFinite(displacementPx)) return initialCm;
  const delta = displacementPx / pixelsPerCm * (target === 'object' ? -1 : 1);
  return Math.round(Math.max(target === 'object' ? 5 : 10, Math.min(150, initialCm + delta)) * 10) / 10;
}
