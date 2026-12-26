/** Screen-space interaction data created by the very same geometry as each drawn weight. */
export type LeverSide = 'left' | 'right';
export interface ScreenPoint { x: number; y: number }
export interface LeverHandle {
  side: LeverSide;
  center: ScreenPoint;
  bounds: { left: number; top: number; right: number; bottom: number };
  positions: { arm: number; x: number }[];
}

export const LEVER_ARMS = Array.from({ length: 9 }, (_, i) => (i + 2) / 10);
export const snapLeverArm = (value: number): number => Math.max(0.2, Math.min(1, Math.round(value * 10) / 10));

/** A horizontal gesture picks the nearest engraved graduation in screen space.
 * Perspective is handled by projecting every graduation, not assuming px/metre. */
export function armFromScreenX(handle: LeverHandle, x: number): number {
  return handle.positions.reduce((nearest, candidate) =>
    Math.abs(candidate.x - x) < Math.abs(nearest.x - x) ? candidate : nearest
  ).arm;
}

export function weightHandle(side: LeverSide, center: ScreenPoint, vertices: ScreenPoint[], centerAtArm: (arm: number) => ScreenPoint): LeverHandle {
  const left = Math.min(...vertices.map(p => p.x));
  const right = Math.max(...vertices.map(p => p.x));
  const top = Math.min(...vertices.map(p => p.y));
  const bottom = Math.max(...vertices.map(p => p.y));
  // At least 44 CSS px on a touchscreen; only the weight, not the entire scene, captures gestures.
  const padX = Math.max(5, (44 - (right - left)) / 2);
  const padY = Math.max(5, (44 - (bottom - top)) / 2);
  return {
    side, center, bounds: { left: left - padX, top: top - padY, right: right + padX, bottom: bottom + padY },
    positions: LEVER_ARMS.map(arm => ({ arm, x: centerAtArm(arm).x })),
  };
}
