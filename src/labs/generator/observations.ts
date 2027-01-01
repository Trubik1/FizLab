import type { DraftSchema } from '../../utils/savedLabStorage';

// The journal keeps one observed peak per frequency. Re-taking a measurement
// creates a new attempt (different ID), even if both instrument readings match.
export type GeneratorRecord = { frequency:number; amplitude:number; id?:number };
export const generatorRecordSchema = {
  array:{object:{frequency:'number', amplitude:'number', id:'number'}, optional:['id']}
} satisfies DraftSchema;
export function recordGeneratorPeak(records:readonly GeneratorRecord[],frequency:number,amplitude:number,now=Date.now()):GeneratorRecord[]{
  const id=Math.max(now,...records.map(row=>(row.id??0)+1));
  return [{id,frequency,amplitude},...records.filter(row=>row.frequency!==frequency)].slice(0,11);
}
