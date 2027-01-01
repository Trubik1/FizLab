import { useState } from 'react';
import { readInstrumentNumber, type InstrumentScale } from './instrumentNumber';

interface Props extends InstrumentScale {
  label:string;
  value:number;
  disabled?:boolean;
  className?:string;
  onCommit:(next:number)=>void;
}

/** A text input with spinbutton semantics allows a Russian decimal comma on
 * every keyboard/browser. Partial edits never alter the running experiment. */
export function InstrumentNumber({label,value,disabled,className,min,max,step,onCommit}:Props){
  const [draft,setDraft]=useState<{text:string;base:number}|null>(null);
  const raw=draft?.base===value?draft.text:String(value);
  const scale={min,max,step};
  const commit=()=>{
    if(draft?.base===value){
      const next=readInstrumentNumber(draft.text,scale);
      if(next!==null&&next!==value)onCommit(next);
    }
    setDraft(null);
  };
  return <input type="text" role="spinbutton" inputMode={step>=1?'numeric':'decimal'}
    aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
    aria-invalid={draft!==null&&raw.trim()!==''&&readInstrumentNumber(raw,scale)===null}
    title={`Допустимо: ${min}–${max}, шаг ${step}. Введите число и нажмите Enter; Esc отменяет ввод.`}
    disabled={disabled} enterKeyHint="done" value={raw}
    onChange={e=>setDraft({text:e.currentTarget.value,base:value})} onBlur={commit}
    onKeyDown={e=>{
      if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}
      else if(e.key==='Escape'){e.preventDefault();setDraft(null);}
      else if(e.key==='ArrowUp'||e.key==='ArrowDown'){
        e.preventDefault();
        const current=readInstrumentNumber(raw,scale)??value;
        const next=readInstrumentNumber(String(current+(e.key==='ArrowUp'?step:-step)),scale);
        if(next!==null&&next!==value)onCommit(next);
        setDraft(null);
      }
    }}
    className={className??'font-mono-tech w-24 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-right font-bold text-sky-700'}/>;
}
