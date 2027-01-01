import { useLayoutEffect, useState } from 'react';
import { switchTapGesture } from './switchTap';

/** A contact belongs to the apparatus state where it began. Resetting,
 * switching work/view, changing parameters or hiding the laboratory must
 * invalidate it before a delayed release can toggle the new apparatus. */
export function useSwitchTapGesture(interactionKey:string) {
  const [gesture]=useState(switchTapGesture);
  useLayoutEffect(()=>{
    gesture.cancel();
    document.addEventListener('visibilitychange',gesture.cancel);
    window.addEventListener('pagehide',gesture.cancel);
    return ()=>{
      document.removeEventListener('visibilitychange',gesture.cancel);
      window.removeEventListener('pagehide',gesture.cancel);
      gesture.cancel();
    };
  },[gesture,interactionKey]);
  return gesture;
}
