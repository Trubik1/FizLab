import { useSavedLabState } from '../../utils/useSavedLabState';
import { spectra as draftSchemas } from '../../utils/generatedDraftSchemas';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Sparkles, RotateCw, BookOpen, FlaskConical } from 'lucide-react';
import { GuidedSpectrum } from './GuidedSpectrum';
import { freshObservationId } from '../classical/observationId';
import { drawHydrogenScene } from './HydrogenScene';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computeHydrogenTransition, energyLevelEv } from '../../physics/spectra';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';

const SPECTRA_PRESETS: LabPreset[] = [
  {
    id: 'h-alpha',
    label: 'Hα: 3 → 2 (656 нм, красный)',
    description: 'Первая линия серии Бальмера в видимом спектре',
  },
  {
    id: 'h-beta',
    label: 'Hβ: 4 → 2 (486 нм, голубой)',
    description: 'Вторая линия серии Бальмера',
  },
  {
    id: 'lyman-uv',
    label: 'Невидимый УФ: 2 → 1 (121.6 нм)',
    description: 'Серия Лаймана: ультрафиолет, невидимый глазу',
  },
];

export const SpectraLab: React.FC = () => {
  const [mode, setMode] = useSavedLabState<LabMode>('spectra','mode','free',draftSchemas.mode);
  const [nFrom, setNFrom] = useSavedLabState<number>('spectra','nFrom',3,draftSchemas.nFrom);
  const [nTo, setNTo] = useSavedLabState<number>('spectra','nTo',2,draftSchemas.nTo);
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [viewAngle, setViewAngle] = useState(0);
  const [view,setView]=useSavedLabState<'guide'|'instrument'>('spectra','view','guide',draftSchemas.view);
  const [guideVersion,setGuideVersion]=useState(0);
  const [reticle,setReticle]=useSavedLabState('spectra','reticle',500,draftSchemas.reticle);
  const [observed,setObserved]=useSavedLabState<{from:number;to:number;nm:number;id?:string}|null>('spectra','observed',null,{anyOf:['null',{object:{from:{number:[1,6],integer:true},to:{number:[1,6],integer:true},nm:{number:[380,750]},id:'string'},optional:['id']}]});
  // Old readings have no durable identity. Keep their measured value, but
  // assign an ID so their legacy real comparisons are explicitly unverified.
  useLayoutEffect(()=>{if(observed&&!observed.id)setObserved(prev=>prev&&!prev.id?{...prev,id:freshObservationId()}:prev);},[observed,setObserved]);
  const working=mode==='labwork';
  const guided=mode==='free'&&view==='guide';

  const transition = computeHydrogenTransition(nFrom, nTo);
  const validGuidedSetup=nFrom>=3&&nTo===2;
  const reading=validGuidedSetup&&observed?.from===nFrom&&observed.to===nTo&&Math.abs(observed.nm-transition.wavelengthNm)<=5?observed.nm:null;
  const aligned=validGuidedSetup&&Math.abs(reticle-transition.wavelengthNm)<=5;
  const alignmentCue = !validGuidedSetup?'Выберите видимый переход n = 3…6 → 2.':aligned ? 'Визир на линии.' : reticle < transition.wavelengthNm ? 'Линия правее визира.' : 'Линия левее визира.';
  const scalePointer = useRef<number | null>(null);
  const xFor=(nm:number)=>10+(nm-380)/370*340;
  const selectLine=(x:number)=>setReticle(Math.round(Math.min(750,Math.max(380,x))/5)*5);
  const moveReticle = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = e.currentTarget;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    selectLine(380 + (point.x - 10) / 340 * 370);
  };

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const instrumentIntroRef=useRef<HTMLDivElement|null>(null);
  const pendingInstrumentScroll=useRef(false);
  useEffect(()=>{
    if(guided||!pendingInstrumentScroll.current)return;
    pendingInstrumentScroll.current=false;
    const frame=requestAnimationFrame(()=>instrumentIntroRef.current?.scrollIntoView({block:'start',behavior:'instant'}));
    return ()=>cancelAnimationFrame(frame);
  },[guided]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = (): void => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(280, Math.floor(rect.width));
      const height = Math.max(width<620?578:490, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      drawHydrogenScene(ctx,width,height,nFrom,nTo,transition,viewAngle,showLabels,working);
    };

    draw();
    const obs = new ResizeObserver(draw);
    obs.observe(container);
    return () => obs.disconnect();
  }, [nFrom, nTo, showLabels, transition, viewAngle, guided,working]);

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    if (presetId === 'h-alpha') {
      setNFrom(3);
      setNTo(2);
    } else if (presetId === 'h-beta') {
      setNFrom(4);
      setNTo(2);
    } else if (presetId === 'lyman-uv') {
      setNFrom(2);
      setNTo(1);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className={`flex min-w-0 flex-col gap-4 ${guided?"lg:col-span-12":"lg:col-span-7 xl:col-span-8"}`}>
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            gradeLabel="11 класс • Атомная физика"
            title="20. Спектр атома водорода (постулаты Бора)"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              if(m===mode)return;
              setMode(m);
              if(m==='labwork'){ handleApplyPreset('h-alpha');setView('instrument');setObserved(null);setReticle(500); }
            }}
            presets={guided||working?[]:SPECTRA_PRESETS}
            onApplyPreset={handleApplyPreset}
            vectorLabel="Подписи"
            showVectors={showLabels}
            onToggleVectors={guided?undefined:()=>setShowLabels(v=>!v)}
            onReset={()=>{handleApplyPreset('h-alpha');setObserved(null);setReticle(500);if(guided)setGuideVersion(v=>v+1);}}
          />

          {mode==='free'&&(
            <div role="group" aria-label="Представление спектра водорода" className="grid min-w-0 grid-cols-2 gap-1.5 border-b border-slate-200 bg-slate-100 p-2 sm:flex sm:px-4">
              <button type="button" aria-pressed={guided} onClick={()=>setView('guide')} className={`flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold sm:px-4 ${guided?'border border-sky-300 bg-white text-sky-800 shadow-sm':'border border-transparent text-slate-700 hover:bg-white/80'}`}><BookOpen className="h-4 w-4 shrink-0"/> Понятный опыт</button>
              <button type="button" aria-pressed={!guided} onClick={()=>setView('instrument')} className={`flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold sm:px-4 ${!guided?'border border-sky-300 bg-white text-sky-800 shadow-sm':'border border-transparent text-slate-700 hover:bg-white/80'}`}><FlaskConical className="h-4 w-4 shrink-0"/> 3D и все уровни</button>
            </div>
          )}
          {guided?(
            <GuidedSpectrum key={guideVersion} onTransition={(from,to)=>{labAudio.playClick();setNFrom(from);setNTo(to);}} onInstrument={()=>{pendingInstrumentScroll.current=true;setView('instrument');}}/>
          ):(
            <>
              <div ref={instrumentIntroRef} className="scroll-mt-16 border-b border-sky-100 bg-sky-50/60 px-3 py-2 text-xs leading-relaxed text-slate-700">
                <strong>Как читать прибор:</strong> 1 — водород даёт свет (при поглощении освещён белым светом); 2 — направляет свет на решётку; 3 — разделяет его по длинам волн; 4 — приёмник фиксирует линию. Справа схема энергий, внизу спектр.
              </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
            <span className="text-xs font-semibold text-slate-700">3D-спектроскоп · модель выбранной линии</span>
            <button type="button" aria-label="Повернуть 3D спектроскоп" onClick={()=>setViewAngle(a=>a===0?-.58:0)} className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700"><RotateCw className="h-3 w-3"/> Ракурс</button>
          </div>
          <div ref={containerRef} className="min-h-[580px] flex-1 lg:min-h-[490px]">
            <canvas ref={canvasRef} className="block h-full w-full" role="img" aria-label={working?'Спектроскоп. Выбранная линия без численного значения длины волны. Измерьте её визиром.':`Пространственная модель спектроскопа, переход n=${nFrom} в n=${nTo}, ${transition.process==='emission'?'излучение':'поглощение'}, длина волны ${transition.wavelengthNm.toFixed(1)} нм, ${transition.rangeLabel}. Схема уровней условная.`} />
          </div>
          <details className="border-t border-slate-200 bg-white px-4 py-2 text-xs text-slate-700">
            <summary className="cursor-pointer font-semibold">Точные энергии уровней (эВ)</summary>
            <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
              {[1,2,3,4,5,6].map(n=><div key={n} className={`rounded border p-1.5 ${nFrom===n||nTo===n?'border-sky-500 bg-sky-50':'border-slate-200'}`}>n={n}<br/><strong>{energyLevelEv(n).toFixed(3)}</strong></div>)}
            </div>
          </details>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Переход</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                n={nFrom} → n={nTo}
                <p className="mt-0.5 text-[11px] font-medium text-slate-600">{transition.process === 'emission' ? 'Излучение' : 'Поглощение'}</p>
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Энергия фотона ΔE</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {working?'Вычислите':transition.energyEv.toFixed(2)+' эВ'}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Длина волны λ</div>
              <div className="font-mono-tech text-sm font-bold text-red-600">
                {working?'Измерьте':transition.wavelengthNm.toFixed(1)+' нм'}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Диапазон</div>
              <div className="text-xs font-bold text-slate-800">{transition.rangeLabel}</div>
            </div>
          </div>
          {working&&<div className="space-y-2 border-t border-slate-200 bg-white p-3 text-xs">
            <h3 className="font-bold text-slate-900">Измеритель линии · шкала в нм</h3>
            <p>Перетащите белый визир на цветную линию или двигайте ползунок стрелками. Одно деление — 5 нм.</p>
            <svg role="img" aria-label="Шкала спектра от 380 до 750 нанометров с цветной линией и белым визиром" viewBox="0 0 360 70" className="w-full cursor-crosshair touch-pan-y select-none rounded-lg"
              onPointerDown={e=>{
                if (!e.isPrimary || e.button !== 0) return;
                scalePointer.current = e.pointerId;
                e.currentTarget.setPointerCapture(e.pointerId);
                moveReticle(e);
              }}
              onPointerMove={e=>{ if (scalePointer.current === e.pointerId) moveReticle(e); }}
              onLostPointerCapture={e=>{ if (scalePointer.current === e.pointerId) scalePointer.current = null; }}>
              <rect width="360" height="70" rx="8" fill="#102535"/>
              <rect x="10" y="12" width="340" height="32" fill="#050b13"/>
              <line x1={xFor(transition.wavelengthNm)} x2={xFor(transition.wavelengthNm)} y1="13" y2="43" stroke={transition.colorHex} strokeWidth="3"/>
              {Array.from({length:8},(_,i)=>400+i*50).map(n=><g key={n}><line x1={xFor(n)} x2={xFor(n)} y1="44" y2="49" stroke="#bfd3df"/><text x={xFor(n)} y="61" fill="#dbeaf3" fontSize="9" textAnchor="middle">{n}</text></g>)}
              <line x1={xFor(reticle)} x2={xFor(reticle)} y1="9" y2="46" stroke="#f8fafc" strokeWidth="1.5" strokeDasharray="3 2"/>
            </svg>
            <label className="flex items-center justify-between gap-2 font-semibold">Визир <span>{reticle} нм</span></label>
            <input aria-label="Визир спектроскопа, нм" aria-valuetext={`${reticle} нм. ${alignmentCue}`} type="range" min={380} max={750} step={5} value={reticle} onChange={e=>setReticle(e.target.valueAsNumber)} className="w-full accent-sky-700"/>
            <button type="button" disabled={!aligned} onClick={()=>{setObserved({from:nFrom,to:nTo,nm:reticle,id:freshObservationId()});labAudio.playRecord();}} className="rounded-lg bg-sky-700 px-3 py-2 font-semibold text-white disabled:opacity-50">Записать линию</button>
            <span className="ml-2 text-slate-600" data-measurement-id={reading!==null?observed?.id:undefined}>{reading===null?alignmentCue:`Измерено: ≈ ${reading} нм. Переход n = ${nFrom} → ${nTo}.`}</span>
          </div>}
            </>
          )}
        </section>
      </div>

      {!guided&&<aside className="flex min-w-0 flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Sparkles className="h-4 w-4 text-sky-600" />
            Выбор уровней электрона
          </h3>
          <p className="mb-3 text-xs leading-relaxed text-slate-600">Начальный выше конечного — излучение фотона; наоборот — поглощение. Выбери оба уровня, результат изменится сразу.</p>
          <div className="space-y-3 text-xs">
            <div>
              <div className="mb-1 font-semibold text-slate-700">Начальный уровень электрона (до):</div>
              <div className="grid grid-cols-6 gap-1">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`Начальный уровень ${n}`}
                    aria-pressed={n === nFrom}
                    disabled={n === nTo || (working && n <= nTo)}
                    onClick={() => {
                      if(n===nFrom)return;
                      labAudio.playClick();
                      setNFrom(n);setObserved(null);
                    }}
                    className={`rounded border py-1 font-semibold ${
                      nFrom === n
                        ? 'border-sky-600 bg-sky-600 text-white'
                        : (n === nTo || (mode === 'labwork' && n <= nTo))
                          ? 'border-slate-100 bg-slate-50 text-slate-300'
                          : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1 font-semibold text-slate-700">Конечный уровень электрона (после):</div>
              <div className="grid grid-cols-6 gap-1">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`Конечный уровень ${n}`}
                    aria-pressed={n === nTo}
                    disabled={n === nFrom || (working && n!==2)}
                    onClick={() => {
                      if(n===nTo)return;
                      labAudio.playClick();
                      setNTo(n);setObserved(null);
                    }}
                    className={`rounded border py-1 font-semibold ${
                      nTo === n
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : (n === nFrom || (working && n!==2))
                          ? 'border-slate-100 bg-slate-50 text-slate-300'
                          : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Разность энергий',
                symbolic: 'ΔE = |−13.6/n₁² − (−13.6/n₂²)|',
                substituted: `|${energyLevelEv(nFrom).toFixed(4)} − (${energyLevelEv(nTo).toFixed(4)})|`,
                result: `${transition.energyEv.toFixed(4)} эВ`,
                accentClass: 'text-emerald-600',
              },
              {
                label: '2. Длина волны фотона',
                symbolic: 'λ = hc / ΔE',
                substituted: `1239.842 / ${transition.energyEv.toFixed(4)}`,
                result: `${transition.wavelengthNm.toFixed(1)} нм`,
                accentClass: 'text-sky-700',
              },
            ]}
          />
        ) : (
          <LabWorkPanel automaticSteps={[reading!==null,false]} automaticAnswerStep
            goal="Измерить видимую линию водорода и рассчитать её длину волны по разности энергий уровней."
            steps={[
              'Выберите переход на второй уровень (серия Бальмера). Совместите визир с линией спектра и запишите показание.',
              `Вычислите ΔE = E(${nFrom}) − E(${nTo}) в электрон-вольтах и λ = 1239.8 / ΔE. Сравните с измерением и проверьте ответ.`,
            ]}
            targetLabel="Длина волны фотона λ"
            targetUnit="нм"
            referenceValue={transition.wavelengthNm}
            tolerancePercent={2}
            disabledReason={!validGuidedSetup?'Сначала выберите переход n = 3…6 → 2.':reading===null?'Сначала наведите визир на наблюдаемую линию и запишите измерение.':undefined}
            hintText="Используйте энергии начального и конечного уровней (в эВ), а не отсчёт прибора. λ (нм) = 1239,84 / ΔE."
          />
        )}
      </aside>}
    </div>
  );
};
