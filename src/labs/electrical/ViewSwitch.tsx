import React from 'react';
export const ViewSwitch:React.FC<{spatial:boolean;onChange:(spatial:boolean)=>void;hint?:string}> = ({spatial,onChange,hint='Фронтальная схема — для точного чтения приборов.'})=><div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-3 py-2">
  <div className="inline-flex gap-1 rounded-lg border border-slate-200 bg-white p-0.5" role="group" aria-label="Режим изображения">
    <button type="button" aria-pressed={spatial} onClick={()=>onChange(true)} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${spatial?'bg-sky-700 text-white':'text-slate-600'}`}>3D-стенд</button>
    <button type="button" aria-pressed={!spatial} onClick={()=>onChange(false)} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${!spatial?'bg-sky-700 text-white':'text-slate-600'}`}>Схема</button>
  </div>
  <span className="text-xs text-slate-600">{hint}</span>
</div>;
