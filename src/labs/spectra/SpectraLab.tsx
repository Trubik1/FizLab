import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, RotateCw, BookOpen, FlaskConical } from 'lucide-react';
import { GuidedSpectrum } from './GuidedSpectrum';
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
  const [mode, setMode] = useState<LabMode>('free');
  const [nFrom, setNFrom] = useState<number>(3);
  const [nTo, setNTo] = useState<number>(2);
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [viewAngle, setViewAngle] = useState(0);
  const [view,setView]=useState<'guide'|'instrument'>('guide');
  const [guideVersion,setGuideVersion]=useState(0);
  const guided=mode==='free'&&view==='guide';

  const transition = computeHydrogenTransition(nFrom, nTo);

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

      drawHydrogenScene(ctx,width,height,nFrom,nTo,transition,viewAngle,showLabels);
    };

    draw();
    const obs = new ResizeObserver(draw);
    obs.observe(container);
    return () => obs.disconnect();
  }, [nFrom, nTo, showLabels, transition, viewAngle, guided]);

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
              setMode(m);
              if(m==='labwork'){ handleApplyPreset('h-alpha');setView('instrument'); }
            }}
            presets={guided?[]:SPECTRA_PRESETS}
            onApplyPreset={handleApplyPreset}
            vectorLabel="Подписи"
            showVectors={showLabels}
            onToggleVectors={guided?undefined:()=>setShowLabels(v=>!v)}
            onReset={()=>{handleApplyPreset('h-alpha'); if(guided)setGuideVersion(v=>v+1);}}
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
            <canvas ref={canvasRef} className="block h-full w-full" role="img" aria-label={`Пространственная модель спектроскопа, переход n=${nFrom} в n=${nTo}, ${transition.process==='emission'?'излучение':'поглощение'}, длина волны ${transition.wavelengthNm.toFixed(1)} нм, ${transition.rangeLabel}. Схема уровней условная.`} />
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
                {transition.energyEv.toFixed(2)} эВ
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Длина волны λ</div>
              <div className="font-mono-tech text-sm font-bold text-red-600">
                {transition.wavelengthNm.toFixed(1)} нм
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Диапазон</div>
              <div className="text-xs font-bold text-slate-800">{transition.rangeLabel}</div>
            </div>
          </div>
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
                    disabled={n === nTo || (mode === 'labwork' && n <= nTo)}
                    onClick={() => {
                      labAudio.playClick();
                      setNFrom(n);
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
                    disabled={n === nFrom || (mode === 'labwork' && n >= nFrom)}
                    onClick={() => {
                      labAudio.playClick();
                      setNTo(n);
                    }}
                    className={`rounded border py-1 font-semibold ${
                      nTo === n
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : (n === nFrom || (mode === 'labwork' && n >= nFrom))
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
                substituted: `|${energyLevelEv(nFrom).toFixed(2)} − (${energyLevelEv(nTo).toFixed(2)})|`,
                result: `${transition.energyEv.toFixed(2)} эВ`,
                accentClass: 'text-emerald-600',
              },
              {
                label: '2. Длина волны фотона',
                symbolic: 'λ = hc / ΔE',
                substituted: `1239.8 / ${transition.energyEv.toFixed(2)}`,
                result: `${transition.wavelengthNm.toFixed(1)} нм`,
                accentClass: 'text-sky-700',
              },
            ]}
          />
        ) : (
          <LabWorkPanel
            goal="Вычислить длину волны фотона λ, излучаемого атомом водорода при переходе между уровнями."
            steps={[
              'Выберите переход с верхнего уровня на нижний, например n = 3 → n = 2 (линия Hα).',
              `Вычислите ΔE = E(${nFrom}) − E(${nTo}) в электрон-вольтах.`,
              'Найдите λ = 1239.8 / ΔE (в нм) и проверьте ответ.',
            ]}
            targetLabel="Длина волны фотона λ"
            targetUnit="нм"
            referenceValue={transition.wavelengthNm}
            tolerancePercent={5}
            hintText="Используйте формулу λ (нм) = 1239.84 / ΔE (эВ)."
          />
        )}
      </aside>}
    </div>
  );
};
