/** Versioned, bounded, per-field drafts. No requests and no account data. */
export const DRAFT_VERSION = 1;
const MAX_BYTES = 500_000;
export type DraftSchema = 'boolean' | 'number' | 'string' | 'null' |
  { const: string | number | boolean | null } | { number: [number, number]; integer?: boolean } |
  { anyOf: DraftSchema[] } | { array: DraftSchema } | { tuple: DraftSchema[] } |
  { object: Record<string, DraftSchema>; optional?: string[] } | { dictionary: DraftSchema };
const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (value: Record<string, unknown>, key: string) => Object.prototype.hasOwnProperty.call(value, key);
export function validDraft(value: unknown, schema: DraftSchema, depth = 0): boolean {
  if (depth > 12) return false;
  if (typeof schema === 'string') {
    if (schema === 'null') return value === null;
    if (schema === 'number') return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER;
    if (schema === 'string') return typeof value === 'string' && value.length <= 2048;
    return typeof value === 'boolean';
  }
  if ('const' in schema) return value === schema.const;
  if ('number' in schema) return typeof value === 'number' && Number.isFinite(value) && value >= schema.number[0] && value <= schema.number[1] && (!schema.integer || Number.isInteger(value));
  if ('anyOf' in schema) return schema.anyOf.some(s => validDraft(value, s, depth + 1));
  if ('tuple' in schema) return Array.isArray(value) && value.length === schema.tuple.length && schema.tuple.every((s,i)=>validDraft(value[i],s,depth+1));
  if ('array' in schema) return Array.isArray(value) && value.length <= 2500 && value.every(v => validDraft(v, schema.array, depth + 1));
  if (!isObject(value)) return false;
  if ('dictionary' in schema) return Object.keys(value).length <= 128 && Object.entries(value).every(([k,v])=>/^\d{1,3}$/.test(k) && validDraft(v,schema.dictionary,depth+1));
  return Object.keys(value).every(k=>own(schema.object,k)) && Object.entries(schema.object).every(([k,s]) => own(value,k) ? validDraft(value[k],s,depth+1) : schema.optional?.includes(k) === true);
}
export function draftKey(labId:string,field:string) { return `fizlab:draft:${DRAFT_VERSION}:${labId}:${field}`; }
export function decodeDraft(raw:string|null,schema:DraftSchema):unknown {
  if(!raw || raw.length > MAX_BYTES)return undefined;
  try {const value=JSON.parse(raw);return isObject(value) && value.version===DRAFT_VERSION && validDraft(value.data,schema) ? value.data : undefined;}
  catch {return undefined;}
}
export function encodeDraft(value:unknown,schema:DraftSchema):string|undefined {
  try {if(!validDraft(value,schema))return undefined; const raw=JSON.stringify({version:DRAFT_VERSION,data:value}); return raw.length<=MAX_BYTES?raw:undefined;}catch{return undefined;}
}

// A single status for the current browser session. Keep each failing field
// independently: saving an unrelated parameter must not hide a lost journal.
export type DraftStorageProblem='unavailable'|'unsaved';
const problems=new Map<string,DraftStorageProblem>();
const problemListeners=new Set<()=>void>();
let problemSnapshot:DraftStorageProblem|null=null;
export const getDraftStorageProblem=()=>problemSnapshot;
export const subscribeDraftStorageProblem=(listener:()=>void)=>{
  problemListeners.add(listener);return()=>{problemListeners.delete(listener);};
};
function reportStorageProblem(key:string,problem:DraftStorageProblem|null){
  if(problem)problems.set(key,problem);else problems.delete(key);
  const next=Array.from(problems.values()).includes('unsaved')?'unsaved':problems.size?'unavailable':null;
  if(next===problemSnapshot)return;
  problemSnapshot=next;
  // Initial storage reads can occur in React render. Defer the signal until
  // after render; useSyncExternalStore also checks for changes on subscribe.
  queueMicrotask(()=>{for(const listener of problemListeners)listener();});
}

/** One saved field with an immutable snapshot. The storage reader is lazy so
 * access denied (including an unavailable localStorage getter) is safe.
 *
 * Only an explicit setter writes. Mounting or reactivating a hidden React
 * Activity merely refreshes, never restores a stale in-memory draft over a
 * newer saved value. Functional edits use the newest available value; an
 * intentional direct assignment has last-edit-wins semantics for that field.
 */
export function createDraftField<T>(
  storage:()=>Pick<Storage,'getItem'|'setItem'>,
  key:string,
  initial:()=>T,
  schema:DraftSchema,
  restore?:(value:T)=>T,
) {
  let value=initial();
  let seen:string|null|undefined;
  let unsaved=false;
  // A local edit made without a trustworthy read may conflict with an
  // unseen durable journal. Keep both versions instead of guessing how to
  // replay arbitrary setters (which may generate record IDs or clear data).
  let unreadEdit=false;
  const listeners=new Set<()=>void>();
  const notify=()=>{ for(const listener of listeners)listener(); };
  const refresh=():boolean=>{
    try {
      const raw=storage().getItem(key);
      if(unreadEdit&&raw===encodeDraft(value,schema)){
        seen=raw;unreadEdit=false;unsaved=false;reportStorageProblem(key,null);return true;
      }
      if(unreadEdit&&raw!==seen&&!(seen===undefined&&raw===null)){
        // A still-open lab keeps its unsaved readings available for CSV/PDF.
        // Leave the independently saved bytes intact; a reload can reopen
        // them after the learner exports their unsaved readings.
        reportStorageProblem(key,'unsaved');return false;
      }
      if(raw===seen){unreadEdit=false;reportStorageProblem(key,unsaved?'unsaved':null);return true;}
      const previousRaw=seen;
      const decoded=decodeDraft(raw,schema);
      // A deliberate clear should return to defaults; invalid content never
      // replaces a good current draft. An inaccessible storage is separate.
      const current=decoded!==undefined?(restore?restore(decoded as T):decoded as T):raw===null&&previousRaw!==undefined?initial():value;
      // Do not mark the raw bytes as seen until a restore transform succeeds.
      seen=raw;unreadEdit=false;
      if(decoded!==undefined||raw===null&&previousRaw!==undefined)unsaved=false;
      reportStorageProblem(key,unsaved?'unsaved':null);
      if(!Object.is(current,value)){value=current;notify();}
      return true;
    } catch { reportStorageProblem(key,unsaved?'unsaved':'unavailable');return false; }
  };
  refresh();
  return {
    getSnapshot:()=>value,
    refresh,
    subscribe(listener:()=>void){listeners.add(listener);refresh();return()=>{listeners.delete(listener);};},
    set(next:T|((previous:T)=>T)){
      // Before editing, re-read persisted data even if the storage event
      // has not arrived (a background tab may just have recorded a value).
      // A brief read/restore failure must not turn a functional update
      // into a blind overwrite. Retry a read once before running the setter.
      const readable=refresh()||refresh();
      const updated=typeof next==='function'?(next as (old:T)=>T)(value):next;
      if(Object.is(updated,value)&&!unsaved)return;
      value=updated;
      if(!readable){unreadEdit=true;unsaved=true;reportStorageProblem(key,'unsaved');notify();return;}
      try {
        const raw=encodeDraft(value,schema);
        if(raw===undefined)throw new Error('Unsupported or oversized local draft');
        const local=storage();
        let latest;
        try{latest=local.getItem(key);}catch(error){unreadEdit=true;throw error;}
        // Detect a changed value between the preceding read and the write.
        // Storage has no cross-tab transaction, but a known conflict must
        // never be overwritten. Keep the local edit for export/recovery.
        if(latest!==raw&&latest!==seen){unreadEdit=true;throw new Error('Draft changed during edit');}
        if(latest!==raw)local.setItem(key,raw);
        // Verify persisted bytes, including environments where a storage shim
        // silently ignores writes. Keep previous seen on failure.
        try{if(local.getItem(key)!==raw)throw new Error('Draft write not persisted');}
        catch(error){unreadEdit=true;throw error;}
        seen=raw;
        unreadEdit=false;
        unsaved=false;
        reportStorageProblem(key,null);
      } catch {
        unsaved=true;
        reportStorageProblem(key,'unsaved');
      }
      notify();
    },
  };
}
