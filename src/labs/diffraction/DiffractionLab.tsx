import { graspSlitPlate } from './plateDrag';
import type { Camera } from '../optical3d/project';
import { MeasurementTable } from '../../components/common/MeasurementTable';
import { useSavedLabState } from '../../utils/useSavedLabState';
import type { DraftSchema } from '../../utils/savedLabStorage';
import { diffraction as draftSchemas } from '../../utils/generatedDraftSchemas';
import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Eye, Plus, Ruler, Trash2, X } from 'lucide-react';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { evaluateAnswer, parseMeasurement, type AnswerEvaluation } from '../../physics/answerValidation';
import {
  apparentSpectralPositionCm, completedSchoolDistances, meanBilateralDisplacementCm,
  meanSchoolEdgeWavelength, gratingMarkToDensity, isModeledGratingDensity, type GratingMarkUnit, schoolGratingPeriodNm, SCHOOL_PLATE_HALF_CM,
  SCHOOL_RED_NM, SCHOOL_VIOLET_NM, type SchoolSpectralEdge, type SchoolSpectralMeasurement,
} from '../../physics/diffraction';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';
import { drawEyeView, drawSchoolBench, type EyeGeometry, type Reticles } from './DiffractionScene';

const HALF=SCHOOL_PLATE_HALF_CM;
const PRESETS:LabPreset[]=[
  {id:'school',label:'Прибор · 50 см',description:'Белый свет, расстояние 50 см'},
  {id:'closer',label:'Повторный замер · 40 см',description:'Сдвинуть пластинку к решётке на 10 см'},
];
type View='eye'|'bench';
type Side='left'|'right';
type MoveFlags=Record<SchoolSpectralEdge,Record<Side,boolean>>;
type MarkerState=Record<SchoolSpectralEdge,Reticles>;
const initialMarkers=():MarkerState=>({violet:{left:1,right:1},red:{left:1,right:1}});
const initialFlags=():MoveFlags=>({violet:{left:false,right:false},red:{left:false,right:false}});
const edgeLabel=(e:SchoolSpectralEdge)=>e==='violet'?'Фиолетовый':'Красный';
const edgeNm=(e:SchoolSpectralEdge)=>e==='violet'?SCHOOL_VIOLET_NM:SCHOOL_RED_NM;
const fmt=(n:number,d=1)=>n.toFixed(d).replace('.',',');
const densityText=(n:number)=>String(Number(n.toFixed(4))).replace('.',',');
const periodText=(n:number)=>fmt(n,2).replace(/,00$/,'');
const schoolRecordSchema:DraftSchema={object:{...draftSchemas.recordsByMode.object.free.array.object,id:'string'},optional:['id']};
const schoolRecordsSchema:DraftSchema={object:{free:{array:schoolRecordSchema},labwork:{array:schoolRecordSchema}}};
const newMeasurementId=()=>globalThis.crypto?.randomUUID?.()??`${Date.now()}-${Math.random().toString(36).slice(2)}`;
interface WorkResult {violet:AnswerEvaluation;red:AnswerEvaluation;measurementsGood:boolean}
interface ReticleSliderProps {side:Side; value:number; onChange:(v:number)=>void;}
const ReticleSlider:React.FC<ReticleSliderProps>=({side,value,onChange})=>{
  const name=side==='left'?'Левый визир x₋, см':'Правый визир x₊, см';
  const sign=side==='left'?'−':'+';
  return <div className="min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-2">
    <div className="flex items-center justify-between gap-1.5 text-xs font-semibold text-slate-700">
      <label>{side==='left'?'Левый визир':'Правый визир'}</label><span className="font-mono-tech text-sky-800">{sign}{fmt(value)} см</span>
    </div>
    <div className="mt-1 flex items-center gap-2">
      <button type="button" onClick={()=>onChange(value-.1)} aria-label={side==='left'?'Левый визир: уменьшить отсчёт':'Правый визир: уменьшить отсчёт'} className="grid size-8 shrink-0 place-items-center rounded border border-slate-300 text-base font-bold text-slate-700">−</button>
      <input type="range" min={0} max={HALF} step={.1} aria-label={name} aria-valuetext={sign+fmt(value)+' см'} value={value} onChange={e=>onChange(Number(e.target.value))} className="min-w-0 flex-1 accent-sky-700"/>
      <button type="button" onClick={()=>onChange(value+.1)} aria-label={side==='left'?'Левый визир: увеличить отсчёт':'Правый визир: увеличить отсчёт'} className="grid size-8 shrink-0 place-items-center rounded border border-slate-300 text-base font-bold text-slate-700">+</button>
    </div>
  </div>;
};

export const DiffractionLab:React.FC=()=>{
  const [mode,setMode]=useSavedLabState<LabMode>('diffraction','mode','free',draftSchemas.mode),working=mode==='labwork';
  const [view,setView]=useState<View>('eye');
  const [fineOpen,setFineOpen]=useState(false);
  const [magnify,setMagnify]=useState(false);
  const [freeL,setFreeL]=useSavedLabState('diffraction','freeL',50,draftSchemas.freeL),[labL,setLabL]=useSavedLabState('diffraction','labL',50,draftSchemas.labL);
  const [freeN,setFreeN]=useSavedLabState('diffraction','freeN',100,draftSchemas.freeN),[freeM,setFreeM]=useSavedLabState('diffraction','freeM',1,draftSchemas.freeM);
  const [labN,setLabN]=useSavedLabState('diffraction','labGratingDensity',100,{number:[50,150]});
  const L=working?labL:freeL,N=working?labN:freeN,m=working?1:Math.min(2,freeM);
  const zoom=m===1&&magnify;
  const [mark,setMark]=useState('');
  const [markUnit,setMarkUnit]=useState<GratingMarkUnit>('lines/mm');
  const [markMessage,setMarkMessage]=useState('');
  const markValue=parseMeasurement(mark);
  const markDensity=markValue===null?null:gratingMarkToDensity(markValue,markUnit);
  const [showMarkers,setShowMarkers]=useState(true),[showLight,setShowLight]=useState(false);
  const [edge,setEdge]=useSavedLabState<SchoolSpectralEdge>('diffraction','edge','violet',draftSchemas.edge);
  const [markers,setMarkers]=useSavedLabState<MarkerState>('diffraction','markers',initialMarkers,draftSchemas.markers);
  const [moved,setMoved]=useSavedLabState<MoveFlags>('diffraction','moved',initialFlags,draftSchemas.moved);
  const [recordsByMode,setRecordsByMode]=useSavedLabState<Record<LabMode,SchoolSpectralMeasurement[]>>('diffraction','recordsByMode',{free:[],labwork:[]},schoolRecordsSchema);
  const records=recordsByMode[mode].filter(r=>r.linesPerMm===N);
  const [violetAnswer,setVioletAnswer]=useSavedLabState('diffraction','violetAnswer','',draftSchemas.violetAnswer),[redAnswer,setRedAnswer]=useSavedLabState('diffraction','redAnswer','',draftSchemas.redAnswer);
  const [checkedAttempt,setCheckedAttempt]=useSavedLabState<string|null>('diffraction','checkedAttempt',null,{anyOf:['null','string']});
  const completeDistances=completedSchoolDistances(records);
  const ready=completeDistances.length>=2;
  const pairReady=moved[edge].left&&moved[edge].right&&markers[edge].left>0&&markers[edge].right>0;
  const periodNm=schoolGratingPeriodNm(N);
  const selectedV=apparentSpectralPositionCm(SCHOOL_VIOLET_NM,N,L,m);
  const selectedR=apparentSpectralPositionCm(SCHOOL_RED_NM,N,L,m);
  const centerMarker=meanBilateralDisplacementCm(-markers[edge].left,markers[edge].right);
  const canvasRef=useRef<HTMLCanvasElement>(null),containerRef=useRef<HTMLDivElement>(null);
  const geometry=useRef<EyeGeometry|null>(null),dragging=useRef<{id:number;side:Side}|null>(null);
  const benchCamera=useRef<Camera|null>(null);
  const plateDrag=useRef<{id:number;startX:number;distanceAt:(dx:number)=>number}|null>(null);
  const finishDrag=(e:React.PointerEvent<HTMLCanvasElement>)=>{
    if(dragging.current?.id!==e.pointerId && plateDrag.current?.id!==e.pointerId)return;
    dragging.current=null;plateDrag.current=null;
    if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
  };
  const ensureEye=()=>{setView('eye');setShowMarkers(true);};
  const clearMoves=()=>{setMoved(initialFlags());setCheckedAttempt(null);};
  const changeL=(d:number)=>{const value=Math.min(50,Math.max(20,d));(working?setLabL:setFreeL)(value);clearMoves();};
  const applyMark=(density:number)=>{
    if(!isModeledGratingDensity(density))return;
    if(density!==labN){
      setLabN(density);clearMoves();setVioletAnswer('');setRedAnswer('');
      setMarkers(initialMarkers());
    }
    setMarkMessage(`Виртуальная решётка: ${densityText(density)} штр/мм. Другие серии сохранены.`);
  };
  const moveMarker=(side:Side,value:number)=>{
    const q=Math.max(0,Math.min(HALF,Math.round(value*10)/10));
    setMarkers(prev=>({...prev,[edge]:{...prev[edge],[side]:q}}));
    setMoved(prev=>({...prev,[edge]:{...prev[edge],[side]:true}}));setShowMarkers(true);
  };
  const changeMode=(next:LabMode)=>{
    if(next===mode)return;
    labAudio.playClick();setMode(next);setCheckedAttempt(null);ensureEye();setEdge('violet');setMarkers(initialMarkers());setMoved(initialFlags());
  };
  const applyPreset=(id:string)=>{
    labAudio.playClick();if(!working){setFreeN(100);setFreeM(1);}
    changeL(id==='closer'?40:50);ensureEye();
  };
  const reset=()=>{
    (working?setLabL:setFreeL)(50);if(!working){setFreeN(100);setFreeM(1);}
    setEdge('violet');setMarkers(initialMarkers());clearMoves();
    setRecordsByMode(prev=>({...prev,[mode]:[]}));
    if(working){setLabN(100);setMark('');setMarkMessage('');setVioletAnswer('');setRedAnswer('');}
    setShowLight(false);ensureEye();
  };
  useEffect(()=>{
    const cv=canvasRef.current,host=containerRef.current;if(!cv||!host)return;
    const ctx=cv.getContext('2d');if(!ctx)return;
    const draw=()=>{
      const width=Math.max(1,Math.floor(host.clientWidth)),height=Math.max(1,Math.floor(host.clientHeight));
      if(width<120||height<160)return;const dpr=Math.min(window.devicePixelRatio||1,2);
      cv.width=Math.floor(width*dpr);cv.height=Math.floor(height*dpr);cv.style.width=width+'px';cv.style.height=height+'px';ctx.setTransform(dpr,0,0,dpr,0,0);
      geometry.current=view==='eye'?drawEyeView(ctx,width,height,L,N,markers[edge],showMarkers,m,zoom):null;
      benchCamera.current=view==='bench'?drawSchoolBench(ctx,width,height,L,N,showLight):null;
    };
    draw();const obs=new ResizeObserver(draw);obs.observe(host);return()=>obs.disconnect();
  },[view,L,N,m,markers,edge,showMarkers,showLight,zoom]);

  const moveFromPointer=(ev:React.PointerEvent<HTMLCanvasElement>,side:Side)=>{
    const rect=ev.currentTarget.getBoundingClientRect(),g=geometry.current;if(!g)return;
    const x=g.toCm(ev.clientX-rect.left);
    moveMarker(side,side==='left'?Math.max(0,-x):Math.max(0,x));
  };
  const recordPair=()=>{
    if(!pairReady)return;
    const row:SchoolSpectralMeasurement={id:newMeasurementId(),edge,distanceCm:L,linesPerMm:N,order:m,leftCm:-markers[edge].left,rightCm:markers[edge].right};
    labAudio.playRecord();setRecordsByMode(prev=>({...prev,[mode]:[...prev[mode].filter(r=>!(r.edge===row.edge&&r.distanceCm===L&&r.linesPerMm===N&&r.order===m)),row]}));
    setCheckedAttempt(null);
  };
  const deletePair=(row:SchoolSpectralMeasurement)=>{
    setRecordsByMode(prev=>({...prev,[mode]:prev[mode].filter(r=>row.id?r.id!==row.id:r!==row)}));setCheckedAttempt(null);
  };
  const alignedRow=(r:SchoolSpectralMeasurement)=>{
    const correct=apparentSpectralPositionCm(edgeNm(r.edge),r.linesPerMm,r.distanceCm,r.order);
    if(correct===null)return false;
    const tol=Math.max(.12,correct*.065);
    return Math.abs(Math.abs(r.leftCm)-correct)<=tol&&Math.abs(r.rightCm-correct)<=tol;
  };
  const validDistances=completedSchoolDistances(records.filter(alignedRow));
  const evaluateWork=():WorkResult=>{
    const use=records.filter(r=>r.order===1);
    const violetMean=meanSchoolEdgeWavelength(use,'violet'),redMean=meanSchoolEdgeWavelength(use,'red');
    const measurementsGood=violetMean!==null&&redMean!==null&&use.every(alignedRow)
      &&evaluateAnswer(violetAnswer,violetMean,{relativePercent:7}).status==='ok'
      &&evaluateAnswer(redAnswer,redMean,{relativePercent:7}).status==='ok';
    const violet=evaluateAnswer(violetAnswer,SCHOOL_VIOLET_NM,{relativePercent:7}),red=evaluateAnswer(redAnswer,SCHOOL_RED_NM,{relativePercent:7});
    return {violet,red,measurementsGood};
  };
  const attempt=JSON.stringify([records,violetAnswer,redAnswer]);
  const checked=working&&ready&&checkedAttempt===attempt?evaluateWork():null;
  const resultOk=checked?.violet.status==='ok'&&checked.red.status==='ok'&&checked.measurementsGood;
  const verificationSteps=[
    `Виртуальная решётка: N = ${densityText(N)} штр/мм. Установите расстояние L (например, 50 см).`,
    'Снимите обе пары отсчётов первого порядка: внутреннюю фиолетовую и внешнюю красную границы слева и справа.',
    'Передвиньте пластинку на другое расстояние (например, 40 см) и повторите обе пары измерений.',
    'Для каждой записанной строки вычислите x = (|x₋| + |x₊|)/2 и длину волны. Усредните все свои отсчёты отдельно для каждого цвета.',
  ];
  const progress=[working&&isModeledGratingDensity(N)&&m===1&&L>=20&&L<=50,validDistances.length>=1,validDistances.length>=2,Boolean(resultOk)];
  const next=progress.findIndex(done=>!done);
  const nextInstruction=next<0?'Работа выполнена.':ready&&validDistances.length<2?'Уточните положение визиров на обеих границах и переснимите неточные пары.':verificationSteps[next];
  const verify=(event:React.FormEvent)=>{
    event.preventDefault();if(!ready)return;
    const checked=evaluateWork();setCheckedAttempt(attempt);
    if(checked.violet.status==='ok'&&checked.red.status==='ok'&&checked.measurementsGood)labAudio.playSuccess();else labAudio.playClick();
  };

  return <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
    <div className="flex min-w-0 flex-col gap-4 lg:col-span-7 xl:col-span-8">
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <LabWorkspaceToolbar gradeLabel="11 класс • Лабораторная работа № 4" title="15. Определение длины световой волны с помощью дифракционной решётки"
          mode={mode} onChangeMode={changeMode} presets={PRESETS} onApplyPreset={applyPreset}
          showVectors={view==='eye'?showMarkers:showLight} vectorLabel={view==='eye'?'Визиры':'Ход света'}
          onToggleVectors={()=>view==='eye'?setShowMarkers(v=>!v):setShowLight(v=>!v)} onReset={reset} compactTask/>
        <div data-workspace-bench-start className="diffraction-views flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-3 py-2">
          <div className="inline-flex gap-1 rounded-lg border border-slate-200 bg-white p-0.5" role="group" aria-label="Точка наблюдения">
            <button type="button" aria-pressed={view==='eye'} onClick={()=>setView('eye')} className={`inline-flex items-center gap-1 rounded-md px-3 py-2 text-xs font-semibold ${view==='eye'?'bg-sky-700 text-white':'text-slate-700'}`}><Eye className="h-4 w-4"/>Через решётку</button>
            <button type="button" aria-pressed={view==='bench'} onClick={()=>setView('bench')} className={`rounded-md px-3 py-2 text-xs font-semibold ${view==='bench'?'bg-sky-700 text-white':'text-slate-700'}`}>3D-стенд</button>
          </div>
          {view==='eye'&&m===1&&<button type="button" aria-pressed={zoom} onClick={()=>setMagnify(v=>!v)} className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800">{zoom?'Вся шкала':'Увеличить ×2'}</button>}
          <span className="text-xs text-slate-600 diffraction-view-help">{view==='eye'?(edge==='violet'?`Внутренние края полос ±${m}`:`Внешние края полос ±${m}`):'Перетащите пластинку со щелью вдоль линейки.'}</span>
        </div>
        <div className="diffraction-measure-strip">
          <div className="diffraction-measure-row">
            <div className="diffraction-edge-group" role="group" aria-label="Граница спектра">
              {(['violet','red'] as const).map(e=><button key={e} type="button" aria-pressed={edge===e} onClick={()=>{setEdge(e);ensureEye();}} className={edge===e?'border-sky-500 bg-sky-50 text-sky-950':'border-slate-300 text-slate-700'}><span className={e==='violet'?'spectral-dot bg-violet-600':'spectral-dot bg-red-600'}/>{edgeLabel(e)}</button>)}
            </div>
            <button type="button" disabled={!pairReady} onClick={recordPair} className="diffraction-record rounded-lg bg-sky-700 px-3 py-2 text-xs font-semibold text-white"><Plus className="h-4 w-4"/>Записать пару</button>
          </div>
          <div className="diffraction-readings">
            <span>Левый <strong>−{fmt(markers[edge].left)} см</strong></span>
            <span>Правый <strong>+{fmt(markers[edge].right)} см</strong></span>
            <span>x̄ <strong>{fmt(centerMarker,2)} см</strong></span>
            <span>m = <strong>{m}</strong> · d = <strong>{fmt(periodNm/1000,2)} мкм</strong></span>
          </div>
          {working?<label data-workspace-parameters className="diffraction-distance"><span>Расстояние L <strong>{L} см</strong></span><input type="range" aria-label="Расстояние по линейке L, см" min={20} max={50} step={1} value={L} onChange={e=>changeL(Number(e.target.value))} className="accent-sky-700"/></label>:<p className="text-xs text-slate-600">Расстояние L = {L} см</p>}
          <div className="diffraction-record-status"><span aria-live="polite">{records.some(r=>r.edge===edge&&r.distanceCm===L&&r.order===m&&Math.abs(r.leftCm+markers[edge].left)<1e-8&&Math.abs(r.rightCm-markers[edge].right)<1e-8)?'Эта пара записана.':pairReady?'Оба отсчёта готовы.':'Установите оба визира.'} · Записано: {records.length}</span><button type="button" className="diffraction-fine-button" aria-expanded={fineOpen} aria-controls="diffraction-precise-reticles" onClick={()=>setFineOpen(v=>!v)}>{fineOpen?'Свернуть':'Точно'}</button></div>
          <div id="diffraction-precise-reticles" hidden={!fineOpen} className="diffraction-fine-controls">
                    <p className="mb-2.5 text-xs text-slate-600">{edge==='violet'?'Совместите оба визира с внутренними фиолетовыми краями полос':'Совместите оба визира с внешними красными краями полос'} порядка {m}. Слева и справа отсчёты снимаются независимо.</p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <ReticleSlider side="left" value={markers[edge].left} onChange={v=>{ensureEye();moveMarker('left',v);}}/>
          <ReticleSlider side="right" value={markers[edge].right} onChange={v=>{ensureEye();moveMarker('right',v);}}/>
        </div>

          </div>
        </div>
        <div ref={containerRef} className="diffraction-basin">
          <canvas ref={canvasRef} className={`block h-full w-full ${view==='eye'?'cursor-crosshair touch-pan-y':'cursor-ew-resize touch-pan-y'}`} role="img"
            aria-label={view==='eye'?'Вид через решётку: белая центральная щель, слева и справа спектры первого и второго порядков, горизонтальная шкала в сантиметрах.':'Школьный трёхмерный прибор с линейкой длиной 50 см, решёткой у глаза, чёрной пластинкой со щелью и лампой за ней.'}
            onPointerDown={e=>{
              if(e.button!==0||!e.isPrimary||dragging.current||plateDrag.current)return;
              const rect=e.currentTarget.getBoundingClientRect(),y=e.clientY-rect.top,x=e.clientX-rect.left;
              if(view==='bench'&&benchCamera.current){
                const distanceAt=graspSlitPlate(benchCamera.current,L,{x,y});
                if(distanceAt){plateDrag.current={id:e.pointerId,startX:e.clientX,distanceAt};e.currentTarget.setPointerCapture(e.pointerId);}
                return;
              }
              const g=geometry.current;if(view!=='eye'||!g)return;
              if(x<g.left||x>g.right||y<g.top||y>g.bottom)return;
              const side:Side=g.toCm(x)<0?'left':'right';
              dragging.current={id:e.pointerId,side};e.currentTarget.setPointerCapture(e.pointerId);moveFromPointer(e,side);
            }}
            onPointerMove={e=>{
              const p=plateDrag.current;
              if(p?.id===e.pointerId){const next=p.distanceAt(e.clientX-p.startX);if(next!==L)changeL(next);return;}
              const d=dragging.current;if(d?.id===e.pointerId)moveFromPointer(e,d.side);
            }}
            onPointerUp={finishDrag} onPointerCancel={finishDrag} onLostPointerCapture={finishDrag}/>
        </div>
        {view==='eye'&&zoom&&(markers[edge].left>6||markers[edge].right>6)&&<p className="px-3 py-1.5 text-xs text-slate-600">Визир вне области увеличения. Верните всю шкалу или передвиньте визир к нужной полосе.</p>}
        <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-600">
          Цветные полосы — кажущиеся изображения щели, которые видит наблюдатель через решётку. На самой пластинке они не проецируются. Показаны центральный максимум и спектры ±1 и ±2; фиолетовый ближе к центру, красный дальше. Перед сравнением с опытом в классе сверьте маркировку реальной решётки: 100 штр/мм — только настройка по умолчанию.
        </p>
      </section>

    </div>
    <aside className="flex min-w-0 flex-col gap-4 lg:col-span-5 xl:col-span-4">
      {!working&&<div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900"><Ruler className="h-4 w-4 text-sky-600"/>Параметры прибора</h3>
        <div className="space-y-3 text-xs">
          <div>
            <label className="mb-1 flex justify-between font-semibold"><span>Расстояние по линейке L (см)</span><span className="font-mono-tech text-sky-700">{L} см</span></label>
            <input type="range" aria-label="Расстояние по линейке L, см" min={20} max={50} step={1} value={L} onChange={e=>changeL(Number(e.target.value))} className="w-full accent-sky-700"/>
            <div className="flex justify-between text-slate-500"><span>20 см</span><span>50 см — конец линейки</span></div>
          </div>
          <div><label className="mb-1 flex justify-between font-semibold"><span>Штрихов на мм (N)</span><span className="font-mono-tech text-sky-700">{N} мм⁻¹</span></label><input type="range" aria-label="Штрихов на мм N" min={50} max={150} step={10} value={N} onChange={e=>{setFreeN(Number(e.target.value));clearMoves();}} className="w-full accent-sky-700"/></div>
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">Порядок спектра для замера</span><div className="inline-flex gap-1 rounded border border-slate-200 bg-slate-50 p-0.5" role="group" aria-label="Порядок спектра">
            {[1,2].map(k=><button key={k} type="button" aria-pressed={m===k} onClick={()=>{setFreeM(k);clearMoves();}} className={`rounded px-2.5 py-1.5 text-xs ${m===k?'bg-sky-700 text-white':'text-slate-700'}`}>{k}</button>)}
          </div></div>
        </div>
      </div>}
      {working?<div data-workspace-task data-workspace-goal="Определить длины волн фиолетовой и красной границ видимого спектра." data-workspace-next={nextInstruction} className="rounded-2xl border border-sky-200 bg-white p-4 shadow-sm">
        <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900"><ClipboardCheck className="h-4 w-4 text-sky-700"/>Лабораторная работа № 4</h3>
        <p className="mb-2 rounded-lg bg-sky-50 p-2 text-xs text-slate-800"><strong>Цель:</strong> определить длины волн фиолетовой и красной границ видимого спектра.</p>
        <details className="mb-3 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
          <summary className="cursor-pointer text-xs font-semibold text-slate-800">Маркировка решётки в школе (если известна)</summary>
          <p className="mt-2 text-xs text-slate-600">Сейчас модель использует {densityText(labN)} штр/мм. Если на реальном приборе не видно N или периода d, уточните у учителя. Не подставляйте 100 как реальное значение без проверки.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <label className="min-w-24 flex-1 text-xs text-slate-800">Значение с решётки
              <input aria-label="Значение с решётки" type="text" inputMode="decimal" value={mark} onChange={e=>{setMark(e.target.value);setMarkMessage('');}} className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-2 text-sm" placeholder="Например, 100"/>
            </label>
            <label className="min-w-24 flex-1 text-xs text-slate-800">Единица маркировки
              <select aria-label="Единица маркировки решётки" value={markUnit} onChange={e=>{setMarkUnit(e.target.value as GratingMarkUnit);setMarkMessage('');}} className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-2 text-sm">
                <option value="lines/mm">N, штр/мм</option><option value="period-mm">d, мм</option>
              </select>
            </label>
          </div>
          {mark.trim()&&<p role="status" className="mt-2 text-xs text-slate-700">{markDensity===null?'Введите положительное число в выбранных единицах.':!isModeledGratingDensity(markDensity)?`Это ${densityText(markDensity)} штр/мм. Стенд рассчитан на 50–150 штр/мм, поэтому прямое сравнение при этой маркировке недоступно.`:`Эквивалентная плотность N = ${densityText(markDensity)} штр/мм.`}</p>}
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" disabled={markDensity===null||!isModeledGratingDensity(markDensity)} onClick={()=>{if(markDensity!==null)applyMark(markDensity);}} className="rounded-md bg-sky-700 px-2.5 py-2 text-xs font-semibold text-white disabled:bg-slate-200 disabled:text-slate-600">Применить к модели</button>
            {labN!==100&&<button type="button" onClick={()=>applyMark(100)} className="rounded border border-slate-300 px-2.5 py-2 text-xs font-semibold text-slate-700">Модель 100 штр/мм</button>}
          </div>
          {markMessage&&<p role="status" className="mt-2 text-xs text-slate-600">{markMessage}</p>}
          <p className="mt-2 text-xs text-slate-600">Сравнивайте только серии с одинаковыми N, L, порядком и границей спектра. Реальные показания записывайте в отчёт → «Сравнить», не вместо виртуальных.</p>
        </details>
        <div className="mb-3 space-y-1.5">
          <div className="flex justify-between text-[11px] font-bold text-slate-700"><span>Порядок выполнения</span><span>{progress.filter(Boolean).length} из {progress.length}</span></div>
          <progress aria-label="Выполнение работы" value={progress.filter(Boolean).length} max={progress.length} className="h-1.5 w-full accent-emerald-600"/>
          <p className="text-[11px] text-slate-600">Этапы отмечаются автоматически по действиям на стенде.</p>
          {verificationSteps.map((step,i)=><div key={step} data-automatic-step={i+1} data-completed={progress[i]} className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${progress[i]?'border-emerald-200 bg-emerald-50/70 text-emerald-900':'border-slate-100 bg-slate-50/70 text-slate-700'}`}>
            <span aria-hidden="true" className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] ${progress[i]?'border-emerald-600 bg-emerald-600 text-white':'border-slate-300 bg-white'}`}>{progress[i]?'✓':i+1}</span><span><span className="sr-only">{progress[i]?'Выполнено: ':'Не выполнено: '}</span>{step}</span>
          </div>)}
        </div>
        <div className="rounded border border-slate-200 bg-slate-50 p-2 text-xs text-slate-700">
          <p className="font-semibold">λ = d·x / (m·√(L² + x²))</p>
          <p className="mt-1">При малых углах можно использовать школьное приближение λ ≈ d·x/(m·L). x и L берите в одинаковых единицах, d = {periodText(periodNm)} нм.</p>
        </div>
        <p className="mt-2 text-xs font-medium text-slate-700">Дистанций с обеими границами: {Math.min(completeDistances.length,2)}/2</p>
        <form onSubmit={verify} className="mt-3 space-y-2 border-t border-slate-100 pt-3">
          <label className="block text-xs font-semibold text-violet-800">Средняя длина волны фиолетового света λ, нм
            <input type="text" inputMode="decimal" value={violetAnswer} onChange={e=>{setVioletAnswer(e.target.value);setCheckedAttempt(null);}} placeholder="Введите результат" className="mt-1 w-full rounded-md border border-slate-300 p-2 text-sm text-slate-900"/>
          </label>
          <label className="block text-xs font-semibold text-red-800">Средняя длина волны красного света λ, нм
            <input type="text" inputMode="decimal" value={redAnswer} onChange={e=>{setRedAnswer(e.target.value);setCheckedAttempt(null);}} placeholder="Введите результат" className="mt-1 w-full rounded-md border border-slate-300 p-2 text-sm text-slate-900"/>
          </label>
          <button type="submit" disabled={!ready} className="w-full rounded-lg bg-sky-700 px-3 py-2 text-sm font-semibold text-white disabled:bg-slate-200 disabled:text-slate-600">Проверить оба результата</button>
          {!ready&&<p className="text-xs text-slate-600">Сначала снимите обе границы на двух разных расстояниях.</p>}
          {checked&&<div role="status" className={`rounded-lg p-2.5 text-xs leading-relaxed ${resultOk?'bg-emerald-50 text-emerald-800':'bg-amber-50 text-amber-900'}`}>
            {resultOk?<><CheckCircle2 className="mr-1 inline h-4 w-4"/>Отлично! Обе длины волн и снятые отсчёты согласуются.</>:<>
              {checked.violet.status==='ok'?'Фиолетовая граница: верно. ':'Проверьте расчёт фиолетовой границы. '}
              {checked.red.status==='ok'?'Красная граница: верно. ':'Проверьте расчёт красной границы. '}
              {!checked.measurementsGood?'Сравните вводимые ответы со своими замерами; уточните положение обоих визиров и переснимите пары при необходимости.':''}
            </>}
          </div>}
        </form>
      </div>:<LiveFormulaCard items={[
        {label:'Период решётки',symbolic:'d = 1/N',substituted:`1 / ${N} мм`,result:fmt(periodNm/1e6,5)+' мм'},
        {label:`Границы спектра порядка m = ${m}`,symbolic:'|x| = L·tan(arcsin(m·λ/d))',substituted:'λ = 400…760 нм',result:selectedV===null||selectedR===null?'—':fmt(selectedV,2)+'…'+fmt(selectedR,2)+' см'},
        {label:'Вычисление по визирам',symbolic:'λ = d·x/(m·√(L²+x²))',substituted:`${fmt(periodNm,0)}·${fmt(centerMarker,2)} / (${m}·√(${L}²+${fmt(centerMarker,2)}²))`,result:fmt(periodNm*centerMarker/(m*Math.hypot(L,centerMarker)),0)+' нм'},
      ]}/>}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">Таблица измерений</h3>
          <button type="button" aria-label="Очистить текущие измерения" onClick={()=>{setRecordsByMode(prev=>({...prev,[mode]:prev[mode].filter(r=>r.linesPerMm!==N)}));setCheckedAttempt(null);}} className="rounded border border-slate-200 p-1.5 text-slate-600"><Trash2 className="h-4 w-4"/></button>
        </div>
        {records.length===0?<p className="py-3 text-xs text-slate-500">Здесь появятся два отсчёта для каждой измеренной границы спектра.</p>:<div className="overflow-x-auto">
          <MeasurementTable labId="diffraction" mode={mode} recordCount={records.length} contextLabel={`N = ${densityText(N)} штр/мм; d = ${periodText(periodNm)} нм`} className="w-full text-left text-xs tabular-nums">
            <thead><tr className="border-b border-slate-200 text-slate-500"><th className="py-2 pr-1">L, см</th><th className="pr-1">m / край</th><th className="pr-1">x₋, см</th><th className="pr-1">x₊, см</th><th className="pr-1">x̄, см</th><th><span className="sr-only">Удалить</span></th></tr></thead>
            <tbody>{records.map(r=><tr data-measurement-row="true" data-measurement-id={r.id} key={r.distanceCm+':'+r.order+':'+r.edge} className="border-b border-slate-100">
              <td className="py-2">{r.distanceCm}</td><td className={r.edge==='violet'?'text-violet-700':'text-red-700'}>{r.order} / {r.edge==='violet'?'ф.':'кр.'}</td>
              <td>{fmt(r.leftCm)}</td><td>+{fmt(r.rightCm)}</td><td>{fmt(meanBilateralDisplacementCm(r.leftCm,r.rightCm),2)}</td>
              <td><button type="button" aria-label={'Удалить замер '+edgeLabel(r.edge)+' '+r.distanceCm+' см'} onClick={()=>deletePair(r)} className="rounded p-1 text-slate-500"><X className="h-3.5 w-3.5"/></button></td>
            </tr>)}</tbody>
          </MeasurementTable>
        </div>}
      </div>
    </aside>
  </div>;
};
