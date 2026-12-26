export interface CircuitParams {
  /** Electromotive force (V), 1..12 */
  emfV: number;
  /** Internal resistance (Ohm), > 0 (0.1..5) */
  internalResistanceOhm: number;
  /** External load resistance (Ohm), 0..100 (0 = virtual short circuit) */
  loadResistanceOhm: number;
  /** Switch closed */
  isClosed: boolean;
}

export interface CircuitMetrics {
  currentA: number;
  terminalVoltageV: number;
  /** Voltage across the external resistor, not across the open switch. */
  loadVoltageV: number;
  loadPowerW: number;
  internalPowerW: number;
  totalPowerW: number;
  /** Efficiency in % (null when switch is open) */
  efficiencyPct: number | null;
  shortCircuitCurrentA: number;
  isShortCircuit: boolean;
}

/**
 * Computes full-circuit Ohm's law: I = E / (R + r), U = E - I*r.
 */
export function computeCircuit(params: CircuitParams): CircuitMetrics {
  const emf = Math.max(0.1, params.emfV);
  const r = Math.max(0.1, params.internalResistanceOhm);
  const R = Math.max(0, params.loadResistanceOhm);
  const shortCircuitCurrentA = emf / r;

  if (!params.isClosed) {
    return {
      currentA: 0,
      terminalVoltageV: emf,
      loadVoltageV: 0,
      loadPowerW: 0,
      internalPowerW: 0,
      totalPowerW: 0,
      efficiencyPct: null,
      shortCircuitCurrentA,
      isShortCircuit: false,
    };
  }

  const currentA = emf / (R + r);
  const terminalVoltageV = currentA * R;
  const loadPowerW = currentA * currentA * R;
  const internalPowerW = currentA * currentA * r;
  const totalPowerW = emf * currentA;
  const efficiencyPct = (R / (R + r)) * 100;
  const isShortCircuit = R === 0;

  return {
    currentA,
    terminalVoltageV,
    loadVoltageV: terminalVoltageV,
    loadPowerW,
    internalPowerW,
    totalPowerW,
    efficiencyPct,
    shortCircuitCurrentA,
    isShortCircuit,
  };
}
