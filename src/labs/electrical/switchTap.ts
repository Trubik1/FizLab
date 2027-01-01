// Switches share a scrollable canvas with the rest of the bench.
// Commit on release only; a returning drag, a second finger or a native pan is not a tap.
type Contact = {pointerId:number; clientX:number; clientY:number};
export function switchTapGesture(){
  let start:Contact | null = null;
  const cancel=()=>{start=null;};
  const moved=(p:Contact)=>start!==null && Math.hypot(p.clientX-start.clientX,p.clientY-start.clientY)>8;
  return {
    down(p:Contact & {button:number;isPrimary:boolean},onSwitch:boolean){
      start=p.isPrimary&&p.button===0&&onSwitch?{pointerId:p.pointerId,clientX:p.clientX,clientY:p.clientY}:null;
    },
    move(p:Contact){if(start?.pointerId===p.pointerId && moved(p))cancel();},
    up(p:Contact,onSwitch:boolean){
      if(start?.pointerId!==p.pointerId)return false;
      const tap=onSwitch&&!moved(p);cancel();return tap;
    },
    cancel
  };
}
