import { useScopedSavedLabState } from '../../utils/useSavedLabState';
import type { DraftSchema } from '../../utils/savedLabStorage';
import type { WaveParams } from './wavePhysics';
import { useState } from 'react';
import { CheckCircle2, Circle, Focus } from 'lucide-react';
import { measureInterference, classifyReading, completedFindings, recordFinding, type Findings, type Finding, type ProbeReading } from './waveChallenge';

const fmt = (n: number) => n.toFixed(2).replace('.', ',');
const questions = [
  'При усилении колебания приходят в одинаковой фазе, при гашении — в противоположной.',
  'При гашении исчезают сами источники волн.',
  'В точке усиления волны всегда распространяются быстрее.',
];
const names: Record<Finding, string> = { enhancement: 'Усиление', cancellation: 'Гашение' };

export function WaveChallenge({ reading, onPlaceProbe, contextKey, params }: { reading: ProbeReading | null; onPlaceProbe: () => void; contextKey:string; params:WaveParams }) {
  const readingSchema={object:{point:{object:{x:{number:[0,240]},y:{number:[0,140]}}},amplitude:{number:[0,2.01]},delta:{number:[0,300]},wavelength:{number:[8,34]}}} satisfies DraftSchema;
  const [findings, setFindings] = useScopedSavedLabState<Findings>('wave-interference','findings',contextKey,{}, {object:{enhancement:readingSchema,cancellation:readingSchema},optional:['enhancement','cancellation']},saved=>{let verified:Findings={};for(const kind of ['enhancement','cancellation'] as const){const row=saved[kind];const actual=row?measureInterference(params,row.point):null;if(actual&&classifyReading(actual)===kind)verified=recordFinding(verified,actual);}return verified;});
  const [message,setMessage] = useState('');
  const [answer,setAnswer] = useScopedSavedLabState<number|null>('wave-interference','answer',contextKey,null,{anyOf:['null',{number:[0,2],integer:true}]});
  const completed = completedFindings(findings);
  const progress=[Boolean(findings.enhancement),Boolean(findings.cancellation),completed&&answer===0];
  const next=!reading&&!completed?'Поставьте щуп на воду.':!findings.enhancement?'Найдите и запишите точку усиления.':!findings.cancellation?'Найдите и запишите точку гашения.':answer===0?'Работа выполнена.':'Выберите объяснение различия амплитуд.';
  const record=()=>{
    if(!reading) return;
    const type=classifyReading(reading);
    if(!type){setMessage('Здесь частичное сложение. Переместите щуп: найдите значение ближе к 0 или к 2.');return;}
    setFindings(prev=>recordFinding(prev,reading));
    setMessage(type==='enhancement'?'Записана точка усиления.':'Записана точка гашения.');
  };
  return <section data-workspace-task data-workspace-goal="Найдите места усиления и гашения волн." data-workspace-next={next} className="space-y-3 border-t border-slate-200 bg-white p-3 text-xs sm:p-4" aria-label="Мини-опыт: интерференция">
    <div className="flex items-start justify-between gap-2">
      <div>
        <h3 className="text-sm font-bold text-slate-950">Мини-опыт: где волны встречаются</h3>
        <p className="mt-1 leading-relaxed text-slate-600">Найдите места усиления и гашения. Не меняйте источники, длину и скорость волны между замерами.</p>
      </div>
      <span className="shrink-0 rounded-full bg-sky-50 px-2.5 py-1 font-bold tabular-nums text-sky-800">{progress.filter(Boolean).length}/3</span>
    </div>
    <progress aria-label="Выполнение работы" value={progress.filter(Boolean).length} max={3} className="h-1.5 w-full accent-emerald-600"/>
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-center gap-1.5 font-semibold text-slate-900"><Focus className="size-4 shrink-0 text-sky-700"/>Показания щупа</div>
      {reading?<div aria-live="polite" className="mt-2 grid grid-cols-2 gap-2 text-slate-700">
        <div><p>Амплитуда AΣ/A</p><p className="text-lg font-bold tabular-nums text-sky-800" data-probe-amplitude>{fmt(reading.amplitude)}</p></div>
        <div><p>Разность хода Δr</p><p className="text-lg font-bold tabular-nums" data-probe-delta>{fmt(reading.delta)} <span className="text-xs">см</span></p></div>
        <p className="col-span-2 text-[11px]">x = {fmt(reading.point.x)} см, y = {fmt(reading.point.y)} см · λ = {reading.wavelength} см</p>
      </div>:<p className="mt-2 leading-relaxed text-slate-600">Коснитесь воды или поставьте щуп кнопкой. Двигайте его по бассейну, пока не найдёте нужную амплитуду.</p>}
      <button type="button" onClick={reading?record:onPlaceProbe} className="mt-2 min-h-11 w-full rounded-lg bg-sky-700 px-3 py-2 font-semibold text-white hover:bg-sky-800">{reading?'Записать точку':'Поставить щуп'}</button>
    </div>
    <div className="space-y-1.5">
      {(['enhancement','cancellation'] as const).map(kind=>{
        const finding=findings[kind];
        return <div key={kind} data-wave-finding={kind} data-automatic-step={kind==='enhancement'?1:2} data-completed={Boolean(finding)} className="flex items-start gap-2 rounded-lg border border-slate-200 p-2.5">
          {finding?<CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700"/>:<Circle className="mt-0.5 size-4 shrink-0 text-slate-400"/>}
          <div className="min-w-0 flex-1"><p className="font-semibold text-slate-900">{names[kind]} <span className="font-normal text-slate-600">· {kind==='enhancement'?'AΣ/A ≥ 1,85':'AΣ/A ≤ 0,20'}</span></p>
            {finding&&<p className="mt-1 tabular-nums text-slate-700">AΣ/A = {fmt(finding.amplitude)}; Δr = {fmt(finding.delta)} см · Δr/λ = {fmt(finding.delta/finding.wavelength)}</p>}
          </div>
        </div>;
      })}
    </div>
    <div data-automatic-step={3} data-completed={progress[2]} className="flex items-center gap-2 rounded-lg border border-slate-200 p-2.5">{progress[2]?<CheckCircle2 className="size-4 shrink-0 text-emerald-700"/>:<Circle className="size-4 shrink-0 text-slate-400"/>}<span>Объяснение результата</span></div>
    <p role="status" className="min-h-4 leading-relaxed text-slate-600">{message}</p>
    {completed&&<fieldset className="space-y-2 border-t border-slate-200 pt-2">
      <legend className="font-bold text-slate-950">Почему амплитуды различаются?</legend>
      {questions.map((q,i)=><button type="button" key={q} aria-pressed={i===answer} onClick={()=>setAnswer(i)} className={`min-h-11 w-full rounded-lg border px-3 py-2 text-left leading-relaxed ${i===answer?'border-sky-700 bg-sky-50 text-sky-950':'border-slate-300 text-slate-800 hover:bg-slate-50'}`}>{q}</button>)}
      {answer!==null&&<p role="status" className={`rounded-lg p-2.5 leading-relaxed ${answer===0?'bg-emerald-50 text-emerald-900':'bg-amber-50 text-amber-900'}`}>{answer===0?'Опыт завершён! При разности хода mλ колебания усиливаются, а при (m + ½)λ — взаимно гасятся.':'Сравните разность хода с длиной волны. Попробуйте ещё раз.'}</p>}
    </fieldset>}
  </section>;
}
