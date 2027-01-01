import { MAX_RELEASE_ANGLE_DEG } from '../../physics/pendulumMeasurement.ts';

interface Point { x: number; y: number }
export interface PendulumGrip {
  pointerId: number;
  /** Difference between bob centre and the point actually touched. */
  offset: Point;
}

export function gripPendulum(pointerId: number, pointer: Point, bob: Point): PendulumGrip {
  return { pointerId, offset: { x: bob.x - pointer.x, y: bob.y - pointer.y } };
}

export function draggedPendulumAngle(grip: PendulumGrip, pointer: Point, pivot: Point): number {
  const angle = Math.atan2(pointer.x + grip.offset.x - pivot.x, Math.max(1, pointer.y + grip.offset.y - pivot.y));
  const limit = MAX_RELEASE_ANGLE_DEG * Math.PI / 180;
  return Math.min(limit, Math.max(-limit, angle));
}
