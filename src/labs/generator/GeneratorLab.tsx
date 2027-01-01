import { MeasurementTable } from '../../components/common/MeasurementTable';
import { useSavedLabState } from '../../utils/useSavedLabState';
import { generator as draftSchemas } from '../../utils/generatedDraftSchemas';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { generatorRecordSchema, recordGeneratorPeak, type GeneratorRecord } from './observations';
import { Activity, Plus, RotateCw, Trash2, X } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { advanceGeneratorAngle, evaluateGeneratorAtAngle, generatorAcquisitionKey, type GeneratorParams } from '../../physics/generator';
import { observedGeneratorPeak } from '../../physics/electrothermoMeasurements';
import { labAudio } from '../../utils/sound';
import { drawGenerator3D, type GeneratorCache } from '../electrical/scene3d';
import { ViewSwitch } from '../electrical/ViewSwitch';
import { bench, casing, fastener, groundedShadow, path, poly, roundBox, shade, terminal, text, wire } from '../electrical/bench';
import type { LabMode, LabPreset } from '../types';

const NOMINAL: GeneratorParams={turns:100, magneticFieldT:.2, areaCm2:100, frequencyHz:2, resistanceOhm:10, direction:1};
const GEN_PRESETS: LabPreset[]=[
  {id:'nominal',label:'Генератор 2 Гц',description:'N=100, B=0,2 Тл, S=100 см², f=2 Гц, R=10 Ом'},
  {id:'reverse',label:'Реверс вращения',description:'Вращение меняет направление без скачка положения рамки'},
];
type Sample={time:number,emf:number};
interface SliderProps {label:string; min:number; max:number; step:number; value:number; onChange:(value:number)=>void; unit?:string; decimals?:number; disabled?:boolean;}
const Slider: React.FC<SliderProps>=({label,min,max,step,value,onChange,unit='',decimals=0,disabled=false})=><div>
  <label className="mb-1 flex justify-between gap-2 font-semibold">
    <span>{label}{unit?' ('+unit+')':''}</span>
    <span className="font-mono-tech text-sky-700">{value.toFixed(decimals)} {unit}</span>
  </label>
  <input type="range" aria-label={label+(unit?', '+unit:'')} disabled={disabled} min={min} max={max} step={step} value={value} onChange={e=>onChange(Number(e.target.value))} className="w-full accent-sky-600"/>
</div>;

export const GeneratorLab: React.FC = () => {
  const [mode,setMode]=useSavedLabState<LabMode>('generator','mode','free',draftSchemas.mode);
  const [spatial,setSpatial]=useState(true);
  const [freeParams,setFreeParams]=useSavedLabState<GeneratorParams>('generator','freeParams',NOMINAL,draftSchemas.freeParams);
  const [labParams,setLabParams]=useSavedLabState<GeneratorParams>('generator','labParams',NOMINAL,draftSchemas.labParams);
  // The guided experiment varies only frequency; keep its constants identical to its journal.
  const fixedLab=React.useMemo(()=>({...NOMINAL,frequencyHz:labParams.frequencyHz}),[labParams.frequencyHz]);
  const params=mode==='free'?freeParams:fixedLab;
  const setParams=mode==='free'?setFreeParams:setLabParams;
  const updateParam=(patch:Partial<GeneratorParams>)=>setParams(prev=>({...prev,...patch}));
  const [showVectors,setShowVectors]=useState(true);
  const [timeScale,setTimeScale]=useState(.5);
  const [isPaused,setIsPaused]=useState(false);
  const [records,setRecords]=useSavedLabState<GeneratorRecord[]>('generator','records',[],generatorRecordSchema);
  const one=records.find(r=>r.frequency===1),two=records.find(r=>r.frequency===2);
  const measuredRatio=one&&two&&one.amplitude>0?two.amplitude/one.amplitude:null;
  const [resetId,setResetId]=useState(0);
  const runKey=generatorAcquisitionKey(mode,params.frequencyHz,resetId);
  const [snapshot,setSnapshot]=useState(()=>({instant:evaluateGeneratorAtAngle(params,0),samples:[] as Sample[],runKey}));
  const current=useRef({params,timeScale,isPaused,showVectors,runKey,spatial});
  useLayoutEffect(()=>{current.current={params,timeScale,isPaused,showVectors,runKey,spatial};},[params,timeScale,isPaused,showVectors,runKey,spatial]);
  const containerRef=useRef<HTMLDivElement>(null), canvasRef=useRef<HTMLCanvasElement>(null);
  const angle=useRef(0), time=useRef(0);
  const sampleRef=useRef<Sample[]>([]);
  const simSampleNext=useRef(0);
  const sampledRun=useRef<string|null>(null);

  useEffect(()=>{
    const container=containerRef.current,canvas=canvasRef.current;
    if(!container||!canvas)return;
    const ctx=canvas.getContext('2d');
    if(!ctx)return;
    let width=1,height=1;
    const resize=()=>{
      width=Math.max(1,Math.floor(container.clientWidth));height=Math.max(1,Math.floor(container.clientHeight));
      const dpr=Math.min(window.devicePixelRatio||1,2);
      canvas.width=Math.floor(width*dpr);canvas.height=Math.floor(height*dpr);
      canvas.style.width=width+'px';canvas.style.height=height+'px';ctx.setTransform(dpr,0,0,dpr,0,0);
    };
    resize();
    const ro=new ResizeObserver(resize);ro.observe(container);
    let raf=0,last=performance.now(),lastTel=-1000;
    let cached3D:GeneratorCache|null=null;
    const wrap=(x:number)=>((x+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;
    const draw=(now:number)=>{
      const state=current.current,p=state.params;
      // Retain the identity across an Activity hide/show. A fresh effect
      // must not accidentally adopt samples from an earlier setting.
      if(sampledRun.current!==state.runKey){
        sampledRun.current=state.runKey;angle.current=0;time.current=0;sampleRef.current=[];simSampleNext.current=0;
        last=now;lastTel=-1000;
      }
      const dt=Math.min(.05,Math.max(0,(now-last)/1000))*state.timeScale;last=now;
      if(!state.isPaused){
        const oldTime=time.current,oldAngle=angle.current;
        time.current+=dt;angle.current=advanceGeneratorAngle(oldAngle,p,dt);
        // Uniform simulation-time samples, independent of RAF rate and chosen playback speed.
        while(simSampleNext.current<=time.current+1e-9){
          const t=simSampleNext.current;
          sampleRef.current.push({time:t,emf:evaluateGeneratorAtAngle(p,advanceGeneratorAngle(oldAngle,p,Math.max(0,t-oldTime))).emfV});
          simSampleNext.current+=.01;
        }
        const first=sampleRef.current.findIndex(s=>s.time>=time.current-3);
        if(first>0)sampleRef.current.splice(0,first);
      }
      const i=evaluateGeneratorAtAngle(p,angle.current);
      if(now-lastTel>=50){
        lastTel=now;
        // Capture the data and its identity together before scheduling React.
        const samples=[...sampleRef.current],sampleRun=state.runKey;
        setSnapshot(prev=>{
          const same=prev.runKey===sampleRun && state.isPaused && prev.instant.angleRad===i.angleRad && prev.instant.emfV===i.emfV
            && prev.instant.peakEmfV===i.peakEmfV && prev.instant.periodS===i.periodS && prev.instant.rmsCurrentA===i.rmsCurrentA && prev.instant.fluxMwb===i.fluxMwb
            && prev.samples.length===samples.length && prev.samples.at(-1)?.time===samples.at(-1)?.time;
          return same?prev:{instant:i,samples,runKey:sampleRun};
        });
      }

      if(state.spatial){
        cached3D=drawGenerator3D(ctx,width,height,p,i,state.showVectors,cached3D);
        raf=requestAnimationFrame(draw);return;
      }
      bench(ctx,width,height,height*.68);
      const stageW=Math.min(width-18,580),cx=width/2,left=cx-stageW/2;
      const cy=height*.43, wide=Math.min(1,Math.max(0,(stageW-260)/300));
      const magW=43+42*wide,magH=Math.min(height*.36,145);
      const margin=8+15*wide,magLeft=left+margin,magRight=left+stageW-margin-magW;
      const poleL=magLeft+magW,poleR=magRight;
      // Linear dimensions follow sqrt(S); reserve room for the largest frame.
      const sideScale=Math.sqrt(p.areaCm2/200);
      const frameHalf=Math.max(16,Math.min(115,(poleR-poleL)/2-11))*sideScale,frameH=magH*.82*sideScale;
      const depth=5+7*wide;
      const baseY=height-12,baseH=15;
      groundedShadow(ctx,cx,baseY-2,stageW/2,12,.31);
      casing(ctx,left+5,baseY-baseH,stageW-10,baseH,true);
      for(const x of [left+16,left+stageW-16])fastener(ctx,x,baseY-7,3.3);

      // An oscilloscope-style LCD reads exactly the live model values.
      const panelW=Math.min(240,stageW-8),panelH=42,panelY=7;
      casing(ctx,cx-panelW/2,panelY,panelW,panelH);
      text(ctx,'МГНОВЕННЫЕ ПОКАЗАНИЯ',cx,panelY+12,{size:9,color:'#d9e8ed',weight:700,maxWidth:panelW-20});
      roundBox(ctx,cx-panelW/2+7,panelY+16,panelW-14,panelH-22,3,shade(ctx,0,panelY+16,0,panelY+panelH,[[0,'#c6d9d9'],[.5,'#e8f1ef'],[1,'#a4bec0']]),'#597b84',.8);
      text(ctx,`ℰ(t) = ${i.emfV.toFixed(2)} В  •  I(t) = ${i.currentA.toFixed(2)} А`,cx,panelY+30,{size:12,mono:true,color:'#1d3d45',weight:700,maxWidth:panelW-21});
      text(ctx,`θ = ${(wrap(i.angleRad)*180/Math.PI).toFixed(0)}°  ·  ${p.frequencyHz===0?'стоп':p.direction>0?'↻ вращение':'↺ вращение'}`,cx,64,{size:10.5,color:'#385362',weight:700,maxWidth:stageW});

      // Cast magnet yoke in the background, with separately shaded pole shoes.
      const rearX=magLeft+magW*.31,rearW=magRight+magW*.69-rearX;
      const rearTop=cy+magH*.36,rearH=30+7*wide;
      roundBox(ctx,rearX,rearTop,rearW,rearH,8,shade(ctx,0,rearTop,0,rearTop+rearH,[[0,'#859ba5'],[.42,'#596e79'],[.76,'#465b67'],[1,'#304650']]),'#536b75',1);
      path(ctx,[[rearX+8,rearTop+2],[rearX+rearW-8,rearTop+2]],'rgba(241,248,250,.5)',1.5);
      for(const x of [magLeft+magW/2,magRight+magW/2]){
        roundBox(ctx,x-14,cy+magH*.40,28,baseY-baseH-(cy+magH*.40),5,shade(ctx,x-14,0,x+14,0,[[0,'#657e8a'],[.28,'#acbcc4'],[.56,'#dde5e7'],[1,'#627986']]),'#647b86',.8);
        casing(ctx,x-22,baseY-baseH-7,44,10,true);
      }
      const pole=(x:number,name:string,red:boolean)=>{
        const y=cy-magH/2,h=magH,w=magW;
        const face=red?shade(ctx,x,y,x+w,y+h,[[0,'#cf9188'],[.2,'#b86e63'],[.75,'#a45348'],[1,'#7b423e']]):shade(ctx,x,y,x+w,y+h,[[0,'#8faebd'],[.26,'#6894ab'],[.73,'#4f7f99'],[1,'#3a5b71']]);
        const edge=red?'#a05c52':'#53788c',topColor=red?'#d7a099':'#a2bdca';
        poly(ctx,[[x,y],[x+depth,y-depth],[x+w+depth,y-depth],[x+w,y]],topColor,edge);
        const edgePts:[number,number][]=[[x+w,y],[x+w+depth,y-depth],[x+w+depth,y+h-depth],[x+w,y+h]];
        poly(ctx,edgePts,red?'#83463f':'#3c5f75',edge);
        roundBox(ctx,x,y,w,h,5,face,edge,1.1);
        roundBox(ctx,x+3,y+3,w-6,h-6,4,'rgba(235,247,251,.07)','rgba(239,247,248,.35)',.8);
        text(ctx,name,x+w/2,y+h*.58,{size:wide>.5?25:21,color:'#f8fafa',weight:800});
        fastener(ctx,x+7,y+h-8,2.8);fastener(ctx,x+w-7,y+h-8,2.8);
      };
      pole(magLeft,'N',true);pole(magRight,'S',false);

      const arrow=(x:number,y:number,x2:number,y2:number,color:string,w=1.5)=>{
        path(ctx,[[x,y],[x2,y2]],color,w);
        const a=Math.atan2(y2-y,x2-x),len=6;
        poly(ctx,[[x2,y2],[x2-len*Math.cos(a-.45),y2-len*Math.sin(a-.45)],[x2-len*Math.cos(a+.45),y2-len*Math.sin(a+.45)]],color);
      };
      if(state.showVectors){
        const lines=2+Math.min(3,Math.round(p.magneticFieldT*5));
        for(let j=0;j<lines;j++){const y=cy+magH*.62*(j/(lines-1)-.5);arrow(poleL+depth+4,y,poleR-4,y,'#74929e',1.1);}
        text(ctx,'B',poleL+depth+12,cy-magH*.43,{size:10,color:'#557581',weight:700});
      }

      // Rotor shaft and insulation. Projection of the coil onto the front view:
      // θ=0 gives a narrow edge-on coil, θ=90° the full frame. The copper
      // corner mark stays attached to the same end while rotation reverses.
      const shaftTop=cy-frameH*.83,shaftBot=cy+frameH*.74;
      roundBox(ctx,cx-4,shaftTop,8,shaftBot-shaftTop+17,3,shade(ctx,cx-4,0,cx+4,0,[[0,'#748b97'],[.33,'#e4edf0'],[.57,'#b4c7cf'],[1,'#546a76']]),'#687d89',.8);
      casing(ctx,cx-11,shaftTop-5,22,9,true);
      const projected=Math.sin(i.angleRad)*frameHalf;
      const perspective=Math.cos(i.angleRad)*(7+5*wide);
      const corners=(off:number):[number,number][]=>[
        [cx-projected-off*.3,cy-frameH/2-perspective-off],
        [cx+projected+off*.3,cy-frameH/2+perspective-off],
        [cx+projected+off*.3,cy+frameH/2+perspective+off],
        [cx-projected-off*.3,cy+frameH/2-perspective+off],
      ];
      // The lower edge has a real break: the two ends of the winding feed
      // separate insulated slip rings. They do not form a shorted copper loop.
      const leadEnds=(off:number):[[number,number],[number,number]]=>[
        [cx-projected*.08-off*.12,cy+frameH/2-perspective*.08+off],
        [cx+projected*.08+off*.12,cy+frameH/2+perspective*.08+off],
      ];
      const winding=(off:number):[number,number][]=>{
        const c=corners(off),[start,end]=leadEnds(off);
        return [start,c[3],c[0],c[1],c[2],end];
      };
      poly(ctx,corners(1),shade(ctx,cx-frameHalf,cy-frameH/2,cx+frameHalf,cy+frameH/2,[[0,'rgba(226,240,242,.38)'],[.42,'rgba(243,249,249,.20)'],[1,'rgba(188,210,217,.37)']]),'#8399a1');
      path(ctx,winding(2),'#624739',7);
      path(ctx,winding(2),'#b77b46',5.5);
      path(ctx,winding(1),'#e1b482',1.6);
      const visibleTurns=Math.max(2,Math.min(5,Math.round(p.turns/45)+2));
      for(let k=0;k<visibleTurns;k++)path(ctx,winding(4+k*1.15),'#a5683d',1.15);
      terminal(ctx,cx+projected,cy-frameH/2+perspective,3.4,'#55483b');
      if(state.showVectors){
        const nlen=Math.min(frameHalf,43),nx=cx+Math.cos(i.angleRad)*nlen,ny=cy-Math.sin(i.angleRad)*12;
        arrow(cx,cy,nx,ny,'#2a805e',2);
        text(ctx,'n',nx+Math.sign(nx-cx||1)*8,ny-4,{size:10,color:'#27694f',weight:700});
      }

      // Two stacked slip rings, each contacted by a separate stationary brush.
      // The insulated shaft is visible between them and both load leads are drawn.
      const ringY=cy+frameH*.71;
      const [leadA,leadB]=leadEnds(2);
      path(ctx,[leadA,[cx-3,ringY-7],[cx-3,ringY]],'#a66e43',1.8);
      path(ctx,[leadB,[cx+3,ringY-7],[cx+3,ringY+13]],'#80563a',1.8);
      for(let k=0;k<2;k++){
        const y=ringY+k*13;
        roundBox(ctx,cx-12,y-3,24,8,3,shade(ctx,cx-12,y,cx+12,y,[[0,'#77522f'],[.27,'#dab580'],[.55,'#f1d4a2'],[1,'#9a7041']]),'#826039',1);
        const side=k===0?-1:1,x=cx+side*15;
        casing(ctx,x-5,y-3.5,10,8);
        terminal(ctx,x+side*4,y,2.6,'#9db7bf');
      }
      if(width>650){
        const labelX=cx+52,labelY=ringY+21;
        roundBox(ctx,labelX,labelY-9,111,17,4,'rgba(247,251,252,.95)','#a9bdc5',.6);
        text(ctx,'Контактные кольца',labelX+55.5,labelY+3,{size:10,color:'#2e4958',weight:700});
      }
      const bulbX=cx,bulbY=height-60,bulbR=12+3*wide;
      const leftWire=cx-40-12*wide,rightWire=cx+40+12*wide;
      const baseLampY=bulbY+bulbR+9;
      wire(ctx,[[cx-19,ringY],[leftWire,ringY],[leftWire,baseLampY],[bulbX-8,baseLampY]],'#526e7a',3);
      wire(ctx,[[cx+19,ringY+13],[rightWire,ringY+13],[rightWire,baseLampY],[bulbX+8,baseLampY]],'#526e7a',3);
      const power=i.currentA*i.currentA*p.resistanceOhm,glow=Math.min(1,power/.625);
      groundedShadow(ctx,bulbX,baseLampY+9,27,8,.27);
      if(glow>.001){
        const g=ctx.createRadialGradient(bulbX,bulbY,bulbR*.4,bulbX,bulbY,bulbR*2.2);
        g.addColorStop(0,`rgba(242,186,73,${glow*.32})`);g.addColorStop(1,'rgba(242,186,73,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(bulbX,bulbY,bulbR*2.2,0,2*Math.PI);ctx.fill();
      }
      casing(ctx,bulbX-13,baseLampY-5,26,12,true);
      terminal(ctx,bulbX-10,baseLampY,3,'#bca67c');terminal(ctx,bulbX+10,baseLampY,3,'#bca67c');
      roundBox(ctx,bulbX-7,bulbY+bulbR-1,14,11,3,shade(ctx,bulbX-7,0,bulbX+7,0,[[0,'#647782'],[.2,'#d3dce0'],[.7,'#a5b4bb'],[1,'#637983']]),'#758994');
      for(let k=0;k<3;k++)path(ctx,[[bulbX-6,bulbY+bulbR+1+k*3],[bulbX+6,bulbY+bulbR+k*3]],'#788d94',.8);
      const glass=ctx.createRadialGradient(bulbX-4,bulbY-7,1,bulbX,bulbY,bulbR+3);
      glass.addColorStop(0,'rgba(255,255,255,.96)');glass.addColorStop(.45,`rgba(${glow>0?'245,210,126':'217,230,233'},${.55+glow*.30})`);glass.addColorStop(1,'rgba(173,194,201,.85)');
      ctx.beginPath();ctx.ellipse(bulbX,bulbY,bulbR,bulbR+2,0,0,Math.PI*2);ctx.fillStyle=glass;ctx.fill();ctx.strokeStyle='#77929f';ctx.lineWidth=1.1;ctx.stroke();
      path(ctx,[[bulbX-4,bulbY+bulbR-1],[bulbX-4,bulbY-2],[bulbX,bulbY-5],[bulbX+4,bulbY-2],[bulbX+4,bulbY+bulbR-1]],glow>.03?'#bb7e28':'#6d7d85',1.4);
      text(ctx,'Лампа · P=I²R',cx,baseY-4,{size:10,color:'#3b5663',weight:700,maxWidth:stageW-12});
      raf=requestAnimationFrame(draw);
    };
    raf=requestAnimationFrame(draw);
    return()=>{cancelAnimationFrame(raf);ro.disconnect();};
  },[]);

  const reset=()=>{
    if(mode==='labwork'){setLabParams(NOMINAL);setRecords([]);} else setFreeParams(NOMINAL);
    setTimeScale(.5);setIsPaused(false);setShowVectors(true);
    setResetId(id=>id+1);
  };
  const preset=(id:string)=>{
    labAudio.playClick();
    if(id==='nominal')reset();
    else if(id==='reverse')updateParam({direction:params.direction===1?-1:1});
  };
  const currentSamples=snapshot.runKey===runKey?snapshot.samples:[];
  const inst=evaluateGeneratorAtAngle(params,snapshot.runKey===runKey?snapshot.instant.angleRad:0);
  const observedPeak=observedGeneratorPeak(currentSamples,params.frequencyHz);
  const showPeak=mode==='free'?inst.peakEmfV:observedPeak;
  const chartPeak=Math.max(.1,inst.peakEmfV,...currentSamples.map(s=>Math.abs(s.emf)));
  const changeMode=(m:LabMode)=>{
    if(m===mode)return;
    labAudio.playClick();setMode(m);setIsPaused(false);setResetId(id=>id+1);
  };
  const save=()=>{
    if(observedPeak===null||mode!=='labwork')return;
    labAudio.playRecord();
    setRecords(prev=>recordGeneratorPeak(prev,params.frequencyHz,observedPeak));
  };
  return <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
    <div className="flex min-w-0 flex-col gap-4 lg:col-span-7 xl:col-span-8">
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <LabWorkspaceToolbar gradeLabel="11 класс • Электродинамика" title="9. Электромагнитная индукция и генератор переменного тока"
          mode={mode} onChangeMode={changeMode} presets={mode==='free'?GEN_PRESETS:[]} onApplyPreset={preset}
          showVectors={showVectors} vectorLabel="Линии B и нормаль" onToggleVectors={()=>setShowVectors(v=>!v)} isPaused={isPaused}
          onTogglePause={()=>setIsPaused(p=>!p)} timeScale={timeScale} onChangeTimeScale={setTimeScale} onReset={reset}/>
        <ViewSwitch spatial={spatial} onChange={setSpatial} hint="Один и тот же угол рамки в обоих видах."/>
        <div ref={containerRef} className="h-[340px] lg:h-[410px]"><canvas ref={canvasRef} aria-label="Генератор с вращающейся рамкой, магнитными полюсами и лампой" className="block h-full w-full"/></div>
        <p className="px-3 py-2 text-center text-xs text-slate-600">B направлено от N к S. θ — угол между B и нормалью; при θ=0 поток максимален. Два контактных кольца и щётки передают переменный ток лампе. I=ℰ/R (идеальная нагрузка).</p>
        <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
          {[
            ['Пиковый вольтметр ℰ₀',showPeak!==null?showPeak.toFixed(2)+' В':params.frequencyHz===0?'Нет вращения':'Ожидание оборота'],
            ['Ток Iд (RMS)',inst.rmsCurrentA.toFixed(2)+' А'],
            ['Поток Φ (один виток)',inst.fluxMwb.toFixed(2)+' мВб'],
            ['Период T',inst.periodS!==null?inst.periodS.toFixed(2)+' с':'Нет вращения'],
          ].map(([label,value])=><div key={label}><div className="text-[11px] font-medium text-slate-500">{label}</div><div className="font-mono-tech text-sm font-bold text-sky-700">{value}</div></div>)}
        </div>
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-2 flex items-center gap-2 text-xs font-bold tracking-wide text-slate-800 uppercase"><Activity className="h-4 w-4 text-sky-600"/>Осциллограмма ЭДС индукции ℰ(t), В</h3>
        <LiveChartCanvas mode="waveform" samples={currentSamples.map(s=>s.emf)} times={currentSamples.map(s=>s.time)} xLabel="t, с" minVal={-chartPeak*1.1} maxVal={chartPeak*1.1} unitLabel="В" referenceLine={0}/>
        <p className="mt-2 text-xs text-slate-500">Последние 3 секунды модельного времени. На паузе сигнал и след осциллографа не меняются.</p>
      </section>
    </div>
    <aside className="flex min-w-0 flex-col gap-4 lg:col-span-5 xl:col-span-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900"><RotateCw className="h-4 w-4 text-sky-600"/>Параметры генератора</h3>
        <div className="space-y-3 text-xs">
          <Slider label="Частота вращения f" unit="Гц" min={0} max={5} step={.5} value={params.frequencyHz} decimals={1} onChange={frequencyHz=>{updateParam({frequencyHz});if(mode==='labwork'){setIsPaused(false);setResetId(n=>n+1);}}}/>
          {mode==='labwork'?<p className="rounded-lg bg-slate-50 p-2 text-slate-700">Закреплены N=100, B=0,20 Тл, S=100 см² и R=10 Ом. Меняйте только частоту.</p>:<>
            <Slider label="Число витков N" min={10} max={200} step={10} value={params.turns} onChange={turns=>updateParam({turns})}/>
            <Slider label="Магнитная индукция B" unit="Тл" min={.05} max={.5} step={.05} value={params.magneticFieldT} decimals={2} onChange={magneticFieldT=>updateParam({magneticFieldT})}/>
            <Slider label="Площадь рамки S" unit="см²" min={10} max={200} step={10} value={params.areaCm2} onChange={areaCm2=>updateParam({areaCm2})}/>
            <Slider label="Сопротивление нагрузки R" unit="Ом" min={5} max={100} step={5} value={params.resistanceOhm} onChange={resistanceOhm=>updateParam({resistanceOhm})}/>
          </>}
        </div>
      </div>
      {mode==='free'?<LiveFormulaCard items={[
        {label:'1. Амплитуда ЭДС',symbolic:'ℰ₀ = N · B · S · 2πf',substituted:`${params.turns} · ${params.magneticFieldT} · ${(params.areaCm2*1e-4).toFixed(4)} · ${(2*Math.PI*params.frequencyHz).toFixed(3)}`,result:inst.peakEmfV.toFixed(3)+' В'},
        {label:'2. Действующий ток',symbolic:'Iд = ℰ₀ / (R·√2)',substituted:`${inst.peakEmfV.toFixed(4)} / (${params.resistanceOhm}·1,4142)`,result:inst.rmsCurrentA.toFixed(4)+' А'},
        {label:'3. Закон Фарадея',symbolic:'ℰ = −N·dΦ/dt = NBSωsinθ',substituted:`${params.turns}·${params.magneticFieldT}·${(params.areaCm2*1e-4).toFixed(4)}·${(2*Math.PI*params.frequencyHz*params.direction).toFixed(3)}·${Math.sin(inst.angleRad).toFixed(3)}`,result:inst.emfV.toFixed(3)+' В'},
      ]}/>:<>
        <LabWorkPanel automaticSteps={[!!one&&one.amplitude>0,measuredRatio!==null,false]} automaticAnswerStep goal="Проверить, во сколько раз изменится амплитуда ЭДС при удвоении частоты."
          steps={['N, B, S и R закреплены. Установите f=1 Гц, дождитесь полного оборота рамки и занесите измеренное пиковое напряжение в таблицу.',
            'Установите f=2 Гц, дождитесь нового оборота и запишите амплитуду ℰ₀.',
            'Рассчитайте отношение ℰ₀(2 Гц) / ℰ₀(1 Гц). Сравните с отношением частот.']}
          targetLabel="Отношение амплитуд" targetUnit="раз" referenceValue={measuredRatio??0} tolerancePercent={2}
          disabledReason={measuredRatio!==null?undefined:'Сначала запишите измерения при 1 и 2 Гц.'}
          hintText="Разделите большее показание пикового вольтметра на меньшее."/>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">Таблица замеров</h3>
            <div className="flex gap-2"><button onClick={save} disabled={observedPeak===null} className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white disabled:bg-slate-200 disabled:text-slate-600"><Plus className="h-4 w-4"/>В таблицу</button>
              <button aria-label="Очистить измерения" onClick={()=>setRecords([])} className="rounded-lg border border-slate-200 px-2 text-slate-600"><Trash2 className="h-4 w-4"/></button></div>
          </div>
          {observedPeak===null&&<p className="mb-2 text-xs text-slate-600">{params.frequencyHz===0?'Установите частоту выше нуля.':'Дождитесь полного оборота после изменения частоты; пик снимается с осциллограммы.'}</p>}
          <MeasurementTable labId="generator" mode={mode} recordCount={records.length} contextLabel="N = 100; B = 0,20 Тл; S = 100 см²; R = 10 Ом. Пик снят с осциллограммы за полный оборот." className="w-full text-left text-xs tabular-nums"><thead><tr className="border-b border-slate-200"><th className="py-2">f, Гц</th><th>ℰ₀, В</th><th><span className="sr-only">Удалить</span></th></tr></thead>
            <tbody>{records.map(r=><tr data-measurement-row="true" data-measurement-id={r.id} key={r.frequency} className="border-b border-slate-100"><td className="py-2">{r.frequency.toFixed(1)}</td><td>{r.amplitude.toFixed(2)}</td><td><button className="rounded p-1" aria-label={'Удалить замер '+r.frequency+' Гц'} onClick={()=>setRecords(prev=>prev.filter(x=>x.frequency!==r.frequency))}><X className="h-4 w-4"/></button></td></tr>)}</tbody></MeasurementTable>
          {!records.length&&<p className="py-3 text-xs text-slate-500">Добавьте измерения пикового напряжения.</p>}
        </div>
      </>}
    </aside>
  </div>;
};
