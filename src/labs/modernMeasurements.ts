/** A journal is an explicit record of an experiment, not a trailing graph
 * buffer. Bound its size without silently discarding previously saved rows. */
export const MODERN_MEASUREMENT_LIMIT = 200;

export function journalHasRoom<T>(rows:readonly T[], replace?: (row:T)=>boolean):boolean {
  return rows.length<MODERN_MEASUREMENT_LIMIT || Boolean(replace&&rows.some(replace));
}

export function recordModernMeasurement<T extends {id:number}>(
  rows:T[], measurement:Omit<T,'id'>, replace?: (row:T)=>boolean, now=Date.now(),
):T[] {
  if(!journalHasRoom(rows,replace))return rows;
  const id=Math.max(now,...rows.map(row=>row.id+1));
  return [{...measurement,id} as T,...(replace?rows.filter(row=>!replace(row)):rows)];
}
