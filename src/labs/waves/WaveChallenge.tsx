import { useScopedSavedLabState } from '../../utils/useSavedLabState';
import type { DraftSchema } from '../../utils/savedLabStorage';
import type { WaveParams } from './wavePhysics';
import { useState } from 'react';
import { freshObservationId } from '../classical/observationId';
import { createPortal } from 'react-dom';
import { CheckCircle2, Circle } from 'lucide-react';
import { measureInterference, classifyReading, completedFindings, recordFinding, type Findings, type Finding, type ProbeReading } from './waveChallenge';

const fmt = (n: number) => n.toFixed(2).replace('.', ',');
const questions = [
  'При усилении колебания приходят в одинаковой фазе, при гашении — в противоположной.',
  'При гашении исчезают сами источники волн.',
  'В точке усиления волны всегда распространяются быстрее.',
];
const names: Record<Finding, string> = { enhancement: 'Усиление', cancellation: 'Гашение' };

export function WaveChallenge({ reading, onPlaceProbe, contextKey, params, measurementHost }: { reading: ProbeReading | null; onPlaceProbe: () => void; contextKey:string; params:WaveParams; measurementHost:HTMLDivElement|null }) {
  const readingSchema={object:{point:{object:{x:{number:[0,240]},y:{number:[0,140]}}},amplitude:{number:[0,2.01]},delta:{number:[0,300]},wavelength:{number:[8,34]},id:'string'},optional:['id']} satisfies DraftSchema;
  const [findings, setFindings] = useScopedSavedLabState<Findings>('wave-interference','findings',contextKey,{}, {object:{enhancement:readingSchema,cancellation:readingSchema},optional:['enhancement','cancellation']},saved=>{let verified:Findings={};for(const kind of ['enhancement','cancellation'] as const){const row=saved[kind];const actual=row?measureInterference(params,row.point):null;if(actual&&classifyReading(actual)===kind)verified=recordFinding(verified,{...actual,...(row?.id?{id:row.id}:{})});}return verified;});
  const [message,setMessage] = useState('');
  const [answer,setAnswer] = useScopedSavedLabState<number|null>('wave-interference','answer',contextKey,null,{anyOf:['null',{number:[0,2],integer:true}]});
  const completed = completedFindings(findings);
  const progress=[Boolean(findings.enhancement),Boolean(findings.cancellation),completed&&answer===0];
  const next=!reading&&!completed?'Поставьте щуп на воду.':!findings.enhancement?'Найдите и запишите точку усиления.':!findings.cancellation?'Найдите и запишите точку гашения.':answer===0?'Работа выполнена.':'Выберите объяснение различия амплитуд.';
  const record=()=>{
    if(!reading) return;
    const type=classifyReading(reading);
    if(!type){setMessage('Ищите AΣ/A около 0 или 2.');return;}
    const observation={...reading,id:freshObservationId()};
    setFindings(prev=>recordFinding(prev,observation));
    setMessage(type==='enhancement'?'Записано усиление.':'Записано гашение.');
  };
  return <section data-workspace-task data-workspace-goal="Найдите места усиления и гашения волн." data-workspace-next={next} className="space-y-3 border-t border-slate-200 bg-white p-3 text-xs sm:p-4" aria-label="Мини-опыт: интерференция">
    {measurementHost&&createPortal(<div className="wave-measure-strip">
      <div className="wave-measure-info">
        <p className="wave-measure-progress"><span>Мини-опыт</span><strong aria-live="polite">{progress.filter(Boolean).length}/3</strong></p>
        <progress aria-label="Выполнение работы" value={progress.filter(Boolean).length} max={3} className="h-1 w-full accent-emerald-600"/>
        <div aria-live="polite" className="wave-measure-reading">
          {reading?<><span>AΣ/A <strong data-probe-amplitude>{fmt(reading.amplitude)}</strong></span><span>Δr <strong data-probe-delta>{fmt(reading.delta)} <small>см</small></strong></span></>:<span>Коснитесь воды или поставьте щуп</span>}
        </div>
      </div>
      <button type="button" onClick={reading?record:onPlaceProbe} className="wave-record rounded-lg bg-sky-700 px-3 py-2 font-semibold text-white hover:bg-sky-800">{reading?'Записать точку':'Поставить щуп'}</button>
      <p role="status" className="wave-measure-message">{message||'0 — гашение · 2 — усиление'}</p>
      <p className="sr-only">{next}</p>
    </div>,measurementHost)}
    <div>
      <h3 className="text-sm font-bold text-slate-950">Мини-опыт: где волны встречаются</h3>
      <p className="mt-1 leading-relaxed text-slate-600">Найдите места усиления и гашения. Не меняйте источники, длину и скорость волны между замерами.</p>
      {reading&&<p className="mt-1 text-[11px] text-slate-600">Точка: x = {fmt(reading.point.x)} см, y = {fmt(reading.point.y)} см · λ = {reading.wavelength} см</p>}
    </div>
    <div className="space-y-1.5">
      {(['enhancement','cancellation'] as const).map(kind=>{
        const finding=findings[kind];
        return <div key={kind} data-wave-finding={kind} data-measurement-id={finding?.id} data-automatic-step={kind==='enhancement'?1:2} data-completed={Boolean(finding)} className="flex items-start gap-2 rounded-lg border border-slate-200 p-2.5">
          {finding?<CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700"/>:<Circle className="mt-0.5 size-4 shrink-0 text-slate-400"/>}
          <div className="min-w-0 flex-1"><p className="font-semibold text-slate-900">{names[kind]} <span className="font-normal text-slate-600">· {kind==='enhancement'?'AΣ/A ≥ 1,85':'AΣ/A ≤ 0,20'}</span></p>
            {finding&&<p className="mt-1 tabular-nums text-slate-700">AΣ/A = {fmt(finding.amplitude)}; Δr = {fmt(finding.delta)} см · Δr/λ = {fmt(finding.delta/finding.wavelength)}</p>}
          </div>
        </div>;
      })}
    </div>
    <div data-automatic-step={3} data-completed={progress[2]} className="flex items-center gap-2 rounded-lg border border-slate-200 p-2.5">{progress[2]?<CheckCircle2 className="size-4 shrink-0 text-emerald-700"/>:<Circle className="size-4 shrink-0 text-slate-400"/>}<span>Объяснение результата</span></div>
    {completed&&<fieldset className="space-y-2 border-t border-slate-200 pt-2">
      <legend className="font-bold text-slate-950">Почему амплитуды различаются?</legend>
      {questions.map((q,i)=><button type="button" key={q} aria-pressed={i===answer} onClick={()=>setAnswer(i)} className={`min-h-11 w-full rounded-lg border px-3 py-2 text-left leading-relaxed ${i===answer?'border-sky-700 bg-sky-50 text-sky-950':'border-slate-300 text-slate-800 hover:bg-slate-50'}`}>{q}</button>)}
      {answer!==null&&<p role="status" className={`rounded-lg p-2.5 leading-relaxed ${answer===0?'bg-emerald-50 text-emerald-900':'bg-amber-50 text-amber-900'}`}>{answer===0?'Опыт завершён! При разности хода mλ колебания усиливаются, а при (m + ½)λ — взаимно гасятся.':'Сравните разность хода с длиной волны. Попробуйте ещё раз.'}</p>}
    </fieldset>}
  </section>;
}
