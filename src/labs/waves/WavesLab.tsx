import { useSavedLabState } from '../../utils/useSavedLabState';
import { waves as draftSchemas } from '../../utils/generatedDraftSchemas';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type KeyboardEvent } from 'react';
import { Focus, Move, Pause, Play, RotateCcw, Waves } from 'lucide-react';
import { amplitudeAt,clampSource,combinedAmplitude,DEFAULT_SOURCES,periodSeconds,TAU,TANK_WIDTH,TANK_HEIGHT,WALL_X,type Point,type WaveMode,type WaveParams } from './wavePhysics';
import { challengeKey, measureInterference, moveProbe, START_PROBE } from './waveChallenge';
import { WaveChallenge } from './WaveChallenge';
import { basinLayout,drawSource,drawWall,screenToProbe,screenToWorld,Surface,nextSurfaceTier,tankFrame,tankOutline,worldToScreen,type Layout } from './waveRenderer';

const INITIAL:Record<WaveMode,readonly [Point,Point]>={
  single:[{x:44,y:70},DEFAULT_SOURCES[1]],
  double:DEFAULT_SOURCES,
  slit:[{x:44,y:70},DEFAULT_SOURCES[1]],
};
const MODES:{id:WaveMode;label:string}[]=[
  {id:'single',label:'Один источник'},
  {id:'double',label:'Два источника'},
  {id:'slit',label:'Стенка со щелью'},
];
const format=(v:number,d=1)=>v.toFixed(d).replace('.',',');
type RenderState={params:WaveParams;speed:number;paused:boolean;overlay:boolean;active:number|null;preview:boolean;probe:Point|null;revision:number};

type SourcePair=WaveParams['sources'];
type BasinDrag={pointerId:number;element:HTMLCanvasElement;index:number|null;mode:WaveMode;point:Point|null;contextKey:string;geometryApproved:boolean};

function moveSource(pair:SourcePair,mode:WaveMode,idx:number,p:Point):SourcePair{
  let candidate=clampSource({x:Math.round(p.x*10)/10,y:Math.round(p.y*10)/10},mode);
  if(mode==='double'){
    const other=pair[1-idx],dist=Math.hypot(candidate.x-other.x,candidate.y-other.y);
    if(dist<8){
      const angle=dist>.01?Math.atan2(candidate.y-other.y,candidate.x-other.x):Math.atan2(pair[idx].y-other.y,pair[idx].x-other.x);
      candidate=clampSource({x:other.x+8*Math.cos(angle),y:other.y+8*Math.sin(angle)},mode);
      if(Math.hypot(candidate.x-other.x,candidate.y-other.y)<7.99)return pair;
    }
  }
  if(pair[idx].x===candidate.x&&pair[idx].y===candidate.y)return pair;
  return idx===0?[candidate,pair[1]]:[pair[0],candidate];
}

function drawProbe(ctx:CanvasRenderingContext2D,l:Layout,probe:Point,params:WaveParams){
  const q=worldToScreen(l,probe);
  ctx.save();ctx.strokeStyle='rgba(8,29,39,.75)';ctx.lineWidth=3.5;
  ctx.beginPath();ctx.arc(q.x,q.y,8,0,TAU);ctx.moveTo(q.x-12,q.y);ctx.lineTo(q.x+12,q.y);ctx.moveTo(q.x,q.y-12);ctx.lineTo(q.x,q.y+12);ctx.stroke();
  ctx.strokeStyle='#f0f9ff';ctx.lineWidth=1.2;
  ctx.beginPath();ctx.arc(q.x,q.y,8,0,TAU);ctx.moveTo(q.x-12,q.y);ctx.lineTo(q.x+12,q.y);ctx.moveTo(q.x,q.y-12);ctx.lineTo(q.x,q.y+12);ctx.stroke();
  const reading=measureInterference(params,probe);
  if(reading){
    const w=94,h=31;
    const px=Math.max(l.x+2,Math.min(l.x+l.w-w-2,q.x+w+14<l.x+l.w?q.x+14:q.x-w-14));
    const py=Math.max(l.y+2,Math.min(l.y+l.h-h-2,q.y-h/2));
    ctx.beginPath();ctx.roundRect(px,py,w,h,4);ctx.fillStyle='rgba(8,29,39,.93)';ctx.fill();
    ctx.fillStyle='#f0f9ff';ctx.font='700 11px system-ui,sans-serif';ctx.textAlign='left';
    ctx.fillText(`AΣ/A = ${format(reading.amplitude,2)}`,px+6,py+12);
    ctx.font='500 10px system-ui,sans-serif';ctx.fillText(`Δr = ${format(reading.delta,2)} см`,px+6,py+25);
  }
  ctx.restore();
}

export function WavesLab() {
  const box=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null);
  const phase=useRef(0), layout=useRef<Layout|null>(null);
  const captured=useRef<BasinDrag|null>(null);
  const [preview,setPreview]=useState<BasinDrag|null>(null);
  const [portrait,setPortrait]=useState(false);
  const [measurementHost,setMeasurementHost]=useState<HTMLDivElement|null>(null);
  const [mode,setMode]=useSavedLabState<WaveMode>('wave-interference','mode','double',draftSchemas.mode);
  const [positions,setPositions]=useSavedLabState('wave-interference','positions',INITIAL,draftSchemas.positions);
  const [wavelength,setWavelength]=useSavedLabState('wave-interference','wavelength',18,draftSchemas.wavelength);
  const [speed,setSpeed]=useSavedLabState('wave-interference','speed',24,draftSchemas.speed);
  const [opening,setOpening]=useSavedLabState('wave-interference','opening',20,draftSchemas.opening);
  const [paused,setPaused]=useState(false);
  const [overlay,setOverlay]=useState(false);
  const [adjusting,setAdjusting]=useState(false);
  const blockedSlider=useRef<HTMLInputElement|null>(null);
  const [savedProbe,setProbe]=useSavedLabState<Point|null>('wave-interference','probe',null,draftSchemas.probe);
  const [notice,setNotice]=useState('');
  const [attempt,setAttempt]=useSavedLabState('wave-interference','attempt',0,draftSchemas.attempt);
  const drag=preview?.mode===mode?preview:null,active=drag?.index??null;
  const probe=drag?.index===null&&drag.point?drag.point:savedProbe;
  const savedSources=positions[mode];
  const sources=useMemo(()=>drag&&drag.index!==null&&drag.point?moveSource(savedSources,mode,drag.index,drag.point):savedSources,[drag,mode,savedSources]);
  const params:WaveParams={mode,wavelength,sources,opening};
  // Keep the journal scoped to the released geometry, not every passing pixel.
  const recordedParams:WaveParams={mode,wavelength,sources:savedSources,opening};
  const recordedKey=challengeKey(recordedParams,speed)+':'+attempt;
  const stateRef=useRef<RenderState>({params,speed,paused,overlay,active,preview:false,probe,revision:0});
  useEffect(()=>{
    stateRef.current={params:{mode,wavelength,sources,opening},speed,paused,overlay,active,preview:active!==null||adjusting,probe,revision:stateRef.current.revision+1};
  },[mode,wavelength,sources,opening,speed,paused,overlay,active,adjusting,probe]);

  useEffect(()=>{
    const el=box.current,c=canvas.current,ctx=c?.getContext('2d',{alpha:false});
    if(!el||!c||!ctx)return;
    let dpr=1,request=0,last=performance.now(),surface:Surface|null=null,key='',drawnRevision=-1,frameRevision=0,paintedFrame=-1;
    let visible=true,tier=0,observed=0,elapsed=0,renderMs=0;
    const clearTiming=()=>{observed=0;elapsed=0;renderMs=0;};
    const resize=()=>{
      const rect=el.getBoundingClientRect();
      if(rect.width<1||rect.height<1)return;
      const isPortrait=rect.width<515;
      setPortrait(isPortrait);
      dpr=Math.min(window.devicePixelRatio||1,isPortrait?1.5:2);
      const w=Math.round(rect.width*dpr),h=Math.round(rect.height*dpr);
      if(c.width!==w||c.height!==h){c.width=w;c.height=h;ctx.setTransform(dpr,0,0,dpr,0,0);}
      layout.current=basinLayout(rect.width,rect.height,isPortrait);
      tier=0;clearTiming();frameRevision++;
    };
    const obs=new ResizeObserver(resize);obs.observe(el);resize();
    const intersection=new IntersectionObserver(entries=>{
      visible=entries[0]?.isIntersecting??true;
      clearTiming();last=performance.now();
    });
    intersection.observe(el);
    function draw(now:number){
      const interval=Math.max(0,now-last);last=now;
      const st=stateRef.current,l=layout.current;
      if(l&&visible&&!document.hidden){
        const p=st.params;
        const newKey=[p.mode,p.wavelength,p.opening,p.sources[0].x,p.sources[0].y,p.sources[1].x,p.sources[1].y,l.width,l.height,l.portrait,dpr,st.preview,tier].join('|');
        const changed=newKey!==key;
        if(changed){
          surface=new Surface(p,l,dpr,st.preview,tier);key=newKey;clearTiming();
        }
        const rev=st.revision+frameRevision*100000;
        if(!st.paused||changed||rev!==drawnRevision){
          // Advance on elapsed wall time, not the number of frames. A lower
          // visual update rate must not alter frequency or the waveform.
          if(!st.paused&&interval<1000)phase.current=(phase.current+TAU*st.speed/p.wavelength*interval/1000)%TAU;
          const start=performance.now();
          if(paintedFrame!==frameRevision){tankFrame(ctx!,l);tankOutline(ctx!,l);paintedFrame=frameRevision;}
          // The surface covers the complete water rectangle on every frame.
          // The metallic surround and ruler are static and need no repaint.
          surface?.draw(ctx!,l,phase.current,p.mode==='double'&&st.overlay);
          if(p.mode==='slit')drawWall(ctx!,l,p.opening);
          if(st.probe)drawProbe(ctx!,l,st.probe,p);
          drawSource(ctx!,l,p.sources[0],0,phase.current,st.active===0);
          if(p.mode==='double')drawSource(ctx!,l,p.sources[1],1,phase.current,st.active===1);
          tankOutline(ctx!,l,false);drawnRevision=rev;
          if(!st.paused&&!st.preview&&!changed&&interval>0&&interval<1000){
            observed++;elapsed+=interval;renderMs+=performance.now()-start;
            const candidate=nextSurfaceTier(tier,observed,elapsed,renderMs);
            if(candidate!==tier){tier=candidate;clearTiming();}
            else if(observed>=90)clearTiming();
          }
        }
      } else clearTiming();
      request=requestAnimationFrame(draw);
    }
    request=requestAnimationFrame(draw);
    return()=>{cancelAnimationFrame(request);obs.disconnect();intersection.disconnect();layout.current=null;};
  },[]);

  const protectRecorded=()=>!box.current?.closest('[data-lab]')?.querySelector('[data-wave-finding][data-completed="true"]')||window.confirm('Сбросить записанные точки мини-опыта?');
  const saveSource=useCallback((m:WaveMode,index:number,p:Point)=>{
    setPositions(prev=>{
      const pair=moveSource(prev[m],m,index,p);
      return pair===prev[m]?prev:{...prev,[m]:pair};
    });
  },[setPositions]);
  const stopDrag=useCallback((save:'all'|'source'|'none')=>{
    const d=captured.current;
    if(!d)return;
    // Invalidate ownership before release: lostpointercapture may arrive later.
    captured.current=null;
    if(d.element.hasPointerCapture(d.pointerId))d.element.releasePointerCapture(d.pointerId);
    if(d.point){
      if(d.index===null&&save==='all')setProbe(d.point);
      if(d.index!==null&&d.geometryApproved&&save!=='none')saveSource(d.mode,d.index,d.point);
    }
    setPreview(null);
  },[saveSource,setProbe]);
  useLayoutEffect(()=>{
    const finish=()=>stopDrag('all');
    const onVisibility=()=>{if(document.hidden)finish();};
    window.addEventListener('pagehide',finish);document.addEventListener('visibilitychange',onVisibility);
    return ()=>{window.removeEventListener('pagehide',finish);document.removeEventListener('visibilitychange',onVisibility);finish();};
  },[stopDrag]);
  // A second tab can change the stored mode, reset or source geometry. Then a
  // pointer from the previous context must not write coordinates to the new one.
  useLayoutEffect(()=>{
    if(captured.current&&captured.current.contextKey!==recordedKey)stopDrag('none');
  },[recordedKey,stopDrag]);
  function showDrag(next:BasinDrag){captured.current=next;setPreview(next);}
  const local=(e:PointerEvent<HTMLCanvasElement>)=>{
    const rect=e.currentTarget.getBoundingClientRect();return {x:e.clientX-rect.left,y:e.clientY-rect.top};
  };
  function pointerDown(e:PointerEvent<HTMLCanvasElement>){
    const l=layout.current;if(!l||captured.current||e.button!==0)return;
    const pos=local(e),count=mode==='double'?2:1;
    let idx=-1,closest=26;
    for(let i=0;i<count;i++){
      const q=worldToScreen(l,sources[i]),d=Math.hypot(q.x-pos.x,q.y-pos.y);
      if(d<closest){closest=d;idx=i;}
    }
    if(idx<0&&(pos.x<l.x||pos.x>l.x+l.w||pos.y<l.y||pos.y>l.y+l.h))return;
    e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);
    showDrag({pointerId:e.pointerId,element:e.currentTarget,mode,index:idx<0?null:idx,point:idx<0?screenToProbe(l,pos):null,contextKey:recordedKey,geometryApproved:false});
    setNotice(idx<0?'Щуп: перемещайте по воде':`Перемещение источника S${idx+1}`);
  }
  function pointerMove(e:PointerEvent<HTMLCanvasElement>){
    const d=captured.current,l=layout.current;
    if(!d||d.pointerId!==e.pointerId||d.mode!==mode||!l)return;
    e.preventDefault();
    const pos=local(e);
    if(d.index===null){showDrag({...d,point:screenToProbe(l,pos)});return;}
    const nextPoint=screenToWorld(l,pos);
    if(!d.geometryApproved&&moveSource(savedSources,mode,d.index,nextPoint)!==savedSources){
      if(!protectRecorded()){stopDrag('none');setNotice('Измерения сохранены. Положение источника не изменено.');return;}
      showDrag({...d,point:nextPoint,geometryApproved:true});return;
    }
    showDrag({...d,point:nextPoint});
  }
  function finish(e:PointerEvent<HTMLCanvasElement>){
    if(captured.current?.pointerId!==e.pointerId)return;
    const wasProbe=captured.current.index===null;
    if(e.type==='lostpointercapture'&&e.currentTarget.hasPointerCapture(e.pointerId))return; // newer capture, same ID
    stopDrag('all');setNotice(wasProbe?'Контрольная точка выбрана':'Источник перемещён');
  }
  const reset=()=>{
    if(!protectRecorded())return;
    stopDrag('none');
    setAttempt(a=>a+1);setPositions(INITIAL);setMode('double');setWavelength(18);setSpeed(24);setOpening(20);setProbe(null);setOverlay(false);setPaused(false);phase.current=0;setNotice('Исходные параметры восстановлены');
  };
  const switchMode=(m:WaveMode)=>{if(m===mode||!protectRecorded())return;stopDrag('source');setMode(m);setProbe(null);setAttempt(v=>v+1);setNotice(MODES.find(x=>x.id===m)!.label);};
  function placeProbe(){
    stopDrag('source');setProbe({...START_PROBE});
    canvas.current?.focus();
  }
  function keyboardProbe(e:KeyboardEvent<HTMLCanvasElement>){
    if(e.key==='Enter'||e.key===' '){e.preventDefault();stopDrag('all');setProbe(p=>p??{...START_PROBE});return;}
    if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();stopDrag('all');setProbe(p=>moveProbe(p,e.key,!!layout.current?.portrait,e.shiftKey?5:1));
  }
  const reading=probe?measureInterference(params,probe):null;
  const dist=Math.hypot(sources[0].x-sources[1].x,sources[0].y-sources[1].y);
  const readProbe=probe&&!(mode==='slit'&&Math.abs(probe.x-WALL_X)<2&&Math.abs(probe.y-TANK_HEIGHT/2)>opening/2)?combinedAmplitude(amplitudeAt(params,probe.x,probe.y)):null;
  const inputStyle='block h-2 w-full cursor-pointer accent-sky-700';
  // Cancel the entire range gesture after a rejected confirmation. Keyboard
  // changes remain separate deliberate actions; never prompt on unchanged values.
  const endSlider=()=>{blockedSlider.current=null;setAdjusting(false);};
  const sliderInteraction={onPointerDown:()=>{blockedSlider.current=null;stopDrag('all');setAdjusting(true);},onPointerUp:endSlider,onPointerCancel:endSlider,onLostPointerCapture:endSlider,onBlur:endSlider,onKeyDown:()=>{blockedSlider.current=null;}};
  const guardSlider=(el:HTMLInputElement,changed:boolean,apply:()=>void)=>{
    if(!changed||blockedSlider.current===el)return;
    if(!protectRecorded()){
      blockedSlider.current=el;
      setNotice('Измерения сохранены. Параметр не изменён.');return;
    }
    apply();
  };
  return (
    <section className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
      <div className="min-w-0 space-y-3">
        <figure className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div data-workspace-bench-start className="wave-bench-toolbar border-b border-slate-200">
            <div className="wave-bench-title min-w-0">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-950"><Waves className="size-4 shrink-0 text-sky-700"/>Волновой бассейн</h2>
              <p className="wave-bench-size text-[11px] text-slate-600">240 × 140 см · вид сверху</p>
            </div>
            <div className="wave-bench-actions">
              <button type="button" aria-label={paused?'Продолжить':'Пауза'} onClick={()=>setPaused(v=>!v)} className="wave-bench-action rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-100">{paused?<Play className="size-4"/>:<Pause className="size-4"/>}<span>{paused?'Продолжить':'Пауза'}</span></button>
              <button type="button" aria-label="Сбросить" onClick={reset} className="wave-bench-action rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-100"><RotateCcw className="size-4"/><span>Сбросить</span></button>
            </div>
            <div className="wave-bench-modes grid w-full grid-cols-3 gap-1" role="group" aria-label="Режим волнового бассейна">
              {MODES.map(m=><button type="button" key={m.id} aria-pressed={mode===m.id} onClick={()=>switchMode(m.id)} className={`min-h-11 rounded-lg border px-1.5 py-1.5 text-[11px] font-semibold leading-tight sm:px-2.5 sm:text-xs ${mode===m.id?'border-sky-700 bg-sky-50 text-sky-900':'border-slate-200 text-slate-700 hover:bg-slate-50'}`}>{m.label}</button>)}
            </div>
          </div>
          {mode==='double'&&<div ref={setMeasurementHost} inert={active!==null} className="wave-measure-host"/>}
          <div ref={box} data-portrait={portrait} className="wave-basin relative w-full overflow-hidden bg-slate-900">
            <canvas ref={canvas} className="absolute inset-0 block h-full w-full select-none" style={{touchAction:'none',cursor:active===null?'grab':'grabbing'}} role="group" tabIndex={0} aria-describedby="wave-probe-help" onKeyDown={keyboardProbe} aria-label={`Волновой бассейн. ${mode==='double'?'Два когерентных источника S1 и S2, которые можно перемещать.':mode==='slit'?'Источник и стенка со щелью.':'Один круговой источник.'} Коснитесь воды и перетаскивайте щуп для измерения.`} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}/>

          </div>
          {mode==='double'&&<div className="wave-overlay-controls flex min-h-11 flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3 py-2 text-xs">
            <label className="flex min-h-9 cursor-pointer items-center gap-2 font-semibold text-slate-800"><input type="checkbox" checked={overlay} onChange={e=>setOverlay(e.target.checked)} className="size-4 accent-amber-600"/>Показать узлы и пучности</label>

          </div>}
          {mode==='double'&&<WaveChallenge key={recordedKey} contextKey={recordedKey} params={recordedParams} reading={reading} onPlaceProbe={placeProbe} measurementHost={measurementHost}/>}
          <figcaption className="space-y-2 border-t border-slate-200 px-3 py-3 text-xs leading-relaxed text-slate-700 sm:px-4">
            <p className="flex items-start gap-1.5"><Move className="mt-0.5 size-4 shrink-0 text-sky-700"/><span>Перетащите {mode==='double'?'S₁ или S₂':'S₁'} мышью или пальцем. Коснитесь воды и ведите щуп пальцем, чтобы измерить амплитуду в любой точке.</span></p>
            <p id="wave-probe-help" className="text-[11px] text-slate-600">Клавиатура: Enter — поставить щуп, стрелки — перемещать; Shift + стрелка — крупный шаг.</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm border border-slate-300 bg-cyan-100"/>Светлый гребень</span>
              <span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm border border-slate-300 bg-slate-800"/>Тёмная впадина</span>
              {overlay&&mode==='double'&&<><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-amber-400"/>Узлы (AΣ ≈ 0)</span><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm border border-emerald-500 bg-emerald-200"/>Пучности (AΣ ≈ 2A)</span></>}
            </div>
            <p className="text-[11px] text-slate-500">Модель линейных волн: источники синфазны; отражение от краёв и затухание не учитываются. Цвет и рельеф условны.</p>
          </figcaption>
        </figure>
        {probe&&mode!=='double'&&<section className="rounded-2xl border border-slate-200 bg-white p-3 text-xs shadow-sm sm:p-4">
          <div className="flex items-center justify-between gap-2"><h3 className="flex items-center gap-1.5 font-bold text-slate-900"><Focus className="size-4 text-sky-700"/>Контрольная точка</h3><button type="button" onClick={()=>{stopDrag('source');setProbe(null);}} className="rounded border border-slate-200 px-2 py-1 text-slate-700">Убрать</button></div>
          <p className="mt-2 tabular-nums text-slate-700">x = {format(probe.x)} см, y = {format(probe.y)} см{readProbe!==null?<><br/>Расчётная амплитуда AΣ/A = <strong className="text-sky-800">{format(readProbe,2)}</strong></>:<> · точка находится на стенке.</>}</p>
        </section>}
      </div>
      <aside className="min-w-0 space-y-3">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-sm font-bold text-slate-900">Параметры воды</h3>
          <div className="space-y-3 text-xs">
            <label className="block space-y-2"><span className="flex items-baseline justify-between gap-2 font-semibold text-slate-700">Длина волны λ <strong className="tabular-nums text-sky-800">{wavelength} см</strong></span>
              <input aria-label="Длина волны, см" type="range" min={8} max={34} value={wavelength} {...sliderInteraction} onChange={e=>{const v=e.target.valueAsNumber;guardSlider(e.target,v!==wavelength,()=>setWavelength(v));}} className={inputStyle}/>
            </label>
            <label className="block space-y-2"><span className="flex items-baseline justify-between gap-2 font-semibold text-slate-700">Скорость волны v <strong className="tabular-nums text-sky-800">{speed} см/с</strong></span>
              <input aria-label="Скорость волн, см/с" type="range" min={6} max={42} value={speed} {...sliderInteraction} onChange={e=>{const v=e.target.valueAsNumber;guardSlider(e.target,v!==speed,()=>setSpeed(v));}} className={inputStyle}/>
            </label>
            <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 px-3 py-2.5 text-slate-700">
              <div><p className="text-[11px]">Частота f</p><p className="font-bold tabular-nums">{format(speed/wavelength,2)} Гц</p></div>
              <div><p className="text-[11px]">Период T</p><p className="font-bold tabular-nums">{format(periodSeconds(wavelength,speed),2)} с</p></div>
            </div>
            {mode==='slit'&&<label className="block space-y-2"><span className="flex items-baseline justify-between gap-2 font-semibold text-slate-700">Ширина щели a <strong className="tabular-nums text-sky-800">{opening} см</strong></span>
              <input aria-label="Ширина щели, см" type="range" min={6} max={60} value={opening} {...sliderInteraction} onChange={e=>setOpening(e.target.valueAsNumber)} className={inputStyle}/>
              <span className="block text-slate-600">a/λ = {format(opening/wavelength,2)}</span>
            </label>}
            {mode==='double'&&<><div className="flex justify-between gap-2 border-t border-slate-100 pt-2 font-semibold">Разнос источников d <span className="tabular-nums text-sky-800">{format(dist)} см</span></div>
              </>}
          </div>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-sm font-bold text-slate-900">Положение источников</h3>
          <p className="mb-3 text-[11px] text-slate-600">Координата x идёт вдоль длинной стороны бассейна, y — поперёк. Ползунки позволяют точно перемещать источник без перетаскивания.</p>
          {(mode==='double'?[0,1]:[0]).map(i=><div key={i} className="mb-3 rounded-lg border border-slate-200 px-3 py-2.5 last:mb-0">
            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold"><span className={`size-2 rounded-full ${i===0?'bg-amber-400':'bg-emerald-500'}`}/>Источник S{i+1}</h4>
            {(['x','y'] as const).map(axis=><label key={axis} className="mb-2 block space-y-1.5 text-xs last:mb-0"><span className="flex justify-between gap-2 text-slate-700">{axis} <strong className="tabular-nums">{format(sources[i][axis])} см</strong></span>
              <input aria-label={`Источник S${i+1}, координата ${axis}, см`} type="range" min={10} max={axis==='x'?(mode==='slit'?WALL_X-12:TANK_WIDTH-10):TANK_HEIGHT-10} step={.1} value={sources[i][axis]} {...sliderInteraction} onChange={e=>{stopDrag('all');const next={...savedSources[i],[axis]:e.target.valueAsNumber};guardSlider(e.target,moveSource(savedSources,mode,i,next)!==savedSources,()=>saveSource(mode,i,next));}} className={inputStyle}/>
            </label>)}
          </div>)}
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-2 text-sm font-bold text-slate-900">{mode==='double'?'Почему волны гасятся?':mode==='slit'?'Почему волна огибает щель?':'Как распространяется волна?'}</h3>
          <div className="space-y-2 text-xs leading-relaxed text-slate-700">
            <p className="rounded-lg bg-slate-50 px-3 py-2 font-mono">y₁ = A cos(2πr₁/λ − 2πft)<br/>v = λf</p>
            {mode==='double'?<>
              <p className="rounded-lg bg-slate-50 px-3 py-2 font-mono">yΣ = y₁ + y₂<br/>AΣ = 2A |cos(πΔr/λ)|</p>
              <p>Если Δr = mλ, гребни совпадают и волны усиливаются. Если Δr = (m + ½)λ, колебания взаимно гасятся.</p>
              <p>Включите узлы, измените λ или расстояние между S₁ и S₂ и сравните линии.</p>
            </>:mode==='slit'?<>
              <p>По принципу Гюйгенса точки открытой щели становятся вторичными источниками; их колебания складываются с фазой падающей волны.</p>
              <p>При a ≈ λ огибание особенно заметно. Сузьте щель и сравните картину с широкой. Относительная амплитуда за щелью нормирована; абсолютный поток энергии не вычисляется.</p>
            </>:<p>Расстояние между соседними гребнями равно λ. Увеличьте скорость и наблюдайте: при неизменной λ частота возрастает.</p>}
          </div>
        </section>
      </aside>
      <p className="sr-only" aria-live="polite">{notice}</p>
    </section>
  );
}
