import { MeasurementTable } from '../../components/common/MeasurementTable';
import { useSavedLabState } from '../../utils/useSavedLabState';
import { polarization as draftSchemas } from '../../utils/generatedDraftSchemas';
import React,{ useEffect, useState } from 'react';
import { RotateCcw, Plus, Trash2, X } from 'lucide-react';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { computePolarization,measurePolarization,measuredMalusRatio,POLARIZATION_REQUIRED_ANGLES,type PolarizationReading } from '../../physics/polarization';
import { labAudio } from '../../utils/sound';
import { PolarizationBench } from './PolarizationBench';
import type { LabMode,LabPreset } from '../types';

const PRESETS:LabPreset[]=[
  {id:'aligned',label:'Параллельные (0°)',description:'Максимум пропускания анализатора'},
  {id:'mid',label:'60°',description:'Наклонные оси, частичное пропускание'},
  {id:'crossed',label:'Скрещённые (90°)',description:'Идеальные поляризаторы гасят свет'},
];
type Reading=PolarizationReading&{id:number};

export const PolarizationLab:React.FC=()=>{
  const [mode,setMode]=useSavedLabState<LabMode>('polarization','mode','free',draftSchemas.mode);
  const [savedAngle,setAngle]=useSavedLabState('polarization','angle',0,draftSchemas.angle);
  const [source,setSource]=useSavedLabState('polarization','source',100,draftSchemas.source);
  const [rotating,setRotating]=useState(false);
  const [animatedAngle,setAnimatedAngle]=useState(savedAngle);
  const [setupRevision,setSetupRevision]=useState(0);
  // Only an explicit manual adjustment or a stopped rotation is a saved
  // instrument setting. Rendering phases never write to localStorage.
  const angle=rotating?animatedAngle:savedAngle;
  const cancelBenchDrag=()=>setSetupRevision(n=>n+1);
  const [showAxes,setShowAxes]=useState(true);
  const [flipped,setFlipped]=useState(false);
  const [recordsByMode,setRecordsByMode]=useSavedLabState<Record<LabMode,Reading[]>>('polarization','recordsByMode',{free:[],labwork:[]},draftSchemas.recordsByMode);
  const working=mode==='labwork',i0=working?100:source;
  const result=computePolarization(i0,angle),reading=measurePolarization(i0,angle);
  const records=recordsByMode[mode];
  const updateRecords=(fn:(prev:Reading[])=>Reading[])=>setRecordsByMode(s=>({...s,[mode]:fn(s[mode])}));
  const setManualAngle=(value:number)=>{setRotating(false);setAngle(Math.max(0,Math.min(180,Math.round(value))));};
  useEffect(()=>{
    if(!rotating)return;
    const timer=window.setInterval(()=>setAnimatedAngle(v=>(v+1)%181),50);
    return()=>window.clearInterval(timer);
  },[rotating]);
  const toggleRotation=()=>{
    cancelBenchDrag();
    if(rotating){setAngle(animatedAngle);setRotating(false);}
    else{setAnimatedAngle(savedAngle);setRotating(true);}
  };
  const setPreset=(id:string)=>{labAudio.playClick();cancelBenchDrag();setManualAngle(id==='aligned'?0:id==='mid'?60:90);};
  const addRecord=()=>{
    if(rotating)return;labAudio.playRecord();
    updateRecords(old=>[{...reading,id:Date.now()},...old.filter(r=>r.angleDeg!==angle||r.i0!==i0)].slice(0,16));
  };
  const ratio=measuredMalusRatio(records);
  const missing=POLARIZATION_REQUIRED_ANGLES.filter(a=>!records.some(r=>r.angleDeg===a));
  const theory=(painted:number)=>Math.cos(painted*Math.PI/180)**2;
  const decimals=(v:number,d=1)=>v.toLocaleString('ru-RU',{minimumFractionDigits:d,maximumFractionDigits:d});
  return <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
    <div className="flex min-w-0 flex-col gap-4 lg:col-span-7 xl:col-span-8">
      <section className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <LabWorkspaceToolbar gradeLabel="11 класс • Волновая оптика" title="Поляризация света (закон Малюса)" mode={mode}
          onChangeMode={m=>{if(m===mode)return;labAudio.playClick();cancelBenchDrag();setRotating(false);setAngle(0);setMode(m);}}
          presets={PRESETS} onApplyPreset={setPreset} showVectors={showAxes} onToggleVectors={()=>setShowAxes(v=>!v)} vectorLabel="Ход луча"
          isPaused={!rotating} onTogglePause={toggleRotation}
          onReset={()=>{cancelBenchDrag();setRotating(false);setAngle(0);setSource(100);setShowAxes(true);setFlipped(false);updateRecords(()=>[]);}}/>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs">
          <span className="font-semibold text-slate-700">3D-стенд <span className="font-normal text-slate-500"> · П — поляризатор, А — анализатор</span></span>
          <button type="button" onClick={()=>setFlipped(v=>!v)} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-700"><RotateCcw size={14}/> Сменить ракурс</button>
        </div>
        <div className="min-h-[340px] lg:min-h-[430px] flex-1">
          <PolarizationBench key={`${mode}:${flipped}:${setupRevision}`} angle={angle} incident={i0} showAxes={showAxes} flipped={flipped} onAngle={setManualAngle}/>
        </div>
        <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-600">
          Перетащите ось анализатора или измените угол ползунком. Направления пропускания отмечены цветными линиями; луч показан условно. Яркость пятна на экране меняется вместе с интенсивностью.
        </p>
        <div className="grid grid-cols-2 gap-y-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-3 py-3 text-center sm:grid-cols-4 tabular-nums">
          <div><p className="text-[11px] font-medium text-slate-500">Угол θ</p><p className="font-mono-tech text-lg font-bold text-sky-700">{angle}°</p></div>
          <div><p className="text-[11px] font-medium text-slate-500">I₀ • источник</p><p className="font-mono-tech text-sm font-bold text-slate-800">{decimals(reading.i0)} у.е.</p></div>
          <div><p className="text-[11px] font-medium text-slate-500">I₁ • после П</p><p className="font-mono-tech text-sm font-bold text-sky-700">{decimals(reading.i1)} у.е.</p></div>
          <div><p className="text-[11px] font-medium text-slate-500">I₂ • экран</p><p className="font-mono-tech text-sm font-bold text-emerald-700">{decimals(reading.i2)} у.е.</p></div>
        </div>
      </section>
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4 shadow-sm">
        <h3 className="mb-1 text-sm font-bold text-slate-900">Проверка закона Малюса</h3>
        <p className="mb-3 text-xs text-slate-600">Точки — сохранённые измерения. По горизонтали cos²θ, по вертикали отношение I₂/I₁ (безразмерные величины). {working?'Постройте зависимость измерениями.':'Пунктир — теория идеальных поляризаторов.'}</p>
        <LiveChartCanvas mode="scatter-line" points={records.filter(r=>r.i1>0).map(r=>({x:theory(r.angleDeg),y:r.i2/r.i1}))}
          minX={0} maxX={1} minY={0} maxY={1} slope={1} showTheory={!working} xLabel="cos² θ" yLabel="I₂ / I₁"/>
      </section>
    </div>
    <aside className="flex min-w-0 flex-col gap-4 lg:col-span-5 xl:col-span-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-3 text-sm font-bold text-slate-900">Параметры установки</h3>
        <p className="mb-3 text-xs text-slate-600">{rotating ? "Автоповорот включён" : "Автоповорот остановлен; угол можно менять вручную."}</p>
        <div className="space-y-4">
          <label className="block text-xs font-semibold text-slate-700"><span className="mb-2 flex justify-between">Угол между осями θ <span className="font-mono-tech font-bold text-sky-700">{angle}°</span></span>
            <input type="range" min={0} max={180} step={1} value={angle} onPointerDown={cancelBenchDrag} onKeyDown={cancelBenchDrag} onChange={e=>setManualAngle(Number(e.target.value))} className="w-full accent-sky-600" aria-label="Угол между осями θ"/>
            <span aria-hidden="true" className="flex justify-between font-normal text-slate-500"><span>0°</span><span>90°</span><span>180°</span></span>
          </label>
          {!working&&<label className="block text-xs font-semibold text-slate-700"><span className="mb-2 flex justify-between">Интенсивность источника I₀ <span className="font-mono-tech font-bold text-slate-800">{source} у.е.</span></span>
            <input type="range" min={20} max={100} step={5} value={source} onChange={e=>setSource(Number(e.target.value))} aria-label="Интенсивность источника I₀" className="w-full accent-emerald-600"/>
          </label>}
          {working&&<p className="rounded-lg bg-slate-50 p-2 text-xs text-slate-600">Для сопоставимых замеров I₀ = 100 у.е. не меняется. Условные единицы одинаковы у всех трёх показаний.</p>}
          {!working&&<div className="rounded-lg bg-slate-50 p-3 text-xs"><div className="mb-1 flex justify-between font-semibold text-slate-700"><span>Доля света после анализатора (I₂/I₁)</span><span>{decimals(result.relativeToPolarizer*100)} %</span></div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-200" role="meter" aria-label="Доля пропускания анализатора" aria-valuemin={0} aria-valuemax={100} aria-valuenow={result.relativeToPolarizer*100}><div className="h-full bg-emerald-500" style={{width:`${result.relativeToPolarizer*100}%`}}/></div>
          </div>}
          <p className="text-xs leading-relaxed text-slate-600">Свет источника неполяризован. Идеальный поляризатор пропускает половину I₀ и задаёт ось линейной поляризации. Анализатор выделяет составляющую поля вдоль своей оси; интенсивность зависит от квадрата косинуса угла.</p>
        </div>
      </div>
      {!working?<LiveFormulaCard items={[
        {label:'1. Первый поляризатор',symbolic:'I₁ = I₀/2',substituted:`${decimals(result.incident)} / 2`,result:`${decimals(reading.i1)} у.е.`,accentClass:'text-sky-700'},
        {label:'2. Закон Малюса',symbolic:'I₂ = I₁ cos²θ',substituted:`${decimals(result.afterPolarizer)} · cos²(${angle}°)`,result:`${decimals(reading.i2)} у.е.`,accentClass:'text-emerald-700'},
        {label:'3. Доля от исходного света',symbolic:'I₂/I₀ = ½ cos²θ',substituted:`½ · cos²(${angle}°)`,result:`${decimals(result.relativeToSource*100)} %`,accentClass:'text-slate-800'},
      ]}/>:null}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">Таблица замеров</h3>
          <div className="flex gap-1.5">
            <button type="button" disabled={rotating} title={rotating?'Остановите поворот перед записью':undefined} onClick={addRecord} className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"><Plus size={14}/> В таблицу</button>
            <button type="button" disabled={!records.length} aria-label="Очистить таблицу замеров" onClick={()=>updateRecords(()=>[])} className="rounded-lg border border-slate-200 px-2.5 text-slate-500 disabled:opacity-50"><Trash2 size={15}/></button>
          </div>
        </div>
        {rotating&&<p className="mb-2 text-xs text-slate-600">Остановите автоматический поворот перед записью.</p>}
        <div className="overflow-x-auto"><MeasurementTable labId="polarization" mode={mode} recordCount={records.length} className="w-full text-left text-xs tabular-nums"><thead><tr className="border-b border-slate-200 text-[11px] text-slate-500">
          <th className="py-1">θ, °</th><th className="py-1">I₀, у.е.</th><th className="py-1">I₁, у.е.</th><th className="py-1">I₂, у.е.</th><th className="py-1 text-right"><span className="sr-only">Действия</span></th>
        </tr></thead><tbody className="font-mono-tech divide-y divide-slate-100">
        {!records.length&&<tr><td colSpan={5} className="py-5 text-center text-slate-500">Пока нет замеров.</td></tr>}
        {records.map(r=><tr data-measurement-row="true" data-measurement-id={r.id} key={r.id}><td className="py-1">{r.angleDeg}</td><td>{decimals(r.i0)}</td><td>{decimals(r.i1)}</td><td className="font-bold text-emerald-700">{decimals(r.i2)}</td><td className="text-right"><button type="button" aria-label={`Удалить замер ${r.angleDeg}°`} onClick={()=>updateRecords(old=>old.filter(v=>v.id!==r.id))} className="rounded p-1 text-slate-500 hover:bg-slate-100"><X size={14}/></button></td></tr>)}
        </tbody></MeasurementTable></div>
      </div>
      {working&&<LabWorkPanel automaticSteps={[!missing.includes(0),!missing.includes(60),ratio!==null,false]} automaticAnswerStep goal="Экспериментально проверить закон Малюса и определить пропускание анализатора при θ = 60°."
        steps={['Установите параллельные оси (θ = 0°) и запишите показания датчика I₂(0°).','Поверните анализатор на 60° и зафиксируйте I₂(60°).','При 90° проверьте минимум интенсивности. Добавьте и этот замер в таблицу.','Вычислите по собственным измерениям I₂(60°) / I₂(0°), затем проверьте ответ.']}
        targetLabel="I₂(60°) / I₂(0°), доля" targetUnit="" referenceValue={ratio??0}
        tolerancePercent={5} disabledReason={ratio===null?`Запишите измерения для углов: ${missing.map(a=>a+'°').join(', ')||'0°, 60°, 90°'}.`:undefined}
        hintText="Разделите показание датчика при 60° на показание при 0°. Отношение безразмерно; вводите долю, не проценты."/>}
    </aside>
  </div>;
};
