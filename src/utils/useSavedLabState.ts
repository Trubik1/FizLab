import { useLayoutEffect, useRef, useState, useSyncExternalStore, type Dispatch, type SetStateAction } from 'react';
import { createDraftField, draftKey, type DraftSchema } from './savedLabStorage';

// Storage is optional: blocked cookies, private mode, quota and invalid legacy
// data must never stop the laboratory. Values are restored before the first
// simulation frame; only immutable, explicitly selected controls/observations
// belong here. No clocks, canvas buffers, pointers or ongoing runs are saved.
export function useSavedLabState<T>(labId:string,field:string, initial:T|(()=>T),schema:DraftSchema, restore?:(value:T)=>T):[T,Dispatch<SetStateAction<T>>] {
  const key=draftKey(labId,field);
  const [store]=useState(()=>{
    const draft=createDraftField<T>(()=>window.localStorage,key,typeof initial==='function'?initial as ()=>T:()=>initial,schema,restore);
    const subscribe=(listener:()=>void)=>{
      const onStorage=(event:StorageEvent)=>{if(event.key===key||event.key===null)draft.refresh();};
      const off=draft.subscribe(listener);
      window.addEventListener('storage',onStorage);
      window.addEventListener('pageshow',draft.refresh);
      // React Activity disconnects subscriptions while hidden. Re-subscribing
      // refreshes from storage, but never persists an old snapshot.
      return()=>{off();window.removeEventListener('storage',onStorage);window.removeEventListener('pageshow',draft.refresh);};
    };
    return {...draft,subscribe};
  });
  const value=useSyncExternalStore(store.subscribe,store.getSnapshot,store.getSnapshot);
  return [value,store.set];
}

/** A remount for another geometry must never reuse the previous experiment's
 * observations. Keep one current context, not a growing cache of old attempts. */
export function useScopedSavedLabState<T>(labId:string,field:string,context:string,initial:T,schema:DraftSchema,restore?:(value:T)=>T):[T,Dispatch<SetStateAction<T>>] {
  const [saved,setSaved]=useSavedLabState(labId,field,{context,value:initial},{object:{context:'string',value:schema}},loaded=>loaded.context===context?{context,value:restore?restore(loaded.value):loaded.value}:loaded);
  const initialized=useRef(false);
  useLayoutEffect(()=>{
    // This is a new geometry (including when navigating back to a formerly
    // used geometry), not an Activity reactivation. Invalidate the previous
    // context even if the learner has not yet made another observation.
    if(!initialized.current){
      initialized.current=true;
      if(saved.context!==context)setSaved(old=>old.context===context?old:{context,value:initial});
    }
  },[context,initial,saved.context,setSaved]);
  const value=saved.context===context?saved.value:initial;
  return [value,next=>setSaved(previous=>({context,value:typeof next==='function'?(next as (old:T)=>T)(previous.context===context?previous.value:initial):next}))];
}
