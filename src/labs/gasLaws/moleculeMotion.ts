export interface Molecule {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
}

/** Position is drawn in a unit disk, and y is a fraction of the *occupied*
 * cylinder height. Velocity components share the same physical scale.
 * PistonRig3D's gas cylinder has a 0.57-unit radius and 2.08-unit stroke. */
const RADIUS_OVER_STROKE = 0.57 / 2.08;

export function advanceMolecule(m: Molecule, distance: number, fill: number): void {
  if (!(fill > 0) || !(distance > 0)) return;
  m.x += m.vx * distance;
  m.z += m.vz * distance;
  const radius = Math.hypot(m.x, m.z);
  if (radius > 0.96) {
    const nx = m.x / radius, nz = m.z / radius, dot = m.vx * nx + m.vz * nz;
    m.x = 0.96 * nx; m.z = 0.96 * nz;
    if (dot > 0) { m.vx -= 2 * dot * nx; m.vz -= 2 * dot * nz; }
  }
  // Fixed T means fixed speed. Halving the chamber height halves the flight
  // time, not the axial speed. Fold overshoot through the walls rather than
  // dropping the unused part of the frame at each bounce.
  const next = m.y + m.vy * distance * RADIUS_OVER_STROKE / fill;
  if (next > 0 && next < 1) { m.y = next; return; }
  const wrapped = ((next % 2) + 2) % 2;
  m.y = wrapped <= 1 ? wrapped : 2 - wrapped;
  if (wrapped === 0) m.vy = Math.abs(m.vy);
  else if (wrapped === 1) m.vy = -Math.abs(m.vy);
  else if (wrapped > 1) m.vy = -m.vy;
}
