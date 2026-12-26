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
