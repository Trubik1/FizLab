import { MeasurementTable } from '../../components/common/MeasurementTable';
import { useSavedLabState } from '../../utils/useSavedLabState';
import { freshObservationId } from '../classical/observationId';
import type { DraftSchema } from '../../utils/savedLabStorage';
import { dispersion as draftSchemas } from '../../utils/generatedDraftSchemas';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import { BookOpen, Box, Crosshair, Triangle as PrismIcon, Target, Trash2 } from 'lucide-react';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { DISPERSION_LINES, RED_NM, VIOLET_NM, tracePrism, angularSpread, refractiveIndex, screenForRays, type PrismParams, type Glass, type PrismRay } from '../../physics/dispersion';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';
import { drawDispersionBench,wavelengthColor } from './DispersionScene';

type Target='red'|'violet';
const TARGETS:Record<Target,{nm:number;label:string;css:string}>={red:{nm:RED_NM,label:'Красный',css:'#ef574c'},violet:{nm:VIOLET_NM,label:'Фиолетовый',css:'#a18aff'}};
const DEFAULT:PrismParams={glass:'BK7',apexDeg:60,incidenceDeg:50};
const PRESETS:LabPreset[]=[
 {id:'standard',label:'Обычная дисперсия',description:'A = 60°, i = 50°: красный и фиолетовый выходят из призмы.'},
 {id:'flint',label:'Сильная дисперсия',description:'Тот же угол падения, но заметно более сильная дисперсия.'},
 {id:'mixed',label:'Часть спектра — ПВО',description:'Красный выходит, для коротких волн на второй грани ПВО.'},
 {id:'tir',label:'Полное отражение',description:'Уменьшение угла падения даёт полное внутреннее отражение на второй грани.'},
];
interface AngleRecord {id?:string;target:Target;angle:number;context:string}
const angleRecordsSchema:DraftSchema={array:{object:{...draftSchemas.records.array.object,id:'string'},optional:['id']}};
const one=(x:number)=>x.toFixed(1);
function Slider({label,value,min,max,step,unit,onChange}:{label:string;value:number;min:number;max:number;step:number;unit:string;onChange:(v:number)=>void|boolean}){
 const blocked=useRef(false);
 const allow=()=>{blocked.current=false;};
 return <label className="block">
  <span className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700"><span>{label}</span><output className="font-mono-tech font-bold text-sky-700">{Number(value.toFixed(2))} {unit}</output></span>
  <input aria-label={label} type="range" min={min} max={max} step={step} value={value} onPointerDown={allow} onKeyDown={allow} onChange={e=>{if(!blocked.current&&onChange(Number(e.target.value))===false)blocked.current=true;}} className="mt-2 h-2 w-full cursor-pointer accent-sky-600"/>
 </label>;
}
function AngleMeter({rays,lo,hi,reticle,target,enabled,onChange}:{rays:PrismRay[];lo:number;hi:number;reticle:number;target:Target;enabled:boolean;onChange?:(value:number)=>void}){
 const pointer=useRef<number|null>(null);
 const move=(e:React.PointerEvent<SVGSVGElement>)=>{const rect=e.currentTarget.getBoundingClientRect();if(!onChange||rect.width<=0)return;const viewX=(e.clientX-rect.left)*360/rect.width;onChange(Math.round(Math.max(lo,Math.min(hi,lo+(viewX-16)/328*(hi-lo)))*10)/10);};
 const end=(e:React.PointerEvent<SVGSVGElement>)=>{if(pointer.current!==e.pointerId)return;pointer.current=null;if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);};
 const map=(v:number)=>16+(v-lo)/(hi-lo)*328;
 const red=rays.find(r=>r.wavelengthNm===RED_NM)!,violet=rays.find(r=>r.wavelengthNm===VIOLET_NM)!;
 const passing=rays.filter(r=>r.deviationDeg!==null);
 const tickStep=(hi-lo)>40?10:(hi-lo)>14?5:(hi-lo)>6?2:1;
 const first=Math.ceil(lo/tickStep)*tickStep;
 return <svg role="img" aria-label={enabled?'Калиброванный угломер. Цветные линии показывают реальные направления лучей; белый визир перемещается.':'Нет проходящих лучей на угломере'} viewBox="0 0 360 94" className={`block w-full ${onChange?'cursor-ew-resize touch-none select-none':''}`}
   onPointerDown={e=>{if(!onChange||pointer.current!==null||e.button!==0)return;pointer.current=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);move(e);}}
   onPointerMove={e=>{if(pointer.current===e.pointerId)move(e);}} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
   <rect width="360" height="94" rx="8" fill="#142838"/>
   <rect x="13" y="27" width="334" height="37" rx="4" fill="#0b1928" stroke="#3d6174"/>
   {enabled&&passing.map(r=><line key={r.wavelengthNm} x1={map(r.deviationDeg!)} x2={map(r.deviationDeg!)} y1="29" y2="61" stroke={wavelengthColor(r.wavelengthNm)} opacity=".58" strokeWidth=".9"/>)}
   {[red,violet].map((r,i)=>r.deviationDeg!==null&&<g key={r.wavelengthNm}><line x1={map(r.deviationDeg)} x2={map(r.deviationDeg)} y1="24" y2="62" stroke={i?'#c4a8ff':'#ff8574'} strokeWidth={target===(i?'violet':'red')?2.6:1.6}/><text x={Math.max(25,Math.min(335,map(r.deviationDeg)))} y={i?20:11} textAnchor="middle" fontSize="9" fontWeight="bold" fill={i?'#c4a8ff':'#ff9b8e'}>{r.wavelengthNm} нм</text></g>)}
   {Array.from({length:Math.max(0,Math.floor((hi-first)/tickStep)+1)},(_,i)=>first+i*tickStep).map(n=><g key={n}><line x1={map(n)} x2={map(n)} y1="63" y2="70" stroke="#89a7b7"/><text x={map(n)} y="83" textAnchor="middle" fontSize="10" fill="#c4d8e2">{n}°</text></g>)}
   {enabled?<g><line x1={map(reticle)} x2={map(reticle)} y1="28" y2="63" stroke="#ffffff" strokeWidth="1.5" strokeDasharray="3 2"/><path d={`M ${map(reticle)-5} 26 L ${map(reticle)+5} 26 L ${map(reticle)} 33 Z`} fill="#e9f4fb"/></g>:<text x="180" y="50" textAnchor="middle" fontSize="11" fill="#c0d3de">Нет выходящих лучей</text>}
 </svg>;
}

export const DispersionLab:React.FC=()=>{
 const [mode,setMode]=useSavedLabState<LabMode>('dispersion','mode','free',draftSchemas.mode);
 const [paramsByMode,setParamsByMode]=useSavedLabState<Record<LabMode,PrismParams>>('dispersion','paramsByMode',{free:DEFAULT,labwork:DEFAULT},draftSchemas.paramsByMode);
 const params=paramsByMode[mode];
 const [distance,setDistance]=useSavedLabState('dispersion','distance',2.6,draftSchemas.distance);
 const [spatial,setSpatial]=useState(true);
 const [showLabels,setShowLabels]=useState(true);
 const [targets,setTargets]=useSavedLabState<Record<LabMode,Target>>('dispersion','targets',{free:'red',labwork:'red'},draftSchemas.targets);
 const target=targets[mode];
 const setTarget=(value:Target)=>setTargets(prev=>({...prev,[mode]:value}));
 const [records,setRecords]=useSavedLabState<AngleRecord[]>('dispersion','records',[],angleRecordsSchema);
 const rays=useMemo(()=>DISPERSION_LINES.map(w=>tracePrism(params,w)),[params]);
 const red=rays.find(r=>r.wavelengthNm===RED_NM)!,violet=rays.find(r=>r.wavelengthNm===VIOLET_NM)!;
 const spread=angularSpread(red,violet);
 const values=rays.map(r=>r.deviationDeg).filter((x):x is number=>x!==null);
 const lo=values.length?Math.max(-90,Math.floor(Math.min(...values)-Math.max(1.5,(Math.max(...values)-Math.min(...values))*.15))):0;
 const hi=values.length?Math.ceil(Math.max(...values)+Math.max(1.5,(Math.max(...values)-Math.min(...values))*.15)):90;
 const [cursors,setCursors]=useSavedLabState<Record<LabMode,number>>('dispersion','cursors',{free:39,labwork:39},draftSchemas.cursors);
 const setCursor=(value:number)=>setCursors(prev=>({...prev,[mode]:value}));
 const reticle=Math.max(lo,Math.min(hi,cursors[mode]));
 const targetRay=target==='red'?red:violet;
 const aligned=targetRay.deviationDeg!==null&&Math.abs(reticle-targetRay.deviationDeg)<=.11;
 const context=`${mode}:${params.glass}|${params.apexDeg}|${params.incidenceDeg}`;
 const active=records.filter(r=>r.context===context);
 const redMeasured=active.find(r=>r.target==='red'),violetMeasured=active.find(r=>r.target==='violet');
 const screen=screenForRays(rays,distance);
 const nValues=DISPERSION_LINES.map(w=>refractiveIndex(params.glass,w));
 const tirCount=rays.filter(r=>r.status==='tir').length;
 const outputStatus=tirCount===rays.length?'Полное внутреннее отражение':tirCount>0?'Часть цветов отражается':'Спектр выходит из призмы';
 const containerRef=useRef<HTMLDivElement|null>(null),canvasRef=useRef<HTMLCanvasElement|null>(null);
 useEffect(()=>{
   const container=containerRef.current,canvas=canvasRef.current,ctx=canvas?.getContext('2d');
   if(!container||!canvas||!ctx)return;
   const draw=()=>{const width=Math.floor(container.clientWidth),height=Math.floor(container.clientHeight);if(!width||!height)return;const dpr=Math.min(2,window.devicePixelRatio||1);canvas.width=width*dpr;canvas.height=height*dpr;canvas.style.width=`${width}px`;canvas.style.height=`${height}px`;ctx.setTransform(dpr,0,0,dpr,0,0);drawDispersionBench(ctx,width,height,params,rays,distance,spatial,showLabels);};
   draw();const observer=new ResizeObserver(draw);observer.observe(container);return()=>observer.disconnect();
 },[params,rays,distance,spatial,showLabels]);
 const clearCurrent=()=>setRecords(prev=>prev.filter(row=>!row.context.startsWith(`${mode}:`)));
 const change=(next:PrismParams,confirmed=false)=>{
   if(!confirmed&&next.glass===params.glass&&next.apexDeg===params.apexDeg&&next.incidenceDeg===params.incidenceDeg)return;
   // Toolbar resets/presets already confirm; a direct parameter change must
   // independently protect readings before replacing the entire mode's series.
   if(!confirmed&&records.some(row=>row.context.startsWith(`${mode}:`))&&!window.confirm('Изменить параметры и начать новую серию? Текущие замеры будут удалены.'))return false;
   setParamsByMode(prev=>({...prev,[mode]:next}));clearCurrent();setTarget('red');const m=tracePrism(next,550);setCursor(m.deviationDeg===null?39:Math.round(m.deviationDeg));
 };
 const preset=(id:string)=>{labAudio.playClick();change(id==='flint'?{...DEFAULT,glass:'F2'}:id==='tir'?{...DEFAULT,incidenceDeg:20}:id==='mixed'?{...DEFAULT,incidenceDeg:30}:DEFAULT,true);};
 const recordAngle=()=>{
   if(!aligned)return;
   labAudio.playRecord();setRecords(prev=>[{id:freshObservationId(),target,angle:Number(reticle.toFixed(1)),context},...prev.filter(r=>r.target!==target||r.context!==context)]);
 };
 return <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
  <div className="flex min-w-0 flex-col gap-4 lg:col-span-7 xl:col-span-8">
   <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
    <LabWorkspaceToolbar gradeLabel="11 класс • Волновая оптика" title="Дисперсия света в призме" mode={mode} onChangeMode={m=>{labAudio.playClick();setMode(m);}} presets={PRESETS} onApplyPreset={preset} showVectors={showLabels} vectorLabel="Подписи и нормали" onToggleVectors={()=>setShowLabels(v=>!v)} onReset={()=>{preset('standard');setDistance(2.6);setSpatial(true);setShowLabels(true);}}/>
    <div ref={containerRef} className="relative h-[350px] w-full overflow-hidden sm:h-[410px] xl:h-[470px]">
     <canvas ref={canvasRef} className="block h-full w-full" role="img" aria-label="Белый свет из коллиматора, прозрачная призма и лучи разных длин волн к экрану"/>
    </div>
    <div className="flex flex-wrap items-center gap-2 border-t border-slate-600/60 bg-[#152736] px-3 py-2.5 text-xs text-slate-200">
     <span className="mr-auto font-semibold text-slate-300">Ракурс</span>
     <button type="button" aria-pressed={spatial} onClick={()=>setSpatial(true)} className={`inline-flex min-h-8 items-center gap-1 rounded-md px-3 font-bold ${spatial?'bg-slate-100 text-slate-950':'bg-slate-700 text-slate-100'}`}><Box size={13}/> 3D-стенд</button>
     <button type="button" aria-pressed={!spatial} onClick={()=>setSpatial(false)} className={`min-h-8 rounded-md px-3 font-bold ${!spatial?'bg-slate-100 text-slate-950':'bg-slate-700 text-slate-100'}`}>Схема сверху</button>
    </div>
    <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50 px-3 py-3 text-center sm:grid-cols-4">
     <div className="p-1"><p className="text-[11px] font-medium text-slate-600">n красного</p><p className="font-mono-tech text-sm font-bold text-red-700">{red.n.toFixed(4)}</p></div>
     <div className="p-1"><p className="text-[11px] font-medium text-slate-600">n фиолетового</p><p className="font-mono-tech text-sm font-bold text-indigo-700">{violet.n.toFixed(4)}</p></div>
     <div className="p-1"><p className="text-[11px] font-medium text-slate-600">Разность отклонений Δδ</p><p className="font-mono-tech text-sm font-bold text-slate-900">{mode==='labwork'?'Измерь':spread===null?'—':`${spread.toFixed(2)}°`}</p></div>
     <div className="p-1"><p className="text-[11px] font-medium text-slate-600">Выходная грань</p><p className="text-xs font-bold text-slate-800">{outputStatus}</p></div>
    </div>
    <p className="border-t border-slate-100 px-4 py-2 text-[11px] leading-relaxed text-slate-600">{screen?`${screen.hits.filter(h=>h.onScreen).length} из ${rays.length} модельных лучей попадают на экран. Экран автоматически ориентирован перпендикулярно опорному лучу. L дано в высотах призмы.`:'На вторую грань падают лучи, отражённые обратно в стекло; экран не освещён.'} Идеальная модель без потерь на входной поверхности; после ПВО путь показан до следующей грани.</p>
   </section>
   <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
    <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-900"><Crosshair className="h-4 w-4 text-sky-700"/> Виртуальный угломер</h3>
    <p className="mb-3 text-xs leading-relaxed text-slate-600">Угловая шкала увеличена отдельно от 3D-стенда. Лучи перенесены параллельно к общей точке: δ — угол между входящим и выходящим направлениями.</p>
    <div className="mb-3 grid grid-cols-2 gap-2">
     {(Object.keys(TARGETS) as Target[]).map(key=><button type="button" key={key} aria-pressed={key===target} onClick={()=>setTarget(key)} className={`min-h-10 rounded-lg border px-2 text-xs font-bold ${key===target?'border-sky-600 bg-sky-50':'border-slate-200 bg-white'}`}><span aria-hidden="true" className="mr-1 inline-block size-2 rounded-full" style={{background:TARGETS[key].css}}/>{TARGETS[key].label} {TARGETS[key].nm} нм</button>)}
    </div>
    <AngleMeter key={`${context}:${target}`} rays={rays} lo={lo} hi={hi} reticle={reticle} target={target} enabled={values.length>0} onChange={targetRay.deviationDeg!==null?setCursor:undefined}/>
    {targetRay.deviationDeg!==null&&<p className="mt-1 text-[11px] text-slate-600">Передвиньте белый визир пальцем по шкале; ползунок ниже позволяет настроить угол точнее.</p>}
    <div className="mt-3 space-y-2">
      <label className="block">
       <span className="flex justify-between gap-2 text-xs font-bold text-slate-700"><span>Визир δ</span><output className="font-mono-tech text-sky-700">{reticle.toFixed(1)}°</output></span>
       <input aria-label="Визир угломера" type="range" min={lo} max={hi} step={.1} value={reticle} disabled={targetRay.deviationDeg===null} onChange={e=>setCursor(Number(e.target.value))} className="mt-3 h-2 w-full cursor-pointer accent-sky-600 disabled:opacity-40"/>
      </label>
      <div className="flex items-center justify-between gap-2">
       <span className={`text-xs leading-relaxed ${aligned?'text-emerald-700':'text-slate-600'}`}>{targetRay.deviationDeg===null?'У этого цвета нет выходящего луча':aligned?'Визир совмещён с лучом':'Совмести визир с выбранной цветной линией'}</span>
       <button type="button" disabled={!aligned} onClick={recordAngle} className="min-h-10 shrink-0 rounded-lg bg-sky-700 px-3 text-xs font-bold text-white disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-600"><Target size={13} className="mr-1 inline"/>Записать угол</button>
      </div>
    </div>
   </section>
   <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
    <h3 className="mb-1 text-sm font-bold text-slate-900">Нормальная дисперсия n(λ)</h3>
    <p className="mb-2 text-xs text-slate-600">Расчётная зависимость показателя преломления для стекла {params.glass}; λ в нм.</p>
    <LiveChartCanvas mode="waveform" samples={nValues} times={DISPERSION_LINES} xLabel="λ, нм" unitLabel="n" minVal={Math.min(...nValues)-.002} maxVal={Math.max(...nValues)+.002}/>
   </section>
  </div>
  <aside className="flex min-w-0 flex-col gap-4 lg:col-span-5 xl:col-span-4">
   <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
    <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900"><PrismIcon size={16} className="text-sky-700"/> Параметры призмы</h3>
    <div><p className="mb-2 text-xs font-semibold text-slate-700">Оптическое стекло</p><div className="grid grid-cols-2 gap-2">{(['BK7','F2'] as Glass[]).map(glass=><button type="button" aria-pressed={params.glass===glass} key={glass} onClick={()=>change({...params,glass})} className={`min-h-10 rounded-lg border py-2 text-xs font-bold ${params.glass===glass?'border-sky-600 bg-sky-50 text-sky-800':'border-slate-200 bg-white text-slate-700'}`}>{glass==='BK7'?'Крон BK7':'Флинт F2'}</button>)}</div></div>
    <Slider label="Угол призмы A" value={params.apexDeg} min={40} max={65} step={1} unit="°" onChange={apexDeg=>change({...params,apexDeg})}/>
    <Slider label="Угол падения i" value={params.incidenceDeg} min={0} max={80} step={1} unit="°" onChange={incidenceDeg=>change({...params,incidenceDeg})}/>
    <Slider label="Расстояние до экрана L" value={distance} min={1.4} max={4} step={.1} unit="h" onChange={setDistance}/>
   </section>
   {mode==='free'?<LiveFormulaCard items={[
    {label:`1. Закон Снелля на входе (${targetRay.wavelengthNm} нм)`,symbolic:'sin i = n · sin r₁',substituted:`r₁ = arcsin(sin ${params.incidenceDeg}° / ${targetRay.n.toFixed(4)})`,result:`r₁ = ${targetRay.r1Deg.toFixed(2)}°`,accentClass:'text-sky-700'},
    {label:'2. Вторая грань',symbolic:'r₂ = A − r₁; sin e = n sin r₂',substituted:`r₂ = ${params.apexDeg}° − ${targetRay.r1Deg.toFixed(2)}°`,result:targetRay.exitAngleDeg===null?`ПВО: r₂ = ${targetRay.r2Deg.toFixed(2)}°; крит. угол ${targetRay.criticalDeg.toFixed(2)}°`:`e = ${targetRay.exitAngleDeg.toFixed(2)}°`,accentClass:'text-emerald-700'},
    {label:'3. Отклонение луча',symbolic:'δ = i + e − A',substituted:targetRay.exitAngleDeg===null?'Выходящего луча на второй грани нет':`${params.incidenceDeg}° + ${targetRay.exitAngleDeg.toFixed(2)}° − ${params.apexDeg}°`,result:targetRay.deviationDeg===null?'—':`${targetRay.deviationDeg.toFixed(2)}°`,accentClass:'text-sky-700'},
    {label:'4. Угловая дисперсия',symbolic:'Δδ = |δф − δк|',substituted:red.deviationDeg===null||violet.deviationDeg===null?'Оба выбранных луча должны выйти':`|${violet.deviationDeg.toFixed(2)}° − ${red.deviationDeg.toFixed(2)}°|`,result:spread===null?'—':`${spread.toFixed(2)}°`,accentClass:'text-indigo-700'},
   ]}/>
   :<LabWorkPanel automaticSteps={[spread!==null,!!redMeasured,!!violetMeasured,false]} automaticAnswerStep goal="Измерить угловую дисперсию призмы: разность отклонений красного (650 нм) и фиолетового (405 нм) лучей."
    steps={['Установите стекло BK7 или F2 и параметры, при которых обе цветные линии выходят на экран угломера.','Выберите красный луч. Совместите визир с его линией и запишите угол δк.','Переключите на фиолетовый, совместите визир с новой линией, запишите δф.','Вычислите |δф − δк| в градусах.']}
    targetLabel="Разность отклонений Δδ" targetUnit="°" referenceValue={redMeasured&&violetMeasured?Math.abs(violetMeasured.angle-redMeasured.angle):0} absoluteTolerance={.11} hintText="Вычти измеренный угол красного луча из угла фиолетового. Не складывай углы падения."
    disabledReason={spread===null?'Нужны два выходящих луча. Измени угол падения или стекло.':!redMeasured||!violetMeasured?'Сначала измерь оба угла визиром и запиши их.':undefined}/>}
   <section data-retained-measurements={records.some(row=>row.context.startsWith(`${mode}:`))} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
    <div className="mb-3 flex justify-between gap-2"><h3 className="text-sm font-bold text-slate-900">Таблица измерений</h3><button aria-label="Очистить таблицу измерений" type="button" onClick={clearCurrent} disabled={!active.length} className="rounded-lg border border-slate-200 p-1.5 text-slate-600 disabled:opacity-40"><Trash2 size={15}/></button></div>
    <MeasurementTable labId="dispersion" mode={mode} recordCount={active.length} omitLastColumn={false} contextLabel={`A = ${params.apexDeg}°; i = ${params.incidenceDeg}°; стекло ${params.glass}`} className="w-full text-left text-xs"><thead><tr className="border-b border-slate-200 text-slate-500"><th className="py-2">Цвет</th><th className="py-2">λ, нм</th><th className="py-2 text-right">δ, °</th></tr></thead><tbody>{(Object.keys(TARGETS) as Target[]).map(key=>{const row=active.find(r=>r.target===key);return <tr data-measurement-row={Boolean(row)} data-measurement-id={row?.id} key={key} className="border-b border-slate-100"><td className="py-2">{TARGETS[key].label}</td><td className="font-mono-tech">{TARGETS[key].nm}</td><td className="text-right font-mono-tech font-bold">{row?one(row.angle):'—'}</td></tr>;})}</tbody></MeasurementTable>
    <p className="mt-2 text-[11px] text-slate-600">A = {params.apexDeg}°, i = {params.incidenceDeg}°, стекло {params.glass}. Изменение параметров начинает новое измерение.</p>
   </section>
   <section className="rounded-2xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-600 shadow-sm">
    <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-900"><BookOpen size={15} className="text-sky-700"/> Почему образуется спектр?</h3>
    <p>Белый свет состоит из волн разных длин. Для BK7 и F2 показатель n больше у коротких волн, поэтому фиолетовый луч обычно отклоняется сильнее красного. При превышении критического угла на второй грани возникает полное внутреннее отражение.</p>
    <p className="mt-2">n(λ) рассчитан по уравнению Зельмейера с табличными коэффициентами SCHOTT BK7 и F2 (λ в мкм). Модель не учитывает френелевские потери и поглощение.</p>
   </section>
  </aside>
 </div>;
};
