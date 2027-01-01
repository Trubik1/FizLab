import { parseMeasurement } from '../../physics/answerValidation.ts';

export interface InstrumentScale { min:number; max:number; step:number }

/** Decimal comma and incomplete edits are distinct from a real zero. Quantize
 * to the apparatus scale only when the pupil commits a valid value. */
export function readInstrumentNumber(raw:string,scale:InstrumentScale):number|null {
  const value=parseMeasurement(raw);
  if(value===null)return null;
  const steps=Math.round((Math.min(scale.max,Math.max(scale.min,value))-scale.min)/scale.step);
  return Math.min(scale.max,Math.max(scale.min,Number((scale.min+steps*scale.step).toFixed(8))));
}
