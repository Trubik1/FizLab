import { stableReportHeaders } from './reportSchema.ts';
import { suggestedCalculation, suggestedConclusion, type LabReportSnapshot } from './labReport.ts';

export interface ReportDraft { name:string; calculation:string; conclusion:string }
interface StoredDraft { evidence:string; draft:ReportDraft; savedAt?:string }
export const legacyReportDraftKey=(s:LabReportSnapshot)=>'fizlab:report:1:'+s.meta.id+':'+s.mode;
// An edit is attached to these exact observations, not the lab's current
// live sensor values. Do not copy a conclusion to a different experiment.
export const reportEvidence=(s:LabReportSnapshot)=>JSON.stringify([s.tables.map(({rowIds:_rowIds,...table})=>({...table,headers:stableReportHeaders(s.meta.id,table.headers)})),s.readings,s.answers,s.goal,s.formula]);
// Use the full evidence as part of the key. Unlike a truncated hash this
// cannot collide with another set of observations. Reports are already
// bounded (see MAX_BYTES below); browser quota is handled without eviction.
export const reportDraftKey=(s:LabReportSnapshot)=>'fizlab:report:2:'+s.meta.id+':'+s.mode+':'+reportEvidence(s);
const MAX_BYTES=250_000;
const isDraft=(v:unknown):v is ReportDraft=>{
  if(!v||typeof v!=='object')return false;
  const d=v as Partial<ReportDraft>;
  return typeof d.name==='string'&&d.name.length<=100&&typeof d.calculation==='string'&&d.calculation.length<=3000&&typeof d.conclusion==='string'&&d.conclusion.length<=3000;
};
function parseStored(raw:string|null,evidence:string):ReportDraft|null {
  try {
    if(raw&&raw.length<=MAX_BYTES){
      const stored=JSON.parse(raw) as StoredDraft;
      if(stored?.evidence===evidence&&isDraft(stored.draft))return stored.draft;
    }
  } catch{/* optional browser storage */}
  return null;
}
const initialReportDraft=(s:LabReportSnapshot):ReportDraft=>({name:'',calculation:suggestedCalculation(s),conclusion:suggestedConclusion(s)});

/** Reading and failing to read are different: only a successful read showing
 * no current draft is evidence that another tab cleared it. Let read errors
 * propagate to the caller so an edit cannot blindly overwrite unread text. */
function readReportBase(s:LabReportSnapshot,storage:Pick<Storage,'getItem'>,lastGood?:ReportDraft):ReportDraft {
  const evidence=reportEvidence(s);
  const raw=storage.getItem(reportDraftKey(s));
  const current=parseStored(raw,evidence);
  if(current)return current; // includes a deliberately saved empty/reset draft
  const backup=parseStored(storage.getItem(legacyReportDraftKey(s)),evidence);
  if(backup)return backup;
  // Damaged primary bytes cannot invalidate a previously good session
  // snapshot. A genuinely absent primary, on the other hand, means default.
  return (raw!==null?lastGood:undefined)??initialReportDraft(s);
}
export function loadReportDraft(s:LabReportSnapshot,storage:Pick<Storage,'getItem'>):ReportDraft {
  try{return readReportBase(s,storage);}catch{return initialReportDraft(s);}
}
/** Storage events can arrive after a local keystroke. Re-read, retaining only
 * still-pending edits; never write merely because another tab notified us. */
export function refreshReportDraft(s:LabReportSnapshot,current:ReportDraft,pending:Partial<ReportDraft>,storage:Pick<Storage,'getItem'>):ReportDraft {
  try{return {...readReportBase(s,storage,current),...pending};}
  catch{return {...current,...pending};}
}
type WritableReportStorage=Pick<Storage,'getItem'|'setItem'>&Partial<Pick<Storage,'removeItem'>>;
export function saveReportDraft(s:LabReportSnapshot,draft:ReportDraft,storage:WritableReportStorage):boolean {
  try {
    if(!isDraft(draft))return false;
    const evidence=reportEvidence(s);
    const value=JSON.stringify({evidence,draft,savedAt:new Date().toISOString()});
    if(value.length>MAX_BYTES)return false;
    // Reset also writes a scoped default rather than removing the key:
    // otherwise a stale matching legacy draft could resurrect cleared text.
    const key=reportDraftKey(s),oldKey=legacyReportDraftKey(s);
    const oldRaw=storage.getItem(key)===null?storage.getItem(oldKey):null;
    storage.setItem(key,value);
    if(storage.getItem(key)!==value)return false;
    // Only after verified persistence, a matching v1 record may be retired.
    // Keep an unrelated legacy snapshot; it may be the only copy of a report.
    // Cleanup is optional and cannot turn a successfully saved v2 into failure.
    try {
      if(storage.removeItem&&oldRaw!==null&&parseStored(oldRaw,evidence)&&storage.getItem(oldKey)===oldRaw)storage.removeItem(oldKey);
    } catch{/* old record remains as backup */}
    return true;
  } catch{return false;}
}

/** Merge just this edit with current storage, retaining fields another tab
 * has changed for the same evidence. Failed local edits can be replayed as
 * pending changes; different snapshots never contribute fields. */
export function mergeReportDraft(s:LabReportSnapshot,local:ReportDraft,changes:Partial<ReportDraft>,storage:WritableReportStorage):{draft:ReportDraft;saved:boolean} {
  try{
    const draft={...readReportBase(s,storage,local),...changes};
    return {draft,saved:saveReportDraft(s,draft,storage)};
  }catch{return {draft:{...local,...changes},saved:false};}
}

export interface ArchivedReportText {
  key:string;
  savedAt:string|null;
  summary:string;
  draft:ReportDraft;
}

/** Recover text from other evidence in this lab and mode without mixing it
 * into the current report. Include the legacy slot, never other lab IDs;
 * validate the scoped key against its payload before exposing the text. */
export function archivedReportTexts(s:LabReportSnapshot,storage:Pick<Storage,'getItem'|'key'|'length'>):ArchivedReportText[] {
  const old=legacyReportDraftKey(s),prefix='fizlab:report:2:'+s.meta.id+':'+s.mode+':';
  const evidence=reportEvidence(s);
  const found=new Map<string,ArchivedReportText>();
  try{
    for(let i=0;i<storage.length;i++){
      const key=storage.key(i);
      if(!key||(key!==old&&!key.startsWith(prefix)))continue;
      const raw=storage.getItem(key);
      if(!raw||raw.length>MAX_BYTES)continue;
      try{
        const parsed=JSON.parse(raw) as StoredDraft;
        if(!parsed||typeof parsed.evidence!=='string'||parsed.evidence===evidence||!isDraft(parsed.draft))continue;
        if(key!==old&&key!==prefix+parsed.evidence)continue;
        if(!Object.values(parsed.draft).some(value=>value.trim()))continue;
        const [tables,readings,answers]=JSON.parse(parsed.evidence);
        if(!Array.isArray(tables)||!Array.isArray(readings)||!Array.isArray(answers))continue;
        const rows=tables.reduce((sum,t)=>sum+(Array.isArray(t?.rows)?t.rows.length:0),0);
        const conditions=tables.flatMap(t=>typeof t?.context==='string'?[t.context]:[]);
        const priorAnswers=answers.flatMap(a=>typeof a?.value==='string'?[a.value]:[]);
        const summary=[`Строк в таблицах: ${rows}; отдельных отсчётов: ${readings.length}.`,conditions.join('; '),priorAnswers.length?'Ответы: '+priorAnswers.join('; '):''].filter(Boolean).join(' ');
        const savedAt=typeof parsed.savedAt==='string'&&Number.isFinite(Date.parse(parsed.savedAt))?parsed.savedAt:null;
        // If both formats survive, prefer the evidence-specific save.
        if(key!==old||!found.has(parsed.evidence))found.set(parsed.evidence,{key,savedAt,summary,draft:parsed.draft});
      }catch{/* malformed old text is not a recoverable draft */}
    }
  }catch{/* unavailable storage can only return what has been read */}
  return [...found.values()].sort((a,b)=>(b.savedAt??'').localeCompare(a.savedAt??'')||a.key.localeCompare(b.key));
}
