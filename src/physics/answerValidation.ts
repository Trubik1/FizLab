export interface AnswerTolerance {
  relativePercent: number;
  /** Absolute tolerance in the same units as the answer (e.g. temperature). */
  absolute?: number;
  /** When the reference is zero (or a floating-point approximation of zero). */
  zeroAbsolute?: number;
}

export type AnswerEvaluation =
  | { status: 'invalid' }
  | {
      status: 'ok' | 'close' | 'error';
      answer: number;
      absoluteError: number;
      relativeError: number | null;
      allowedAbsolute: number | null;
    };

/** Accept signed decimal values, Russian decimal commas and scientific notation. */
export function parseMeasurement(input: string): number | null {
  const normalized = input.trim().replace('−', '-').replace(',', '.');
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

/** The relative error uses the magnitude of the reference, not its sign. */
export function evaluateAnswer(
  input: string,
  reference: number,
  tolerance: AnswerTolerance,
): AnswerEvaluation {
  const answer = parseMeasurement(input);
  if (answer === null || !Number.isFinite(reference)) return { status: 'invalid' };
  const isZero = Math.abs(reference) < 1e-12;
  const absoluteError = Math.abs(answer - (isZero ? 0 : reference));
  const allowedAbsolute = tolerance.absolute ?? (isZero ? tolerance.zeroAbsolute ?? 0 : null);
  // For zero reference (or a temperature in degrees Celsius), relative error is undefined or misleading.
  const relativeError = isZero || tolerance.absolute !== undefined
    ? null
    : absoluteError / Math.abs(reference) * 100;
  const error = allowedAbsolute !== null ? absoluteError : relativeError!;
  const limit = allowedAbsolute ?? tolerance.relativePercent;
  const epsilon = Number.EPSILON * Math.max(1, limit, error) * 8;
  const status = !Number.isFinite(error) ? 'error' : error <= limit + epsilon ? 'ok' : error <= 2.2 * limit + epsilon ? 'close' : 'error';
  return { status, answer, absoluteError, relativeError, allowedAbsolute };
}
