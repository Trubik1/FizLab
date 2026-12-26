export const R_GAS = 8.314;

export interface HeatEngineParams {
  moles: number;
  pMinKpa: number;
  pMaxKpa: number;
  vMinL: number;
  vMaxL: number;
}

export interface HeatEngineMetrics {
  qInJ: number;
  qOutJ: number;
  workCycleJ: number;
  /** Undefined when the cycle receives no heat. */
  efficiencyPct: number | null;
  tMaxK: number;
}

/**
 * Computes rectangular p-V cycle for monatomic ideal gas (Cv = 1.5 R, Cp = 2.5 R):
 * 1->2: isochoric heating (pMin->pMax at vMin)
 * 2->3: isobaric expansion (vMin->vMax at pMax)
 * 3->4: isochoric cooling (pMax->pMin at vMax)
 * 4->1: isobaric compression (vMax->vMin at pMin)
 */
export function computeHeatEngine(params: HeatEngineParams): HeatEngineMetrics {
  const pMin = Math.min(params.pMinKpa, params.pMaxKpa);
  const pMax = Math.max(params.pMinKpa, params.pMaxKpa);
  const vMin = Math.min(params.vMinL, params.vMaxL);
  const vMax = Math.max(params.vMinL, params.vMaxL);

  const dp = pMax - pMin;
  const dv = vMax - vMin;

  // 1 kPa * 1 L = 1 J
  const q12 = 1.5 * dp * vMin;
  const q23 = 2.5 * pMax * dv;
  const qInJ = q12 + q23;

  const q34Abs = 1.5 * dp * vMax;
  const q41Abs = 2.5 * pMin * dv;
  const qOutJ = q34Abs + q41Abs;

  const workCycleJ = dp * dv;
  const efficiencyPct = qInJ > 0 ? (workCycleJ / qInJ) * 100 : null;
  const tMaxK = (pMax * vMax) / (Math.max(0.005, params.moles) * R_GAS);

  return {
    qInJ,
    qOutJ,
    workCycleJ,
    efficiencyPct,
    tMaxK,
  };
}
