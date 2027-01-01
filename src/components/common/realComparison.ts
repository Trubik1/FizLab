import { stableReportHeaders } from './reportSchema.ts';
import type { LabReportSnapshot } from './labReport.ts';

export interface ComparisonPoint { key:string; legacyKey?:string; formerKeys?:string[]; row:number; reference:number; condition:string }
export interface ComparisonSeries { id:string; label:string; context:string; points:ComparisonPoint[]; preferred:boolean }
const preferred:Record<string,string[]>={pendulum:['t, с','T, с'],hooke:['Δx, см','F, Н'],diffraction:['x̄, см','x₋, см'],optics:['b, см','F, см'],lever:['l₂, м'],refraction:['β, °'],circuits:['U, В'],capacitor:['q, нКл'],archimedes:['P, Н']};

/** Only parse an actual explicit number, never coerce a blank, dash, or a
 * composite observation to zero. Accept decimal commas and scientific notation. */
export function comparisonNumber(text:string):number|null{
  const raw=text.trim().replaceAll('−','-').replace(',','.');
  if(!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw))return null;
  const n=Number(raw);return Number.isFinite(n)&&Math.abs(n)<=1e100?n:null;
}
export function comparisonSeries(s:LabReportSnapshot):ComparisonSeries[]{
  const result:ComparisonSeries[]=[];
  // Exact lab + mode + table schema + conditions + recorded row; no reliance
  // on the user's mutable answer, date or newly appended unrelated rows.
  const tableSeen=new Map<string,number>();
  for(const table of s.tables){
    const headers=stableReportHeaders(s.meta.id,table.headers);
    const signature=JSON.stringify([table.title,table.context??'',headers]);
    const tableOccurrence=tableSeen.get(signature)??0;tableSeen.set(signature,tableOccurrence+1);
    const family=JSON.stringify([s.meta.id,s.mode,signature,tableOccurrence]);
    // These two older journals lacked the source/setup context. Old manual
    // measurements are *hints only*, never used in a comparison or export
    // until the learner has confirmed them by entering them again.
    const formerHeaders=s.meta.id==='circuits'&&table.context&&JSON.stringify(headers)===JSON.stringify(['Ключ','R, Ом','I, А','U, В','P нагрузки, Вт'])
      ?['Ключ','R, Ом','I, А','U, В','P, Вт']
      :s.meta.id==='generator'&&s.mode==='labwork'&&table.context&&JSON.stringify(headers)===JSON.stringify(['f, Гц','ℰ₀, В'])?headers:null;
    const formerFamily=formerHeaders?JSON.stringify([s.meta.id,s.mode,JSON.stringify([table.title,'',formerHeaders]),tableOccurrence]):null;
    const rowSeen=new Map<string,number>();
    const idCounts=new Map<string,number>();
    for(const rowId of table.rowIds??[])if(rowId)idCounts.set(rowId,(idCounts.get(rowId)??0)+1);
    const rowKeys=table.rows.map(row=>{
      const raw=JSON.stringify(row),n=rowSeen.get(raw)??0;rowSeen.set(raw,n+1);
      return JSON.stringify([raw,n]);
    });
    table.headers.forEach((header,col)=>{
      if(!header.trim()||/^(?:№|#|номер|×)$/i.test(header.trim()))return;
      const id=JSON.stringify([family,col]);
      const points=table.rows.flatMap((row,i)=>{
        const value=comparisonNumber(row[col]??'');
        if(value===null)return [];
        const condition=table.headers.flatMap((h,j)=>j!==col&&row[j]&&row[j]!=='—'?[h+' = '+row[j]]:[]).join('; ');
        // The visible readings can be exactly equal in two different attempts.
        // Persist by the actual record ID (and the exact recorded values), not
        // by occurrence index, so deleting/replacing a row cannot adopt another
        // attempt's physical reading. Keep a legacy hint, never a silent import.
        const positional=JSON.stringify([id,rowKeys[i]]);
        const recordId=table.rowIds?.[i];
        const uniqueId=recordId&&idCounts.get(recordId)===1?recordId:null;
        const key=uniqueId?JSON.stringify([id,'record',uniqueId,JSON.stringify(row)]):positional;
        const formerId=formerFamily&&JSON.stringify([formerFamily,col]);
        const formerKeys=formerId?[
          ...(uniqueId?[JSON.stringify([formerId,'record',uniqueId,JSON.stringify(row)])]:[]),
          JSON.stringify([formerId,rowKeys[i]]),
        ]:[];
        return [{key,...(key!==positional?{legacyKey:positional}:{}),...(formerKeys.length?{formerKeys}:{}),row:i+1,reference:value,condition:condition||'Условия см. в таблице замеров'}];
      });
      if(points.length)result.push({id,label:table.title+' · '+header,context:table.context??'',points,preferred:preferred[s.meta.id]?.[0]===header});
    });
  }
  // These are simple explicitly recorded readings, not hidden answers.
  for(const reading of s.readings){
    const match=reading.value.match(/^\s*≈?\s*([+−-]?(?:\d+(?:[.,]\d+)?|[.,]\d+))\s*(нм|°C|°|с)\s*$/);
    if(!match)continue;
    const value=comparisonNumber(match[1]);if(value===null)continue;
    const id=JSON.stringify([s.meta.id,s.mode,reading.label,reading.value,s.readings]);
    const context=s.readings.filter(r=>r!==reading).map(r=>r.label+': '+r.value).join('; ');
    result.push({id,label:reading.label+', '+match[2],context,preferred:false,points:[{key:id,row:1,reference:value,condition:context||'Условия см. на стенде'}]});
  }
  return result;
}
export function comparisonDifference(reference:number,raw:string){
  const real=comparisonNumber(raw);if(real===null)return null;
  const absolute=Math.abs(real-reference);
  const relative=reference===0?null:absolute/Math.abs(reference)*100;
  return {real,absolute,relative:relative!==null&&Number.isFinite(relative)?relative:null};
}
export function comparisonSummary(pairs:ReturnType<typeof comparisonDifference>[]){
  const valid=pairs.filter((p):p is NonNullable<typeof p>=>p!==null),relative=valid.flatMap(p=>p.relative===null?[]:[p.relative]);
  return {count:valid.length,relativeCount:relative.length,meanAbsolute:valid.length?valid.reduce((sum,p)=>sum+p.absolute/valid.length,0):null,meanRelative:relative.length?relative.reduce((sum,p)=>sum+p/relative.length,0):null};
}
const storageKey=(point:ComparisonPoint)=>'fizlab:real-comparison:1:'+point.key;
export function readRealValue(point:ComparisonPoint,storage:Pick<Storage,'getItem'>):string{
  try {const value=storage.getItem(storageKey(point));return typeof value==='string'&&value.length<=48?value:'';}catch{return ''}
}
// An old positional entry may be tied to a deleted/replaced row. Show it as
// an explicitly unverified suggestion; a user must choose to re-enter it.
export function readLegacyRealValue(point:ComparisonPoint,storage:Pick<Storage,'getItem'>):string{
  try {
    if((!point.legacyKey&&!point.formerKeys?.length)||storage.getItem(storageKey(point))!==null)return '';
    for(const key of [point.legacyKey,...(point.formerKeys??[])]){
      if(!key)continue;
      const value=storage.getItem(storageKey({...point,key}));
      if(value!==null)return typeof value==='string'&&value.length<=48?value:'';
    }
    return '';
  }catch{return ''}
}
export function saveRealValue(point:ComparisonPoint,value:string,storage:Pick<Storage,'getItem'|'setItem'>):boolean{
  try{if(value.length>48)return false;const key=storageKey(point);storage.setItem(key,value);return storage.getItem(key)===value;}catch{return false;}
}
export function comparisonCsv(series:ComparisonSeries,values:Record<string,string>):string|null{
  const escape=(s:string)=>{const v=/^[=+\-@\t\r]/.test(s)&&comparisonNumber(s)===null?"'"+s:s;return '"'+v.replaceAll('"','""')+'"'};
  const decimal=(n:number)=>String(n).replace('.',',');
  const records=series.points.flatMap(point=>{const pair=comparisonDifference(point.reference,values[point.key]??'');return pair?[[String(point.row),point.condition,series.context,series.label,decimal(point.reference),decimal(pair.real),decimal(pair.absolute),pair.relative===null?'не определено':decimal(pair.relative),'Введено пользователем (не проверено)']]:[]});
  return records.length?'\uFEFF'+[['Строка','Условия строки','Условия серии','Величина','Виртуальная модель','Реальный замер','Абсолютное расхождение','Расхождение от модели, %','Источник реального значения'],...records].map(row=>row.map(escape).join(';')).join('\r\n'):null;
}
