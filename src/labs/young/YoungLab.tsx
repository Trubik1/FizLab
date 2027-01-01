import { MeasurementTable } from '../../components/common/MeasurementTable';
import { useSavedLabState } from '../../utils/useSavedLabState';
import { freshObservationId } from '../classical/observationId';
import type { DraftSchema } from '../../utils/savedLabStorage';
import { young as draftSchemas } from '../../utils/generatedDraftSchemas';
import React,{useEffect,useRef,useState} from 'react';
import { Activity,Focus,Plus,RotateCcw,Trash2,X } from 'lucide-react';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { labAudio } from '../../utils/sound';
import { computeYoung,youngBrightPeak,youngIntensity,estimateYoungWavelengthNm,YOUNG_SLIT_WIDTH_UM,type YoungParams } from '../../physics/young';
import type { LabMode,LabPreset } from '../types';
import { drawYoungRig,stripeColor,SCREEN_HALF_MM } from './YoungScene';

const DEFAULT:YoungParams={wavelengthNm:532,separationMm:.25,distanceM:1.2};
const WORK:YoungParams={wavelengthNm:546.1,separationMm:.25,distanceM:1.2};
const PRESETS:LabPreset[]=[
  {id:'green',label:'Зелёный лазер',description:'532 нм, d = 0,25 мм, L = 1,2 м'},
  {id:'red',label:'Красный лазер',description:'650 нм, d = 0,25 мм, L = 1,2 м'},
  {id:'close',label:'Частые полосы',description:'480 нм, d = 0,45 мм, L = 0,6 м'},
  {id:'wide',label:'Редкие полосы',description:'650 нм, d = 0,15 мм, L = 2 м'},
];
const CASES:Record<string,YoungParams>={green:DEFAULT,red:{...DEFAULT,wavelengthNm:650},close:{wavelengthNm:480,separationMm:.45,distanceM:.6},wide:{wavelengthNm:650,separationMm:.15,distanceM:2}};
type RecordRow={id?:string;order:number;xMm:number;intensity:number};
const rowSchema:DraftSchema={object:{...draftSchemas.recordsByMode.object.free.array.object,id:'string'},optional:['id']};
const recordsSchema:DraftSchema={object:{free:{array:rowSchema},labwork:{array:rowSchema}}};
const fmt=(v:number,n=2)=>v.toFixed(n);
const clampX=(x:number,range:number)=>Math.round(Math.max(-range,Math.min(range,x))*100)/100;

/** Full-DPI canvas whose world scale is independent of CSS pixel dimensions. */
function MeasuredCanvas({draw,ariaLabel,onSelect}:{draw:(ctx:CanvasRenderingContext2D,width:number,height:number)=>void;ariaLabel:string;onSelect?:(e:React.PointerEvent<HTMLCanvasElement>)=>void}){
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const canvas=ref.current,ctx=canvas?.getContext('2d');
    if(!canvas||!ctx)return;
    const paint=()=>{
      const {width,height}=canvas.getBoundingClientRect();
      if(width<1||height<1)return;
      const dpr=Math.min(window.devicePixelRatio||1,2);
      canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
      ctx.setTransform(dpr,0,0,dpr,0,0);draw(ctx,width,height);
    };
    paint();const observer=new ResizeObserver(paint);observer.observe(canvas);
    return()=>observer.disconnect();
  },[draw]);
  return <canvas ref={ref} className={`absolute inset-0 h-full w-full ${onSelect?'cursor-crosshair touch-manipulation':''}`} role="img" aria-label={ariaLabel} onPointerDown={onSelect}/>;
}
function drawFringes(ctx:CanvasRenderingContext2D,width:number,height:number,p:YoungParams,range:number,xMm:number){
  const pad=18, w=width-2*pad,top=8,bottom=height-29,h=bottom-top;
  ctx.fillStyle='#0c1b25';ctx.fillRect(0,0,width,height);
  const dpr=Math.min(window.devicePixelRatio||1,2), step=1/dpr;
  // Integrate a few intensity samples per display pixel so dense fringes
  // don't alias into fake bright bands at a narrow viewport.
  for(let i=0;i<w;i+=step){
    const a=-range+2*range*(i/w),b=-range+2*range*Math.min(1,(i+step)/w);
    const I=(youngIntensity(p,a)+4*youngIntensity(p,(a+b)/2)+youngIntensity(p,b))/6;
    ctx.fillStyle=stripeColor(p.wavelengthNm,I);ctx.fillRect(pad+i,top,step+.1,h);
  }
  ctx.strokeStyle='#758c96';ctx.lineWidth=1;ctx.strokeRect(pad,top,w,h);
  ctx.textAlign='center';ctx.font='600 10px ui-monospace,monospace';ctx.fillStyle='#e0edf0';ctx.strokeStyle='#9aafb8';
  for(let j=0;j<=4;j++){
    const x=pad+w*j/4,mm=(j/2-1)*range;
    ctx.beginPath();ctx.moveTo(x,bottom);ctx.lineTo(x,bottom+5);ctx.stroke();
    ctx.fillText(String(mm),x,bottom+18);
  }
  const x=pad+w*(xMm/range+1)/2;
  ctx.save();ctx.strokeStyle='#f8fafc';ctx.lineWidth=1.25;ctx.setLineDash([4,3]);ctx.beginPath();ctx.moveTo(x,top+2);ctx.lineTo(x,bottom);ctx.stroke();ctx.setLineDash([]);
  // Readable crosshair with an unambiguous centre rather than an opaque marker.
  ctx.strokeStyle='#102735';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x-7,(top+bottom)/2);ctx.lineTo(x+7,(top+bottom)/2);ctx.stroke();
  ctx.strokeStyle='#ffffff';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x-7,(top+bottom)/2);ctx.lineTo(x+7,(top+bottom)/2);ctx.stroke();
  ctx.fillStyle='#f8fafc';ctx.beginPath();ctx.moveTo(x-4,top);ctx.lineTo(x+4,top);ctx.lineTo(x,top+7);ctx.fill();ctx.restore();
}
function drawProfile(ctx:CanvasRenderingContext2D,width:number,height:number,p:YoungParams,range:number,xMm:number){
  const left=37,right=width-21,top=22,bottom=height-33,w=right-left,h=bottom-top;
  ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);ctx.font='600 10px ui-monospace,monospace';
  ctx.fillStyle='#334155';ctx.textAlign='left';ctx.fillText('I/I₀',6,13);
  for(let j=0;j<=4;j++){
    const x=left+w*j/4,mm=(j/2-1)*range;
    ctx.strokeStyle=j===2?'#a7bbc5':'#dfE7ed';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,top);ctx.lineTo(x,bottom);ctx.stroke();
    ctx.fillStyle='#475569';ctx.textAlign='center';ctx.fillText(String(mm),x,bottom+15);
  }
  for(let j=0;j<=2;j++){
    const yy=bottom-h*j/2;ctx.strokeStyle='#dce6eb';ctx.beginPath();ctx.moveTo(left,yy);ctx.lineTo(right,yy);ctx.stroke();
    ctx.fillStyle='#475569';ctx.textAlign='right';ctx.fillText(String(j/2),left-6,yy+3);
  }
  ctx.strokeStyle='#647c8b';ctx.strokeRect(left,top,w,h);
  ctx.save();ctx.beginPath();ctx.rect(left,top,w,h);ctx.clip();
  ctx.strokeStyle='#057c9e';ctx.lineWidth=1.65;ctx.lineJoin='round';ctx.beginPath();
  const n=Math.max(1400,Math.ceil(w*2));
  for(let j=0;j<=n;j++){
    const x=left+j/n*w,y=bottom-h*youngIntensity(p,-range+j/n*range*2);
    if(j===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
  }ctx.stroke();
  const cx=left+(xMm/range+1)*w/2,cy=bottom-h*youngIntensity(p,xMm);
  ctx.strokeStyle='#b45309';ctx.setLineDash([3,3]);ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(cx,top);ctx.lineTo(cx,bottom);ctx.stroke();ctx.setLineDash([]);
  ctx.fillStyle='#b45309';ctx.beginPath();ctx.arc(cx,cy,3,0,2*Math.PI);ctx.fill();ctx.restore();
  ctx.fillStyle='#334155';ctx.textAlign='right';ctx.fillText('x, мм',width-8,height-5);
}
export const YoungLab:React.FC=()=>{
  const [mode,setMode]=useSavedLabState<LabMode>('young','mode','free',draftSchemas.mode);
  const [free,setFree]=useSavedLabState<YoungParams>('young','free',DEFAULT,draftSchemas.free);
  const [showRays,setShowRays]=useState(true);
  const [range,setRange]=useSavedLabState('young','range',15,draftSchemas.range);
  const [xMm,setXmm]=useSavedLabState('young','xMm',0,draftSchemas.xMm);
  const [order,setOrder]=useSavedLabState('young','order',0,draftSchemas.order);
  const [recordsByMode,setRecordsByMode]=useSavedLabState<Record<LabMode,RecordRow[]>>('young','recordsByMode',{free:[],labwork:[]},recordsSchema);
  const records=recordsByMode[mode];
  function setRecords(update:RecordRow[]|((rows:RecordRow[])=>RecordRow[])) {
    setRecordsByMode(prev=>({...prev,[mode]:typeof update==='function'?update(prev[mode]):update}));
  }
  const [message,setMessage]=useState<{text:string;good:boolean}|null>(null);
  const inWork=mode==='labwork',params=inWork?WORK:free;
  const model=computeYoung(params),I=youngIntensity(params,xMm);
  const xSpan=records.length?Math.max(...records.map(r=>r.order))-Math.min(...records.map(r=>r.order)):0;
  const measuredLambda=records.length>=2?estimateYoungWavelengthNm(records[0],records[records.length-1],params.separationMm,params.distanceM):null;
  const reason=records.length<3||xSpan<4?'Запишите минимум три разных светлых полосы, между крайними должно быть не менее четырёх интервалов.':undefined;

  function clear(){setRecords([]);setMessage(null);setXmm(0);setOrder(0);}
  function preset(id:string){labAudio.playClick();setFree(CASES[id]??DEFAULT);setRange(id==='close'?5:id==='wide'?30:15);clear();}
  const blockedSlider=useRef<HTMLInputElement|null>(null);
  const allowSlider=()=>{blockedSlider.current=null;};
  const sliderInteraction={onPointerDown:allowSlider,onKeyDown:allowSlider};
  function change(p:Partial<YoungParams>,slider:HTMLInputElement){
    if(blockedSlider.current===slider)return;
    const next={...free,...p};
    if(next.wavelengthNm===free.wavelengthNm&&next.separationMm===free.separationMm&&next.distanceM===free.distanceM)return;
    // A parameter edit starts a new series: do not erase a journal merely
    // because a pupil brushed against a slider.
    if(records.length&&!window.confirm('Изменить параметры и начать новую серию? Текущие замеры будут удалены.')){
      blockedSlider.current=slider;return;
    }
    setFree(next);clear();
  }
  function selectX(v:number){setXmm(clampX(v,range));setMessage(null);}
  function record(){
    labAudio.playClick();
    const target=youngBrightPeak(params,order);
    if(!target||Math.abs(target.xMm)>range||target.intensity<.04){
      setMessage({good:false,text:'Эта полоса вне текущей шкалы или слишком слабая. Выберите другую полосу или расширьте шкалу.'});return;
    }
    // The tolerance corresponds to a finite reticle reading of the bright band.
    const tolerance=Math.max(.04,model.spacingMm*.115);
    if(Math.abs(xMm-target.xMm)>tolerance){
      setMessage({good:false,text:'Визир не совпадает со светлой полосой выбранного номера. Проверьте номер от центрального максимума (m = 0).'});return;
    }
    labAudio.playRecord();
    setRecords(prev=>[...prev.filter(row=>row.order!==order),{id:freshObservationId(),order,xMm,intensity:I}].sort((a,b)=>a.order-b.order));
    setMessage({good:true,text:`Положение полосы m = ${order} записано: ${fmt(xMm)} мм.`});
  }
  return <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
    <div className="flex min-w-0 flex-col gap-4 lg:col-span-7 xl:col-span-8">
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <LabWorkspaceToolbar gradeLabel="11 класс • Оптика" title="Интерференция света — опыт Юнга" mode={mode}
          onChangeMode={m=>{if(m===mode)return;labAudio.playClick();setMode(m);setRange(15);setMessage(null);setXmm(0);setOrder(0);}}
          presets={inWork?[]:PRESETS} onApplyPreset={preset} vectorLabel="Ход света"
          showVectors={showRays} onToggleVectors={()=>setShowRays(v=>!v)}
          onReset={()=>{labAudio.playClick();if(!inWork)setFree(DEFAULT);setRange(15);setShowRays(true);clear();}}/>
        <div className="relative h-[270px] sm:h-[350px] lg:h-[390px]">
          <MeasuredCanvas draw={(ctx,w,h)=>drawYoungRig(ctx,w,h,{params,showRays,reticleMm:xMm})} ariaLabel="3D-стенд: общий когерентный источник освещает две щели, на экране чередуются светлые и тёмные полосы."/>
        </div>
        <p className="border-t border-slate-200 px-4 py-2 text-[11px] text-slate-600">Геометрия стенда условная: щели увеличены, длинное оптическое плечо укорочено. Измеряйте полосы на шкале ниже. Ширина каждой щели {YOUNG_SLIT_WIDTH_UM} мкм.</p>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-center sm:grid-cols-4">
          <div><div className="text-[11px] text-slate-600">Расстояние L</div><div className="text-sm font-bold tabular-nums">{fmt(params.distanceM,2)} м</div></div>
          <div><div className="text-[11px] text-slate-600">Разнос щелей d</div><div className="text-sm font-bold tabular-nums">{fmt(params.separationMm,2)} мм</div></div>
          <div><div className="text-[11px] text-slate-600">Период Δx</div><div className="text-sm font-bold text-emerald-700">{inWork?'Измерьте':`≈ ${fmt(model.spacingMm)} мм`}</div></div>
          <div><div className="text-[11px] text-slate-600">Длина волны λ</div><div className="text-sm font-bold text-sky-700">{inWork?'Неизвестна':`${params.wavelengthNm} нм`}</div></div>
        </div>
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900"><Focus className="size-4 text-sky-700"/>Экран · Визир</h3>
          <div className="flex gap-1 text-xs" aria-label="Шкала экрана">
            {[5,15,SCREEN_HALF_MM].map(v=><button type="button" key={v} aria-pressed={range===v} onClick={()=>{setRange(v);setXmm(x=>clampX(x,v));setMessage(null);}} className={`rounded-md border px-2 py-1.5 ${range===v?'border-sky-600 bg-sky-50 font-bold text-sky-900':'border-slate-200 text-slate-600'}`}>±{v} мм</button>)}
          </div>
        </div>
        <div className="relative h-[150px] overflow-hidden rounded-lg">
          <MeasuredCanvas draw={(ctx,w,h)=>drawFringes(ctx,w,h,params,range,xMm)} ariaLabel="Интерференционные полосы с миллиметровой шкалой и подвижным визиром." onSelect={e=>{const rect=e.currentTarget.getBoundingClientRect();if(rect.width>36)selectX((2*(e.clientX-rect.left-18)/(rect.width-36)-1)*range);}}/>
        </div>
        <div className="mt-3 space-y-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-1 text-xs font-semibold text-slate-700">
            <label htmlFor="young-reticle">Положение визира x (мм)</label>
            <span className="tabular-nums text-sky-800">{fmt(xMm)} мм · I/I₀ = {I.toFixed(3)}</span>
          </div>
          <input id="young-reticle" type="range" aria-label="Положение визира, мм" min={-range} max={range} step={.01} value={xMm} onChange={e=>selectX(Number(e.target.value))} className="h-2 w-full accent-sky-700"/>
          <div className="flex flex-wrap gap-1.5">
            {[-.10,-.01,.01,.10].map(delta=><button key={delta} type="button" onClick={()=>selectX(xMm+delta)} className="rounded border border-slate-200 px-2 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100" aria-label={`Сместить визир на ${delta.toFixed(2)} мм`}>{delta>0?'+':''}{delta.toFixed(2)}</button>)}
            <button type="button" onClick={()=>selectX(0)} className="ml-auto rounded border border-slate-200 px-2 py-1.5 text-xs font-semibold text-slate-700"><RotateCcw className="mr-1 inline size-3" />К центру</button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">Номер полосы m
              <select aria-label="Номер светлой полосы" value={order} onChange={e=>{setOrder(Number(e.target.value));setMessage(null);}} className="rounded-md border border-slate-300 bg-white px-2 py-1.5">
                {Array.from({length:25},(_,i)=>i-12).map(m=><option key={m} value={m}>{m===0?'0 — центр':m>0?`+${m}`:m}</option>)}
              </select>
            </label>
            <button type="button" onClick={record} className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-800"><Plus className="size-4"/>Записать замер</button>
          </div>
          <p className="text-[11px] text-slate-600">Наведите визир на середину светлой полосы. Считайте положительные номера справа от центра, отрицательные слева. Клавиши шага уточняют координату.</p>
          {message&&<p role="status" className={`rounded-lg px-3 py-2 text-xs ${message.good?'bg-emerald-50 text-emerald-800':'bg-amber-50 text-amber-900'}`}>{message.text}</p>}
        </div>
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
        <h3 className="mb-2 flex items-center gap-1.5 text-sm font-bold"><Activity className="size-4 text-sky-700"/>Профиль интенсивности I(x)</h3>
        <div className="relative h-[185px] overflow-hidden rounded-lg border border-slate-200"><MeasuredCanvas draw={(ctx,w,h)=>drawProfile(ctx,w,h,params,range,xMm)} ariaLabel="График относительной интенсивности в зависимости от координаты x, мм. Оранжевая линия соответствует визиру."/></div>
        <p className="mt-2 text-[11px] text-slate-600">I₀ — интенсивность центрального максимума (нормировка I/I₀ = 1 в центре). Ширина отдельной щели создаёт плавную огибающую; интерференция двух когерентных волн формирует частые максимумы и минимумы.</p>
      </section>
    </div>
    <aside className="flex min-w-0 flex-col gap-4 lg:col-span-5 xl:col-span-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-3 text-sm font-bold">Параметры установки</h3>
        <div className="space-y-3 text-xs">
          {inWork ? <p className="rounded-lg bg-sky-50 p-3 text-slate-700">Используется неизвестный когерентный источник. Расстояние L = {WORK.distanceM} м и d = {WORK.separationMm} мм зафиксированы на время этой серии.</p> :
            <>
              <label className="block space-y-1"><span className="flex justify-between font-semibold">Длина волны λ <strong>{params.wavelengthNm} нм</strong></span>
                <input type="range" aria-label="Длина волны, нм" min={380} max={700} step={1} value={free.wavelengthNm} {...sliderInteraction} onChange={e=>change({wavelengthNm:Number(e.target.value)},e.currentTarget)} className="h-2 w-full accent-sky-700"/>
              </label>
              <label className="block space-y-1"><span className="flex justify-between font-semibold">Расстояние d между щелями <strong>{fmt(free.separationMm)} мм</strong></span>
                <input type="range" aria-label="Расстояние между щелями, мм" min={.15} max={.50} step={.01} value={free.separationMm} {...sliderInteraction} onChange={e=>change({separationMm:Number(e.target.value)},e.currentTarget)} className="h-2 w-full accent-sky-700"/>
              </label>
              <label className="block space-y-1"><span className="flex justify-between font-semibold">Расстояние L до экрана <strong>{fmt(free.distanceM)} м</strong></span>
                <input type="range" aria-label="Расстояние до экрана, м" min={.5} max={2} step={.05} value={free.distanceM} {...sliderInteraction} onChange={e=>change({distanceM:Number(e.target.value)},e.currentTarget)} className="h-2 w-full accent-sky-700"/>
              </label>
              <p className="text-[11px] text-slate-600">При смене параметров начинается новая серия замеров. Масштаб шкалы не меняет установку.</p>
            </>}
        </div>
      </section>
      {!inWork?<LiveFormulaCard items={[
        {label:'1. Период светлых полос (малые углы)',symbolic:'Δx ≈ λL / d',substituted:`(${free.wavelengthNm}·10⁻⁹ · ${fmt(free.distanceM)}) / (${fmt(free.separationMm)}·10⁻³)`,result:`${fmt(model.spacingMm,3)} мм`},
        {label:'2. Фазовый максимум m = 1 (точный угол)',symbolic:'x₁ = L·tan(arcsin(λ/d))',substituted:`1000 · ${fmt(free.distanceM)} · tan(arcsin(${free.wavelengthNm}·10⁻⁶ / ${fmt(free.separationMm)}))`,result:`${fmt(model.firstMaximumMm,3)} мм`},
        {label:'3. Первая нулевая огибающей',symbolic:'a·sinθ = λ',substituted:`θ = arcsin(λ/a), a = ${YOUNG_SLIT_WIDTH_UM} мкм; x = L·tanθ`,result:`${fmt(model.envelopeFirstMinimumMm)} мм`},
      ]}/>:<LabWorkPanel automaticSteps={[records.length>0,!reason,false]} automaticAnswerStep goal="Измерить пространственный период интерференционных полос и определить длину волны неизвестного света."
        steps={['Найдите и запишите первую светлую полосу. От центральной полосы (m = 0) считайте порядки вправо и влево.','Передвигайте визир по экрану и запишите минимум 3 светлые полосы, например m = −2, 0 и +2. Между крайними полосами — не менее 4 интервалов.','Вычислите средний период Δx = (x₂−x₁)/(m₂−m₁), затем λ ≈ Δx·d/L. Если Δx и d в мм, L в м: λ (нм) = 1000·Δx·d/L.']}
        targetLabel="Длина волны λ" targetUnit="нм" referenceValue={measuredLambda??0} tolerancePercent={2}
        disabledReason={reason} hintText="Используйте крайние строки измерений, учитывайте количество промежутков и переведите единицы."/>}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-2 flex items-center justify-between gap-2"><h3 className="text-sm font-bold">Таблица замеров</h3>
          {!!records.length&&<button type="button" onClick={()=>{setRecords([]);setMessage(null);}} aria-label="Очистить замеры" className="rounded border border-slate-200 p-1.5 text-slate-600"><Trash2 className="size-4"/></button>}
        </div>
        <div className="overflow-x-auto"><MeasurementTable labId="young" mode={mode} recordCount={records.length} contextLabel={`d = ${params.separationMm} мм; L = ${params.distanceM} м`} className="w-full text-left text-xs tabular-nums">
          <thead className="text-slate-600"><tr className="border-b border-slate-200"><th className="py-2">m</th><th>x, мм</th><th>I/I₀</th><th><span className="sr-only">Удаление</span></th></tr></thead>
          <tbody>{records.map(row=><tr data-measurement-row="true" data-measurement-id={row.id} key={row.order} className="border-b border-slate-100"><td className="py-2">{row.order}</td><td>{fmt(row.xMm)}</td><td>{row.intensity.toFixed(3)}</td><td><button type="button" aria-label={`Удалить замер m = ${row.order}`} onClick={()=>setRecords(prev=>prev.filter(r=>r.order!==row.order))} className="rounded p-1 text-slate-600 hover:bg-slate-100"><X className="size-3.5"/></button></td></tr>)}</tbody>
        </MeasurementTable></div>
        {!records.length&&<p className="py-3 text-xs text-slate-600">Пока нет замеров — воспользуйтесь визиром на экране.</p>}
        {records.length>1&&<p className="mt-2 text-xs text-slate-600">Между крайними замерами: {xSpan} интервалов. Координаты записаны в миллиметрах.</p>}
      </section>
    </aside>
  </div>;
};
