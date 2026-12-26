import type { PhotoelectricParams, PhotoelectricResult } from '../../physics/photoelectric';

export interface ElectronPoint { x: number; y: number; z: number; reachesAnode: boolean }

/**
 * Representative trajectories for the existing I(U) model. The x-axis is a
 * uniform-field gap: normalized s = sqrt(Kx)*t + U*t²/4, so Kx(s)=Kx(0)+Us.
 * At retarding voltage, non-collected electrons turn back; at accelerating
 * voltage some trajectories miss the finite anode and terminate at the wall.
 * Render count is illustrative, not a microscopic flux measurement.
 */
export function electronPoints(params: PhotoelectricParams, result: PhotoelectricResult, phase: number): ElectronPoint[] {
  if (!result.hasEmission) return [];
  const count = Math.max(4, Math.round(params.intensityPct / 100 * 16));
  const U = params.voltageV, K = Math.max(0, result.maxKineticEv);
  const fraction = Math.min(1, Math.max(0, result.collectionFraction));
  const collected = fraction > 0 ? Math.max(1, Math.min(count, Math.round(fraction * count))) : 0;
  return Array.from({ length: count }, (_, i) => {
    const t = (phase + i / count) % 1;
    const reachesAnode = i < collected;
    const angle = i * 2.39996323;
    const sMax = 0.99;
    let s = 0;
    let radial = 0.09 + (i % 5) * 0.043;
    const split = 0.1 + ((i * 0.618033989) % 1) * 0.8;
    if (reachesAnode) {
      // Enough axial kinetic energy to overcome the retarding barrier.
      const axialK = U < 0 ? Math.min(K, -U + (K+U)*split) : K * (0.55+0.4*split);
      const vi = Math.sqrt(Math.max(0, axialK)), vf = Math.sqrt(Math.max(0, axialK+U));
      const duration = vi+vf > 0 ? 2/(vi+vf) : 0;
      const time = duration*t;
      s = Math.min(1, Math.max(0, vi*time+U*time*time/4));
      const radialK = duration > 0 ? Math.min(Math.max(0,K-axialK), (.10/(2.30*duration))**2) : 0;
      radial += 2.30*Math.sqrt(radialK)*time;
    } else if (U < 0) {
      // Strictly less axial energy than the energy barrier: no spurious anode arrival.
      const axialK = Math.min(K, -U * sMax) * split;
      const v = Math.sqrt(axialK), time = (4*v/(-U))*t;
      s = Math.max(0, Math.min(sMax, v*time+U*time*time/4));
    } else {
      // Finite aperture: electron exits the active cathode near its edge and may
      // pass outside the smaller collector instead of adding to anode current.
      if (K <= 1e-12 && U <= 1e-12) s = 0;
      else {
        const axialK = K * (0.20+0.15*split), v = Math.sqrt(axialK);
        const vf = Math.sqrt(axialK+U);
        const transit = v+vf > 0 ? 2/(v+vf) : 0;
        // The transverse energy is part of K, and particles cease at the
        // glass wall or aperture. No arbitrary bending from the voltage.
        const transverseSpeed=2.30*Math.sqrt(Math.max(0,K-axialK)*.35);
        const wallTime=transverseSpeed>0?.18/transverseSpeed:Infinity;
        const time=Math.min(transit,wallTime)*t;
        s = Math.min(sMax, Math.max(0, v*time+U*time*time/4));
        radial = 0.43+transverseSpeed*time;
      }
    }
    // Tube axis is positive X; radius <=0.61 fits inside the clear envelope.
    return {x: -1.16+2.30*s, y: 0.05+Math.cos(angle)*radial, z: Math.sin(angle)*radial, reachesAnode};
  });
}
