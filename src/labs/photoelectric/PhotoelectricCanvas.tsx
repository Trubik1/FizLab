import React, { useEffect, useRef, useState } from 'react';
import type { PhotoelectricParams, PhotoelectricResult } from '../../physics/photoelectric';
import { electronPoints } from './photoelectronMotion';
import { buildWorkstation, drawSourceLens, photonPosition, ANODE, CATHODE, lampNose, View, type Vec } from './photoelectricScene';

interface PhotoelectricCanvasProps {
  params: PhotoelectricParams;
  result: PhotoelectricResult;
  timeScale: number;
  isPaused: boolean;
  showLabels: boolean;
}
function wavelengthColor(nm:number):readonly[number,number,number]{
  if(nm<380)return [132,95,208]; // UV shown in conventional false color.
  if(nm<440)return [100,89,218];
  if(nm<490)return [59,133,224];
  if(nm<510)return [47,166,182];
  if(nm<570)return [67,163,93];
  if(nm<590)return [231,199,53];
  if(nm<620)return [229,135,52];
  return [205,63,55];
}
function caption(res:PhotoelectricResult,params:PhotoelectricParams):string {
  if(params.intensityPct===0)return 'Источник выключен';
  if(!res.hasEmission)return 'Энергии фотона недостаточно';
  if(res.currentMa===0)return 'Фотоэмиссия есть, анодный ток равен нулю';
  return 'Фотоэмиссия: электроны достигают анода';
}
function marker(view:View,p:Vec,text:string,left:boolean){
  const a=view.project(p), c=view.ctx;
  const bx= Math.max(9, Math.min(view.w-9,a.x+(left?-21:21)));
  const by= Math.max(16,a.y-38);
  c.strokeStyle='#82949c';c.lineWidth=.8;
  c.beginPath();c.moveTo(a.x,a.y);c.lineTo(bx,by+7);c.stroke();
  c.fillStyle='#28414c';c.font='600 10px system-ui,sans-serif';c.textAlign=left?'right':'left';
  const width=c.measureText(text).width;
  const tx=left?Math.max(width+5,bx):Math.min(view.w-width-5,bx);
  c.fillText(text,tx,by);
}
export const PhotoelectricCanvas:React.FC<PhotoelectricCanvasProps> = ({params,result,timeScale,isPaused,showLabels})=>{
  const containerRef=useRef<HTMLDivElement>(null), canvasRef=useRef<HTMLCanvasElement>(null);
  const stateRef=useRef({params,result,timeScale,isPaused,showLabels,side:false,yaw:.22});
  const [side,setSide]=useState(false), [yaw,setYaw]=useState(.22);
  useEffect(()=>{stateRef.current={params,result,timeScale,isPaused,showLabels,side,yaw};},[params,result,timeScale,isPaused,showLabels,side,yaw]);
  const phase=useRef(0);
  useEffect(()=>{
    const el=containerRef.current,canvas=canvasRef.current,ctx=canvas?.getContext('2d');
    if(!el||!canvas||!ctx)return;
    const station=buildWorkstation();
    let width=0,height=0,request=0,last=performance.now();
    let view:View|null=null, viewKey='';
    const resize=()=>{
      if(el.clientWidth===0||el.clientHeight===0)return;
      width=el.clientWidth;height=el.clientHeight;
      const dpr=Math.min(window.devicePixelRatio||1,2);
      if(canvas.width!== Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){
        canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
      }
    };
    const ro=new ResizeObserver(resize);ro.observe(el);resize();
    const render=(now:number)=>{
      const dt=Math.max(0,Math.min(.033,(now-last)/1000));last=now;
      if(width&&height){
        const st=stateRef.current, p=st.params,r=st.result;
        if(!st.isPaused)phase.current=(phase.current+dt*.75*st.timeScale)%1;
        const color=wavelengthColor(p.wavelengthNm), light=`rgb(${color.join(',')})`;
        const bg=ctx.createLinearGradient(0,0,0,height);
        bg.addColorStop(0,'#dfe8ed');bg.addColorStop(.56,'#f5f8fa');bg.addColorStop(.75,'#e7eef1');bg.addColorStop(1,'#c3d1d8');
        ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);
        const key=`${width}|${height}|${st.side}|${st.yaw}`;
        if(!view||viewKey!==key){
          view=new View(ctx,width,height,st.side?0:st.yaw,st.side?.04:.25,Math.min((width-24)/5.02,(height-44)/3.95),height*.49);
          view.mesh(station);view.freezeStatic();viewKey=key;
        }
        const base=view.project([0,-1.61,0]),left=view.project([-2.32,-1.63,.10]),right=view.project([2.32,-1.63,.10]);
        const shadowWidth=Math.abs(right.x-left.x)*.57;
        ctx.fillStyle='rgba(47,73,86,.14)';ctx.beginPath();ctx.ellipse(base.x,base.y+9,shadowWidth,Math.max(8,view.scale*.18),0,0,Math.PI*2);ctx.fill();
        drawSourceLens(view,color,p.intensityPct);
        if(p.intensityPct>0){
          // Three subtle light rays ending on the coated inner cathode surface.
          for(const target of [CATHODE,[-1.143,.26,.16],[-1.143,-.18,-.18]] as Vec[]){
            view.segment(lampNose,target,`rgba(${color.join(',')},${.08+p.intensityPct*.0020})`,1);
          }
          const count=Math.max(1,Math.round(p.intensityPct*.075));
          for(let i=0;i<count;i++)view.bead(photonPosition(i,count,phase.current),.043,light,'#fff');
        }
        for(const e of electronPoints(p,r,phase.current))view.bead([e.x,e.y,e.z],.043,'#147c6c','#dafaed');
        view.panel(-.69,-.99,1.326,.84,.30,'ТОК, мА',r.currentMa.toFixed(2));
        view.panel(.25,-.99,1.326,.84,.30,'U, В',p.voltageV.toFixed(2));
        view.flush();
        if(st.showLabels){
          marker(view,[-1.15,.50,.12],'Катод',true);
          marker(view,[ANODE[0],.43,.08],'Анод',false);
          const msg=`λ ${p.wavelengthNm} нм${p.wavelengthNm<380?' · УФ':''}`;
          ctx.font='600 10px system-ui,sans-serif';ctx.textAlign='left';ctx.fillStyle='#375465';
          ctx.fillText(msg,Math.min(width-ctx.measureText(msg).width-8,width/2+view.scale*.40),20);
        }
      }
      request=requestAnimationFrame(render);
    };
    request=requestAnimationFrame(render);
    return ()=>{cancelAnimationFrame(request);ro.disconnect();};
  },[]);
  return (
    <div className="flex h-full flex-col bg-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
          <button type="button" aria-pressed={!side} onClick={()=>{setSide(false);setYaw(.22);}} className={`rounded-md border px-2.5 py-1.5 ${!side?'border-sky-700 bg-sky-50 text-sky-900':'border-slate-200'}`}>3D-стенд</button>
          <button type="button" aria-pressed={side} onClick={()=>setSide(true)} className={`rounded-md border px-2.5 py-1.5 ${side?'border-sky-700 bg-sky-50 text-sky-900':'border-slate-200'}`}>Вид сбоку</button>
          {!side&& <button type="button" onClick={()=>setYaw(y=>y>0?-.22:.22)} aria-label="Повернуть стенд" className="rounded-md border border-slate-200 px-2.5 py-1.5">↺</button>}
        </div>
        <span className={`text-xs font-semibold ${result.hasEmission?'text-emerald-800':'text-slate-600'}`}>{caption(result,params)}</span>
      </div>
      <div ref={containerRef} className="relative min-h-[335px] flex-1 w-full overflow-hidden sm:min-h-[390px]">
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" role="img" aria-label="Пространственный вакуумный фотоэлемент с катодом, сетчатым анодом, источником света, амперметром и вольтметром"/>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 px-3 pb-2 pt-1 text-[11px] text-slate-700">
        <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full" style={{backgroundColor:`rgb(${wavelengthColor(params.wavelengthNm).join(',')})`}} aria-hidden="true"/>Фотоны (цвет условный для УФ)</span>
        <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-emerald-700" aria-hidden="true"/>Электроны</span>
        <span>Траектории схематические; скорость визуализации замедлена.</span>
      </div>
    </div>
  );
};
