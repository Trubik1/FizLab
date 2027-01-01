import type { DraftSchema } from '../../utils/savedLabStorage';
import type { LabMode } from '../types';

export interface PhotoRecord {
  id: number;
  lambdaNm: number;
  voltageV: number;
  currentMa: number;
}
export interface PhotoSeriesRecord extends PhotoRecord {
  series: string;
}
export const photoSeriesSchema = {array:{object:{
  id:'number',lambdaNm:'number',voltageV:'number',currentMa:'number',series:'string'
}}} satisfies DraftSchema;
export const PHOTO_RECORD_LIMIT=2000;
export const photoSeriesKey=(mode:LabMode,wavelength:number,work:number,intensity:number)=>
  [mode,wavelength,work,intensity].join('|');
export function readPhotoSeriesKey(key:string) {
  const [mode,wavelength,work,intensity,...extra]=key.split('|');
  if(extra.length||!wavelength||!work||!intensity||(mode!=='free'&&mode!=='labwork'))return null;
  const wavelengthNm=Number(wavelength),workFunctionEv=Number(work),intensityPct=Number(intensity);
  if(!(wavelengthNm>=200&&wavelengthNm<=750&&workFunctionEv>=1.5&&workFunctionEv<=5&&intensityPct>=0&&intensityPct<=100))return null;
  return {mode,wavelengthNm,workFunctionEv,intensityPct};
}
export function migratePhotoRecords(mode:LabMode,context:string,records:readonly PhotoRecord[]):PhotoSeriesRecord[] {
  // The older journal cleared on every mode switch. Its saved context identifies
  // the light/cathode settings; do not invent settings for contextless records.
  const series=mode+'|'+context;
  const parameters=readPhotoSeriesKey(series);
  return parameters===null?[]:records.filter(row=>row.lambdaNm===parameters.wavelengthNm).map(row=>({...row,series}));
}
export function recordPhotoMeasurement(records:readonly PhotoSeriesRecord[],series:string,measurement:Omit<PhotoRecord,'id'>,now=Date.now()):PhotoSeriesRecord[] {
  const duplicate=(row:PhotoSeriesRecord)=>row.series===series&&row.voltageV===measurement.voltageV;
  if(records.length>=PHOTO_RECORD_LIMIT&&!records.some(duplicate))return [...records];
  return [{id:Math.max(now,...records.map(row=>row.id+1)),...measurement,series},...records.filter(row=>!duplicate(row))];
}
