import React, { useEffect, useRef, useState } from 'react';
import { Activity, Plus, RotateCw, Trash2, X } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { advanceGeneratorAngle, evaluateGeneratorAtAngle, type GeneratorParams } from '../../physics/generator';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';

const NOMINAL: GeneratorParams={turns:100, magneticFieldT:.2, areaCm2:100, frequencyHz:2, resistanceOhm:10, direction:1};
const GEN_PRESETS: LabPreset[]=[
  {id:'nominal',label:'Генератор 2 Гц',description:'N=100, B=0,2 Тл, S=100 см², f=2 Гц, R=10 Ом'},
  {id:'reverse',label:'Реверс вращения',description:'Вращение меняет направление без скачка положения рамки'},
];
type Sample={time:number,emf:number};
type Record={frequency:number,amplitude:number};
interface SliderProps {label:string; min:number; max:number; step:number; value:number; onChange:(value:number)=>void; unit?:string; decimals?:number; disabled?:boolean;}
const Slider: React.FC<SliderProps>=({label,min,max,step,value,onChange,unit='',decimals=0,disabled=false})=><div>
  <label className="mb-1 flex justify-between gap-2 font-semibold">
    <span>{label}{unit?' ('+unit+')':''}</span>
    <span className="font-mono-tech text-sky-700">{value.toFixed(decimals)} {unit}</span>
  </label>
  <input type="range" aria-label={label+(unit?', '+unit:'')} disabled={disabled} min={min} max={max} step={step} value={value} onChange={e=>onChange(Number(e.target.value))} className="w-full accent-sky-600"/>
</div>;

export const GeneratorLab: React.FC = () => {
  const [mode,setMode]=useState<LabMode>('free');
  const [freeParams,setFreeParams]=useState<GeneratorParams>(NOMINAL);
  const [labParams,setLabParams]=useState<GeneratorParams>(NOMINAL);
  const params=mode==='free'?freeParams:labParams;
  const setParams=mode==='free'?setFreeParams:setLabParams;
  const updateParam=(patch:Partial<GeneratorParams>)=>setParams(prev=>({...prev,...patch}));
  const [showVectors,setShowVectors]=useState(true);
  const [timeScale,setTimeScale]=useState(.5);
  const [isPaused,setIsPaused]=useState(false);
  const [records,setRecords]=useState<Record[]>([]);
  const labComplete=[1,2].every(f=>records.some(r=>r.frequency===f));
  const [snapshot,setSnapshot]=useState(()=>({instant:evaluateGeneratorAtAngle(NOMINAL,0),samples:[] as Sample[]}));
  const [resetId,setResetId]=useState(0);
  const current=useRef({params,timeScale,isPaused,showVectors,resetId});
  useEffect(()=>{current.current={params,timeScale,isPaused,showVectors,resetId};},[params,timeScale,isPaused,showVectors,resetId]);
  const containerRef=useRef<HTMLDivElement>(null), canvasRef=useRef<HTMLCanvasElement>(null);
  const angle=useRef(0), time=useRef(0);
  const sampleRef=useRef<Sample[]>([]);
  const simSampleNext=useRef(0);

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
    let raf=0,last=performance.now(),lastTel=-1000,reset=current.current.resetId;
    const wrap=(x:number)=>((x+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;
    const draw=(now:number)=>{
      const state=current.current,p=state.params;
      if(reset!==state.resetId){
        reset=state.resetId;angle.current=0;time.current=0;sampleRef.current=[];simSampleNext.current=0;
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
      if(now-lastTel>=50){lastTel=now;setSnapshot(prev=>{
        const same=p===current.current.params && state.isPaused && prev.instant.angleRad===i.angleRad && prev.instant.emfV===i.emfV
          && prev.instant.peakEmfV===i.peakEmfV && prev.instant.periodS===i.periodS && prev.instant.rmsCurrentA===i.rmsCurrentA && prev.instant.fluxMwb===i.fluxMwb
          && prev.samples.length===sampleRef.current.length && prev.samples.at(-1)?.time===sampleRef.current.at(-1)?.time;
        return same?prev:{instant:i,samples:[...sampleRef.current]};
      });}

      ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);
      const cx=width/2,cy=height*.46;
      const margin=Math.max(12,Math.min(32,width*.05)),magW=Math.min(64,width*.18),magH=Math.min(160,height*.48);
      const poleL=margin+magW,poleR=width-poleL;
      const frameHalf=Math.max(12,Math.min(100,(poleR-poleL)/2-12)),frameH=Math.min(104,magH*.69);
      const label=(text:string,x:number,y:number,size=11,color='#334155')=>{ctx.textAlign='center';ctx.fillStyle=color;ctx.font='600 '+size+'px system-ui';ctx.fillText(text,x,y);};
      const line=(x:number,y:number,x2:number,y2:number,color:string,w=2)=>{ctx.strokeStyle=color;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke();};
      const arrow=(x:number,y:number,x2:number,y2:number,color:string)=>{line(x,y,x2,y2,color,1.6);const a=Math.atan2(y2-y,x2-x);line(x2,y2,x2-7*Math.cos(a-.45),y2-7*Math.sin(a-.45),color,1.4);line(x2,y2,x2-7*Math.cos(a+.45),y2-7*Math.sin(a+.45),color,1.4);};
      label(`ℰ(t) = ${i.emfV.toFixed(2)} В  •  I(t) = ${i.currentA.toFixed(2)} А`,cx,22,11);
      label(`θ = ${(wrap(i.angleRad)*180/Math.PI).toFixed(0)}°  •  ${p.frequencyHz===0?'стоп':p.direction>0?'↻ вращение':'↺ вращение'}`,cx,41,11);
      for(const [x,name,fill,color] of [[margin,'N','#fee2e2','#dc2626'],[width-margin-magW,'S','#e0f2fe','#0284c7']] as const){
        ctx.fillStyle=fill;ctx.strokeStyle=color;ctx.lineWidth=2;ctx.fillRect(x,cy-magH/2,magW,magH);ctx.strokeRect(x,cy-magH/2,magW,magH);label(name,x+magW/2,cy+7,20,color);
      }
      if(state.showVectors){
        for(let dy=-magH*.36;dy<=magH*.38;dy+=magH*.18){
          arrow(poleL+5,cy+dy,poleR-5,cy+dy,'#94a3b8');
        }
      }
      // View normal to the rotation axis: B points horizontally to the right.
      // At θ=0 the normal is parallel to B, so the frame is seen edge-on.
      const projected=Math.sin(i.angleRad)*frameHalf;
      const perspective=Math.cos(i.angleRad)*12;
      line(cx,cy-frameH*.7,cx,cy+frameH*.7,'#94a3b8',1);
      ctx.strokeStyle='#b45309';ctx.lineWidth=3.5;ctx.beginPath();
      ctx.moveTo(cx-projected,cy-frameH/2-perspective);ctx.lineTo(cx+projected,cy-frameH/2+perspective);
      ctx.lineTo(cx+projected,cy+frameH/2+perspective);ctx.lineTo(cx-projected,cy+frameH/2-perspective);ctx.closePath();ctx.stroke();
      ctx.fillStyle='#0f172a';ctx.beginPath();ctx.arc(cx+projected,cy-frameH/2+perspective,4,0,2*Math.PI);ctx.fill();
      if(state.showVectors){
        const nlen=Math.min(frameHalf,42);arrow(cx,cy,cx+Math.cos(i.angleRad)*nlen,cy-Math.sin(i.angleRad)*12,'#047857');
      }
      const y=height-55;
      // Simplified two-lead connection from slip rings to load indicator.
      const ringY=cy+frameH*.7;
      for (const dx of [-9,9]) {
        ctx.strokeStyle='#64748b';ctx.lineWidth=1.4;ctx.strokeRect(cx+dx-4,ringY-6,8,10);
        line(cx+dx,ringY+4,cx+dx*2,ringY+17,'#64748b',1.4);
        line(cx+dx*2,ringY+17,cx+dx*2,y,'#64748b',1.4);
        line(cx+dx*2,y,cx+Math.sign(dx)*13,y,'#64748b',1.4);
      }
      ctx.fillStyle=`rgba(245,158,11,${Math.min(1,i.currentA*i.currentA*p.resistanceOhm/.625)*.88+.08})`;
      ctx.strokeStyle='#b45309';ctx.lineWidth=1.7;ctx.beginPath();ctx.arc(cx,y,13,0,2*Math.PI);ctx.fill();ctx.stroke();
      line(cx-5,y-5,cx+5,y+5,'#b45309',1);line(cx+5,y-5,cx-5,y+5,'#b45309',1);
      label('Лампа нагрузки · P = I²R',cx,y+28,11);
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
  const inst=evaluateGeneratorAtAngle(params,snapshot.instant.angleRad);
  const chartPeak=Math.max(.1,inst.peakEmfV,...snapshot.samples.map(s=>Math.abs(s.emf)));
  const changeMode=(m:LabMode)=>{
    if(m===mode)return;
    labAudio.playClick();setMode(m);setIsPaused(false);setResetId(id=>id+1);
  };
  const save=()=>{
    labAudio.playRecord();
    setRecords(prev=>[{frequency:params.frequencyHz,amplitude:inst.peakEmfV},...prev.filter(r=>r.frequency!==params.frequencyHz)].slice(0,11));
  };
  return <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
    <div className="flex min-w-0 flex-col gap-4 lg:col-span-7 xl:col-span-8">
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <LabWorkspaceToolbar gradeLabel="11 класс • Электродинамика" title="9. Электромагнитная индукция и генератор переменного тока"
          mode={mode} onChangeMode={changeMode} presets={mode==='free'?GEN_PRESETS:[]} onApplyPreset={preset}
          showVectors={showVectors} vectorLabel="Линии B и нормаль" onToggleVectors={()=>setShowVectors(v=>!v)} isPaused={isPaused}
          onTogglePause={()=>setIsPaused(p=>!p)} timeScale={timeScale} onChangeTimeScale={setTimeScale} onReset={reset}/>
        <div ref={containerRef} className="h-[340px] lg:h-[410px]"><canvas ref={canvasRef} aria-label="Генератор с вращающейся рамкой, магнитными полюсами и лампой" className="block h-full w-full"/></div>
        <p className="px-3 py-2 text-center text-xs text-slate-600">B направлено от N к S. θ — угол между B и нормалью к рамке; при θ=0 поток максимален. Реостат идеальный: I=ℰ/R.</p>
        <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
          {[
            ['Пиковый вольтметр ℰ₀',inst.peakEmfV.toFixed(2)+' В'],
            ['Ток Iд (RMS)',inst.rmsCurrentA.toFixed(2)+' А'],
            ['Поток Φ (один виток)',inst.fluxMwb.toFixed(2)+' мВб'],
            ['Период T',inst.periodS>0?inst.periodS.toFixed(2)+' с':'∞'],
          ].map(([label,value])=><div key={label}><div className="text-[11px] font-medium text-slate-500">{label}</div><div className="font-mono-tech text-sm font-bold text-sky-700">{value}</div></div>)}
        </div>
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-2 flex items-center gap-2 text-xs font-bold tracking-wide text-slate-800 uppercase"><Activity className="h-4 w-4 text-sky-600"/>Осциллограмма ЭДС индукции ℰ(t), В</h3>
        <LiveChartCanvas mode="waveform" samples={snapshot.samples.map(s=>s.emf)} times={snapshot.samples.map(s=>s.time)} xLabel="t, с" minVal={-chartPeak*1.1} maxVal={chartPeak*1.1} unitLabel="В" referenceLine={0}/>
        <p className="mt-2 text-xs text-slate-500">Последние 3 секунды модельного времени. На паузе сигнал и след осциллографа не меняются.</p>
      </section>
    </div>
    <aside className="flex min-w-0 flex-col gap-4 lg:col-span-5 xl:col-span-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900"><RotateCw className="h-4 w-4 text-sky-600"/>Параметры генератора</h3>
        <div className="space-y-3 text-xs">
          <Slider label="Частота вращения f" unit="Гц" min={0} max={5} step={.5} value={params.frequencyHz} decimals={1} onChange={frequencyHz=>updateParam({frequencyHz})}/>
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
        <LabWorkPanel goal="Проверить, во сколько раз изменится амплитуда ЭДС при удвоении частоты."
          steps={['N, B, S и R закреплены. Установите f=1 Гц и занесите показание пикового вольтметра в таблицу.',
            'Установите f=2 Гц и вновь запишите амплитуду ℰ₀.',
            'Рассчитайте отношение ℰ₀(2 Гц) / ℰ₀(1 Гц). Сравните с отношением частот.']}
          targetLabel="Отношение амплитуд" targetUnit="раз" referenceValue={2} tolerancePercent={5}
          disabledReason={labComplete?undefined:'Сначала запишите измерения при 1 и 2 Гц.'}
          hintText="Разделите большее показание пикового вольтметра на меньшее."/>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">Таблица замеров</h3>
            <div className="flex gap-2"><button onClick={save} className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white"><Plus className="h-4 w-4"/>В таблицу</button>
              <button aria-label="Очистить измерения" onClick={()=>setRecords([])} className="rounded-lg border border-slate-200 px-2 text-slate-600"><Trash2 className="h-4 w-4"/></button></div>
          </div>
          <table className="w-full text-left text-xs tabular-nums"><thead><tr className="border-b border-slate-200"><th className="py-2">f, Гц</th><th>ℰ₀, В</th><th><span className="sr-only">Удалить</span></th></tr></thead>
            <tbody>{records.map(r=><tr key={r.frequency} className="border-b border-slate-100"><td className="py-2">{r.frequency.toFixed(1)}</td><td>{r.amplitude.toFixed(3)}</td><td><button className="rounded p-1" aria-label={'Удалить замер '+r.frequency+' Гц'} onClick={()=>setRecords(prev=>prev.filter(x=>x.frequency!==r.frequency))}><X className="h-4 w-4"/></button></td></tr>)}</tbody></table>
          {!records.length&&<p className="py-3 text-xs text-slate-500">Добавьте измерения пикового напряжения.</p>}
        </div>
      </>}
    </aside>
  </div>;
};
