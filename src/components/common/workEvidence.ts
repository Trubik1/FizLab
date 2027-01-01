import { recordedReportTable, specificReportReadings, type ReportReading, type ReportTable } from './labReport.ts';
import { stableReportHeaders } from './reportSchema.ts';

/** The check certifies the recorded observations, not just a coincidentally
 * equal constant. Ignore table title and row presentation order; keep the
 * actual row ids (where available), values, schema, and recorded conditions.
 * Chunk exact evidence to fit bounded string fields without hash collisions. */
export function workEvidence(labId:string,tables:readonly ReportTable[],readings:readonly ReportReading[]):string[] {
  if(!tables.some(t=>t.rows.length>0)&&!readings.length)return [];
  const journals=tables.filter(t=>t.rows.length>0).map(t=>JSON.stringify([
    stableReportHeaders(labId,t.headers),t.context??'',
    t.rows.map((row,i)=>JSON.stringify([t.rowIds?.[i]??null,row])).sort(),
  ])).sort();
  const observations=readings.map(r=>JSON.stringify(r.id?[r.label,r.value,r.id]:[r.label,r.value])).sort();
  const serialized=JSON.stringify([journals,observations]);
  const chunks:string[]=[];
  for(let i=0;i<serialized.length;i+=1000)chunks.push(serialized.slice(i,i+1000));
  return chunks;
}
export function sameWorkEvidence(a:string[]|undefined,b:string[]|null):boolean {
  return Boolean(a&&b&&a.length===b.length&&a.every((item,i)=>item===b[i]));
}
const tableSelector='table[data-report-table="recorded"]';
const notePattern=/^(?:Зафиксирована пара:|Измерено: ≈|Перекрываются:|Зафиксированный отсчёт этой случайной серии:)/;
export function readWorkEvidence(root:HTMLElement):string[] {
  const id=root.closest<HTMLElement>('[data-lab]')?.dataset.lab??'';
  const tables=[...root.querySelectorAll<HTMLTableElement>(tableSelector)].map(t=>recordedReportTable(t)).filter((t):t is ReportTable=>t!==null);
  return workEvidence(id,tables,specificReportReadings(root,id,'labwork'));
}
// Live sensor text and animation changes are deliberately ignored. Only
// changes in explicitly recorded table rows, journal context, and the small
// set of standalone recorded notes require another evidence read.
export const hasStandaloneEvidence=(labId:string)=>['humidity','spectra','eclipses','radioactive-decay'].includes(labId);
export function workEvidenceChanged(records:MutationRecord[],standalone=false):boolean {
  const element=(node:Node):Element|null=>node instanceof Element?node:node.parentElement;
  const note=(node:Node):boolean=>{
    const el=element(node);
    return Boolean(el?.matches('p, span')&&notePattern.test((el.textContent??'').trim()));
  };
  return records.some(record=>{
    if(element(record.target)?.closest(tableSelector))return true;
    if(standalone&&(note(record.target)||(record.oldValue&&notePattern.test(record.oldValue.trim()))))return true;
    return [...record.addedNodes,...record.removedNodes].some(node=> {
      const el=element(node);
      if(!el)return false;
      return Boolean((standalone&&note(node))||(node.nodeType===Node.ELEMENT_NODE&&(el.matches(tableSelector)||el.querySelector(tableSelector)||(standalone&&[...el.querySelectorAll('p,span')].some(note)))));
    });
  });
}
