import { stableReportHeaders } from './reportSchema.ts';
import type { LabReportSnapshot } from './labReport.ts';

export interface ComparisonPoint { key:string; legacyKey?:string; formerKeys?:string[]; row:number; reference:number; condition:string }
export interface ComparisonSeries { id:string; label:string; context:string; points:ComparisonPoint[]; preferred:boolean }
const preferred:Record<string,string[]>={pendulum:['t, с','T, с'],hooke:['Δx, см','F, Н'],diffraction:['x̄, см','x₋, см'],optics:['b, см','F, см'],lever:['l₂, м'],refraction:['β, °'],circuits:['U, В'],capacitor:['q, нКл'],archimedes:['P, Н'],young:['x, мм'],dispersion:['δ, °']};

/** Only parse an actual explicit number, never coerce a blank, dash, or a
 * composite observation to zero. Accept decimal commas and scientific notation. */
export function comparisonNumber(text:string):number|null{
  const raw=text.trim().replaceAll('−','-').replace(',','.');
  if(!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw))return null;
  const n=Number(raw);
  // A nonzero mantissa that underflows to zero is not a recorded zero.
  return Number.isFinite(n)&&Math.abs(n)<=1e100&&!(n===0&&/[1-9]/.test(raw.split(/[eE]/)[0]))?n:null;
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
    const legacyId=JSON.stringify([s.meta.id,s.mode,reading.label,reading.value,s.readings.map(({id:_id,...r})=>r)]);
    const key=reading.id?JSON.stringify([legacyId,'record',reading.id]):legacyId;
    const context=s.readings.filter(r=>r!==reading).map(r=>r.label+': '+r.value).join('; ');
    // Keep the series family, but bind an observed real value to its actual
    // recorded attempt. Old positional values can only be unverified hints.
    result.push({id:legacyId,label:reading.label+', '+match[2],context,preferred:false,points:[{key,...(key!==legacyId?{legacyKey:legacyId}:{}),row:1,reference:value,condition:context||'Условия см. на стенде'}]});
  }
  return result;
}
export function comparisonDifference(reference:number,raw:string){
  const real=comparisonNumber(raw);if(real===null||!Number.isFinite(reference)||Math.abs(reference)>1e100)return null;
  const absolute=Math.abs(real-reference);
  const relative=reference===0?null:absolute/Math.abs(reference)*100;
  return {real,absolute,relative:relative!==null&&Number.isFinite(relative)?relative:null};
}
export function comparisonSummary(pairs:ReturnType<typeof comparisonDifference>[]){
  const valid=pairs.filter((p):p is NonNullable<typeof p>=>p!==null),relative=valid.flatMap(p=>p.relative===null?[]:[p.relative]);
  return {count:valid.length,relativeCount:relative.length,meanAbsolute:valid.length?valid.reduce((sum,p)=>sum+p.absolute/valid.length,0):null,meanRelative:relative.length?relative.reduce((sum,p)=>sum+p/relative.length,0):null};
}
export const realValueStorageKey=(point:ComparisonPoint)=>'fizlab:real-comparison:1:'+point.key;
export function readRealValue(point:ComparisonPoint,storage:Pick<Storage,'getItem'>,lastGood=''):string{
  try {const value=storage.getItem(realValueStorageKey(point));return typeof value==='string'&&value.length<=48?value:'';}catch{return lastGood}
}
// An old positional entry may be tied to a deleted/replaced row. Show it as
// an explicitly unverified suggestion; a user must choose to re-enter it.
export function readLegacyRealValue(point:ComparisonPoint,storage:Pick<Storage,'getItem'>,lastGood=''):string{
  try {
    if((!point.legacyKey&&!point.formerKeys?.length)||storage.getItem(realValueStorageKey(point))!==null)return '';
    for(const key of [point.legacyKey,...(point.formerKeys??[])]){
      if(!key)continue;
      const value=storage.getItem(realValueStorageKey({...point,key}));
      if(value!==null)return typeof value==='string'&&value.length<=48?value:'';
    }
    return '';
  }catch{return lastGood}
}
export function saveRealValue(point:ComparisonPoint,value:string,storage:Pick<Storage,'getItem'|'setItem'>):boolean{
  try{if(value.length>48)return false;const key=realValueStorageKey(point);storage.setItem(key,value);return storage.getItem(key)===value;}catch{return false;}
}
export interface RealProtocol { apparatus:string; resolution:string; uncertainty:string }
export const protocolLimits={apparatus:400,resolution:80,uncertainty:100} as const;
export const emptyRealProtocol=():RealProtocol=>({apparatus:'',resolution:'',uncertainty:''});
export const hasRealProtocol=(notes:RealProtocol)=>Object.values(notes).some(s=>s.trim()!=='');
export const realProtocolStorageKey=(series:ComparisonSeries)=>'fizlab:real-protocol:1:'+series.id;
function validProtocol(value:unknown):value is RealProtocol{
  if(!value||typeof value!=='object')return false;
  return Object.entries(protocolLimits).every(([key,limit])=>{
    const field=(value as Record<string,unknown>)[key];
    return typeof field==='string'&&field.length<=limit;
  });
}
type StoredProtocol={notes:RealProtocol; anchors:string[]};
function protocolRecord(value:unknown):value is StoredProtocol{
  if(!value||typeof value!=='object')return false;
  const item=value as Partial<StoredProtocol>;
  return validProtocol(item.notes)&&Array.isArray(item.anchors)&&item.anchors.every(key=>typeof key==='string');
}
const copyNotes=({apparatus,resolution,uncertainty}:RealProtocol):RealProtocol=>({apparatus,resolution,uncertainty});
function protocolRecords(raw:string|null):StoredProtocol[]{
  if(!raw||raw.length>500_000)return [];
  try{
    const saved=JSON.parse(raw);
    if(!protocolRecord(saved))return [];
    // The original record stays the top-level format. Earlier versions
    // neither need migration on read nor lose access to their last entry.
    const history=(saved as StoredProtocol&{history?:unknown}).history;
    const older=Array.isArray(history)?history.filter(protocolRecord):[];
    return [saved,...older].map(({notes,anchors})=>({notes:copyNotes(notes),anchors}));
  }catch{return [];}
}
function currentProtocolIndex(series:ComparisonSeries,records:StoredProtocol[]):number{
  const keys=new Set(series.points.map(p=>p.key));
  let exact=-1,overlap=-1,multiple=false;
  records.forEach((record,i)=>{
    const anchors=new Set(record.anchors);
    if(anchors.size===keys.size&&[...keys].every(key=>anchors.has(key))){if(exact<0)exact=i;return;}
    if([...keys].some(key=>anchors.has(key))){if(overlap>=0)multiple=true;else overlap=i;}
  });
  // An exact snapshot wins. A unique overlapping lineage permits ordinary
  // append/delete. Ambiguous old notes must not migrate automatically.
  return exact>=0?exact:multiple?-1:overlap;
}
function currentNotes(series:ComparisonSeries,records:StoredProtocol[]):RealProtocol {
  return records[currentProtocolIndex(series,records)]?.notes??emptyRealProtocol();
}
export function readRealProtocol(series:ComparisonSeries,storage:Pick<Storage,'getItem'>,lastGood?:RealProtocol):RealProtocol{
  try{return currentNotes(series,protocolRecords(storage.getItem(realProtocolStorageKey(series))));}
  catch{return lastGood??emptyRealProtocol();}
}
type ProtocolStorage=Pick<Storage,'getItem'|'setItem'>;
function persistProtocol(series:ComparisonSeries,notes:RealProtocol,storage:ProtocolStorage,records:StoredProtocol[]):boolean{
  if(!validProtocol(notes)||!series.points.length)return false;
  const index=currentProtocolIndex(series,records);
  const anchors=[...new Set([...(records[index]?.anchors??[]),...series.points.map(p=>p.key)])];
  const record={notes:copyNotes(notes),anchors};
  const history=records.filter((_,i)=>i!==index);
  const raw=JSON.stringify({...record,...(history.length?{history}:{})});
  if(raw.length>500_000)return false; // never evict earlier valid notes to fit quota
  const key=realProtocolStorageKey(series);
  storage.setItem(key,raw);
  return storage.getItem(key)===raw;
}
export function saveRealProtocol(series:ComparisonSeries,notes:RealProtocol,storage:ProtocolStorage):boolean{
  try{return persistProtocol(series,notes,storage,protocolRecords(storage.getItem(realProtocolStorageKey(series))));}
  catch{return false;}
}
/** Editing one note in an older tab must not overwrite the other fields:
 * merge with the matching persisted attempt, not the last-written attempt. */
export function mergeRealProtocol(series:ComparisonSeries,local:RealProtocol,changes:Partial<RealProtocol>,storage:ProtocolStorage):{notes:RealProtocol;saved:boolean}{
  try{
    const records=protocolRecords(storage.getItem(realProtocolStorageKey(series)));
    const notes={...currentNotes(series,records),...changes};
    return {notes,saved:persistProtocol(series,notes,storage,records)};
  }catch{return {notes:{...local,...changes},saved:false};}
}

/** Normalize by magnitude first, including very small nonzero school values.
 * Axis padding must not flatten 10⁻¹⁹ C or produce giant tick labels. */
export function comparisonAxis(numbers:readonly number[]){
  const scale=numbers.reduce((max,n)=>Math.max(max,Math.abs(n)),0)||1;
  const normalized=numbers.map(n=>n/scale);
  const low=normalized.reduce((min,n)=>Math.min(min,n),normalized[0]??0);
  const high=normalized.reduce((max,n)=>Math.max(max,n),normalized[0]??0);
  const pad=low===high?.1:(high-low)*.12;
  const min=low-pad,max=high+pad,span=max-min;
  return {
    position:(n:number)=>(n/scale-min)/span,
    ticks:Array.from({length:4},(_,i)=>(min+span*i/3)*scale),
  };
}
export function formatComparisonNumber(value:number,significant=6){
  const magnitude=Math.abs(value);
  const scientific=magnitude>=100_000||(magnitude>0&&magnitude<.001);
  return value.toLocaleString('ru-RU',{useGrouping:false,maximumSignificantDigits:significant,notation:scientific?'scientific':'standard'});
}
export function relativeNotAvailable(reference:number){return reference===0?'не определено при нуле модели':'вне числового диапазона';}

export function comparisonCsv(series:ComparisonSeries,values:Record<string,string>,notes:RealProtocol=emptyRealProtocol()):string|null{
  // User notes may contain whitespace, multiline text, delimiters or formulas.
  // Keep numeric cells numeric but prevent formula injection from all text cells.
  const escape=(s:string)=>{const v=/^(?:\s*[=+\-@]|[\t\r\n])/.test(s)&&comparisonNumber(s)===null?"'"+s:s;return '"'+v.replaceAll('"','""')+'"'};
  const decimal=(n:number)=>String(n).replace('.',',');
  const records=series.points.flatMap(point=>{const pair=comparisonDifference(point.reference,values[point.key]??'');return pair?[[String(point.row),point.condition,series.context,series.label,decimal(point.reference),decimal(pair.real),decimal(pair.absolute),pair.relative===null?relativeNotAvailable(point.reference):decimal(pair.relative),'Введено пользователем (не проверено)',notes.apparatus.trim(),notes.resolution.trim(),notes.uncertainty.trim()]]:[]});
  return records.length?'\uFEFF'+[['Строка','Условия строки','Условия серии','Величина','Виртуальная модель','Реальный замер','Абсолютное расхождение','Расхождение от модели, %','Источник реального значения','Реальный прибор и условия (введено пользователем)','Цена деления или шаг прибора (указан пользователем)','Неопределённость (указана пользователем)'],...records].map(row=>row.map(escape).join(';')).join('\r\n'):null;
}
