import React from 'react';
import { Box, Compass, RotateCcw } from 'lucide-react';
import type { Camera } from './planetarium';

interface Props { camera:Camera; setCamera:(value:Camera)=>void; defaults:Camera; topLabel:string; }
export const PlanetariumCameraControls:React.FC<Props>=({camera,setCamera,defaults,topLabel})=>{
 return <div className="border-t border-slate-600/60 bg-[#152736] px-3 py-2.5 text-slate-200 sm:px-4">
   <div className="flex flex-wrap items-center gap-1.5">
     <span className="mr-auto flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-400"><Compass size={13}/> Камера</span>
     <button type="button" aria-pressed={!camera.top} onClick={()=>setCamera({...camera,top:false})} className={`inline-flex min-h-8 items-center gap-1 rounded-md px-2.5 text-xs font-bold ${!camera.top?'bg-slate-100 text-slate-950':'bg-slate-700 text-slate-100'}`}><Box size={13}/> 3D-вид</button>
     <button type="button" aria-pressed={camera.top} onClick={()=>setCamera({...camera,top:true})} className={`min-h-8 rounded-md px-2.5 text-xs font-bold ${camera.top?'bg-slate-100 text-slate-950':'bg-slate-700 text-slate-100'}`}>{topLabel}</button>
     <button type="button" aria-label="Сбросить камеру" onClick={()=>setCamera({...defaults})} className="rounded-md bg-slate-700 p-2 text-slate-100"><RotateCcw size={14}/></button>
   </div>
   {!camera.top&&<div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
     <label className="grid gap-1 text-[11px] font-semibold"><span className="flex justify-between gap-1">Высота <span className="font-mono">{camera.elevation}°</span></span><input aria-label="Высота камеры" type="range" min="18" max="85" step="1" value={camera.elevation} onChange={e=>setCamera({...camera,elevation:Number(e.target.value)})} className="w-full accent-sky-300"/></label>
     <label className="grid gap-1 text-[11px] font-semibold"><span className="flex justify-between gap-1">Поворот <span className="font-mono">{camera.yaw}°</span></span><input aria-label="Поворот камеры" type="range" min="-180" max="180" step="1" value={camera.yaw} onChange={e=>setCamera({...camera,yaw:Number(e.target.value)})} className="w-full accent-sky-300"/></label>
     <label className="col-span-2 grid gap-1 text-[11px] font-semibold sm:col-span-1"><span className="flex justify-between gap-1">Масштаб <span className="font-mono">{Math.round(camera.zoom*100)}%</span></span><input aria-label="Масштаб камеры" type="range" min=".8" max="1.35" step=".05" value={camera.zoom} onChange={e=>setCamera({...camera,zoom:Number(e.target.value)})} className="w-full accent-sky-300"/></label>
   </div>}
   <p className="mt-1.5 text-[10px] text-slate-300">Камера меняет только ракурс, не параметры физической модели.</p>
 </div>;
};
