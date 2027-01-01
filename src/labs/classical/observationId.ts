/** Identity belongs to the recorded observation, not its position or value.
 * Keep a fresh ID after deletion/re-recording even when the model is identical. */
export function freshObservationId():string {
  return globalThis.crypto?.randomUUID?.()??`${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}
