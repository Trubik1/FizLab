/** The value stored in a measurement table is the actual display reading. */
export function instrumentReading(value:number,decimals:number):number {
  return Number(value.toFixed(decimals));
}
// The persisted draft schema allows at most 2500 rows. Never evict an older
// measurement to squeeze a new one in; let the student decide which to delete.
export const MEASUREMENT_JOURNAL_LIMIT=2500;
export function canWriteMeasurement<T>(records:readonly T[],matches:(row:T)=>boolean):boolean {
  return records.length<MEASUREMENT_JOURNAL_LIMIT||records.some(matches);
}
export function writeMeasurement<T>(records:T[],reading:T,matches:(row:T)=>boolean):T[] {
  return canWriteMeasurement(records,matches)?[reading,...records.filter(r=>!matches(r))]:records;
}

interface CircuitReading { isClosed:boolean; rOhm:number; currentA:number; voltageV:number }
export const CIRCUIT_CURRENT_SPACING_A=.10;
export function circuitMeasuredSeries(records:readonly CircuitReading[]) {
  const open=records.find(r=>!r.isClosed);
  const closed=records.filter(r=>r.isClosed && r.rOhm>0 && r.currentA>0);
  const sorted=[...closed].sort((a,b)=>a.currentA-b.currentA);
  let distinct=0,last=-Infinity;
  for(const r of sorted) if(r.currentA-last>=CIRCUIT_CURRENT_SPACING_A-1e-8) {
    distinct++;last=r.currentA;
  }
  const reference=open&&closed.length>0
    ? closed.reduce((sum,r)=>sum+(open.voltageV-r.voltageV)/r.currentA,0)/closed.length
    : null;
  return {distinct,openMeasured:Boolean(open),reference:distinct>=3?reference:null};
}
export function capacitorReadingPf(records:readonly {gapMm:number;voltage:number;charge:number}[]):number|null {
  if(![.5,1,2].every(g=>records.some(r=>r.gapMm===g&&r.voltage>0)))return null;
  const r=records.find(r=>r.gapMm===2&&r.voltage>0)!;
  return 1000*r.charge/r.voltage;
}
export function gasMeasuredConstant(records:readonly {vL:number;pKpa:number}[]):number|null {
  const selected=[.5,1,1.5,2].flatMap(v=>{
    const row=records.find(r=>Math.abs(r.vL-v)<.001);
    return row?[row]:[];
  });
  return selected.length>=3 ? selected.reduce((sum,r)=>sum+r.vL*r.pKpa,0)/selected.length : null;
}
export function observedGeneratorPeak(samples:readonly {time:number;emf:number}[],frequency:number):number|null {
  if(!Number.isFinite(frequency)||frequency<=0||samples.length<2)return null;
  const elapsed=samples.at(-1)!.time-samples[0].time;
  if(elapsed+1e-9<1/frequency)return null;
  return instrumentReading(Math.max(...samples.map(s=>Math.abs(s.emf))),2);
}
export interface DewBracket { dryC:number; wetC:number }
export function dewCrossing(previous:number,next:number,wasWet:boolean,isWet:boolean):DewBracket|null {
  return !wasWet&&isWet&&Math.abs(previous-next-.5)<1e-9?{dryC:previous,wetC:next}:null;
}
export interface CycleReading { number:number; p:number; v:number }
export function measuredCycleEfficiency(readings:readonly CycleReading[]):number|null {
  const a=[1,2,3,4].map(n=>readings.find(r=>r.number===n));
  if(a.some(r=>!r))return null;
  const [s1,s2,s3,s4]=a as CycleReading[];
  if(s1.v!==s2.v||s3.v!==s4.v||s1.p!==s4.p||s2.p!==s3.p)return null;
  const dp=s2.p-s1.p,dv=s3.v-s2.v;
  if(dp<=0||dv<=0)return null;
  const heat=1.5*s1.v*dp+2.5*s2.p*dv;
  return 100*dp*dv/heat;
}
