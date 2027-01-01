import {useState} from 'react';

/** Decimal control that keeps a partial entry editable. The model only sees
 * values inside the instrument scale; Enter or leaving the field commits a
 * value on the same grid as the paired slider. */
export function OrbitNumberField({label,value,min,max,step,disabled,onChange}:{
  label:string;value:number;min:number;max:number;step:number;disabled?:boolean;onChange:(value:number)=>void;
}){
  const [draft,setDraft]=useState<string|null>(null);
  const normalized=(n:number)=>Number(Math.max(min,Math.min(max,min+Math.round((n-min)/step)*step)).toFixed(6));
  const commit=()=>{
    if(draft!==null&&draft.trim()&&Number.isFinite(Number(draft)))onChange(normalized(Number(draft)));
    setDraft(null);
  };
  return <input aria-label={label} type="number" min={min} max={max} step={step} value={draft??value} disabled={disabled}
    onChange={e=>{
      setDraft(e.target.value);
      const n=e.target.valueAsNumber;
      if(Number.isFinite(n)&&n>=min&&n<=max&&!e.target.validity.stepMismatch)onChange(normalized(n));
    }}
    onBlur={commit} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}
    className="font-mono-tech w-24 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-right font-bold text-sky-700" />;
}
