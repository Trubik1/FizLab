import { useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { decodeDraft, draftKey, encodeDraft, type DraftSchema } from './savedLabStorage';

// Storage is optional: blocked cookies, private mode, quota and invalid legacy
// data must never stop the laboratory. Values are restored before the first
// simulation frame; only immutable, explicitly selected controls/observations
// belong here. No clocks, canvas buffers, pointers or ongoing runs are saved.
export function useSavedLabState<T>(labId:string,field:string, initial:T|(()=>T),schema:DraftSchema, restore?:(value:T)=>T):[T,Dispatch<SetStateAction<T>>] {
  const key=draftKey(labId,field);
  const schemaRef=useRef(schema);
  const [value,setValue]=useState<T>(()=>{
    try {const loaded=decodeDraft(window.localStorage.getItem(key),schema);if(loaded!==undefined)return restore ? restore(loaded as T) : loaded as T;}
    catch{/* storage is unavailable or draft invalid */}
    return typeof initial==='function'?(initial as ()=>T)():initial;
  });
  // useLayoutEffect persists the committed event (including batched setters)
  // before painting, rather than storing side effects inside state updaters.
  useLayoutEffect(()=>{
    try {const raw=encodeDraft(value,schemaRef.current);if(raw!==undefined && window.localStorage.getItem(key)!==raw)window.localStorage.setItem(key,raw);}
    catch{/* the current session continues even if storage is unavailable */}
  },[key,value]);
  return [value,setValue];
}

/** A remount for another geometry must never reuse the previous experiment's
 * observations. Keep one current context, not a growing cache of old attempts. */
export function useScopedSavedLabState<T>(labId:string,field:string,context:string,initial:T,schema:DraftSchema,restore?:(value:T)=>T):[T,Dispatch<SetStateAction<T>>] {
  const [saved,setSaved]=useSavedLabState(labId,field,{context,value:initial},{object:{context:'string',value:schema}},loaded=>loaded.context===context?{context,value:restore?restore(loaded.value):loaded.value}:{context,value:initial});
  const value=saved.context===context?saved.value:initial;
  return [value,next=>setSaved(previous=>({context,value:typeof next==='function'?(next as (old:T)=>T)(previous.context===context?previous.value:initial):next}))];
}
