import { suggestedCalculation, suggestedConclusion, type LabReportSnapshot } from './labReport.ts';

export interface ReportDraft { name:string; calculation:string; conclusion:string }
interface StoredDraft { evidence:string; draft:ReportDraft }
const keyFor=(s:LabReportSnapshot)=>'fizlab:report:1:'+s.meta.id+':'+s.mode;
// An edit is attached to these exact observations, not the lab's current
// live sensor values. Do not copy a conclusion to a different experiment.
export const reportEvidence=(s:LabReportSnapshot)=>JSON.stringify([s.tables,s.readings,s.answers,s.goal,s.formula]);
const isDraft=(v:unknown):v is ReportDraft=>{
  if(!v||typeof v!=='object')return false;
  const d=v as Partial<ReportDraft>;
  return typeof d.name==='string'&&d.name.length<=100&&typeof d.calculation==='string'&&d.calculation.length<=3000&&typeof d.conclusion==='string'&&d.conclusion.length<=3000;
};
/** Only a draft with this exact evidence is eligible for merging. */
function storedReportDraft(s:LabReportSnapshot,storage:Pick<Storage,'getItem'>):ReportDraft|null {
  try {
    const raw=storage.getItem(keyFor(s));
    if(raw&&raw.length<=250000){
      const stored=JSON.parse(raw) as StoredDraft;
      if(stored?.evidence===reportEvidence(s)&&isDraft(stored.draft))return stored.draft;
    }
  } catch{/* optional browser storage */}
  return null;
}
export function loadReportDraft(s:LabReportSnapshot,storage:Pick<Storage,'getItem'>):ReportDraft {
  return storedReportDraft(s,storage)??{name:'',calculation:suggestedCalculation(s),conclusion:suggestedConclusion(s)};
}
export function saveReportDraft(s:LabReportSnapshot,draft:ReportDraft,storage:Pick<Storage,'setItem'>):boolean {
  try {
    if(!isDraft(draft))return false;
    const value=JSON.stringify({evidence:reportEvidence(s),draft});
    if(value.length>250000)return false;
    storage.setItem(keyFor(s),value);return true;
  } catch{return false;}
}

/** Merge just this edit with current storage, retaining fields another tab
 * has changed for the same evidence. Failed local edits can be replayed as
 * pending changes; different snapshots never contribute fields. */
export function mergeReportDraft(s:LabReportSnapshot,local:ReportDraft,changes:Partial<ReportDraft>,storage:Pick<Storage,'getItem'|'setItem'>):{draft:ReportDraft;saved:boolean} {
  const draft={...(storedReportDraft(s,storage)??local),...changes};
  return {draft,saved:saveReportDraft(s,draft,storage)};
}
