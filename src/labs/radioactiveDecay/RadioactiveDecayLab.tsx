import { MeasurementTable } from '../../components/common/MeasurementTable';
import { useSavedLabState } from '../../utils/useSavedLabState';
import { radioactiveDecay as draftSchemas } from '../../utils/generatedDraftSchemas';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Activity, Atom, Plus, Trash2, X, RotateCw } from 'lucide-react';
import { DecayChamberView, sampleGrid } from './DecayChamber';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import {
  decayConstant,
  expectedActivity,
  expectedRemaining,
  generateDecayTimes,
} from '../../physics/radioactiveDecay';
import { labAudio } from '../../utils/sound';
import { journalHasRoom, recordModernMeasurement } from '../modernMeasurements';
import type { LabMode, LabPreset } from '../types';

interface DecaySample { x: number; y: number }

interface DecayRecord {
  id: number;
  timeS: number;
  remaining: number;
  expected: number;
}

const DECAY_PRESETS: LabPreset[] = [
  {
    id: 'large',
    label: '4096 ядер (T½ = 4 с)',
    description: 'Большой ансамбль: кривая распада близка к экспоненте (2048 → 1024 → 512)',
  },
  {
    id: 'small',
    label: '64 ядра (флуктуации)',
    description: 'Малый образец: наглядно видны случайные отклонения от теории',
  },
];

const HIDDEN_HALF_LIFE_S = 6.0;

export const RadioactiveDecayLab: React.FC = () => {
  const [mode, setMode] = useSavedLabState<LabMode>('radioactive-decay','mode','free',draftSchemas.mode);
  const [freeInitialCount, setInitialCount] = useSavedLabState<number>('radioactive-decay','initialCount',1024,draftSchemas.initialCount);
  const initialCount=mode==='labwork'?1024:freeInitialCount;
  const [halfLifeS, setHalfLifeS] = useSavedLabState<number>('radioactive-decay','halfLifeS',4.0,draftSchemas.halfLifeS);
  const [seed, setSeed] = useSavedLabState<number>('radioactive-decay','seed',42,draftSchemas.seed);
  const [showVectors, setShowVectors] = useState<boolean>(true);
  const [viewAngle,setViewAngle]=useState(0);
  const [viewLayer,setViewLayer]=useState(0);
  const layers=sampleGrid(initialCount).ny;
  const selectedLayer=Math.min(viewLayer,layers);
  const [timeScale, setTimeScale] = useState<number>(1);
  const [isPaused, setIsPaused] = useState<boolean>(mode==='labwork');

  const [simTimeS, setSimTimeS] = useState<number>(0);
  const [remainingCount, setRemainingCount] = useState<number>(initialCount);
  const [samples, setSamples] = useState<DecaySample[]>([{ x: 0, y: initialCount }]);
  const [halfTime, setHalfTime] = useState<number | null>(null);
  const [halfObservation,setHalfObservation]=useSavedLabState<number|null>('radioactive-decay','halfObservation',null,draftSchemas.halfObservation);
  const [records, setRecords] = useSavedLabState<DecayRecord[]>('radioactive-decay','records',[],draftSchemas.records);

  const capacityReached=!journalHasRoom(records);
  const effectiveT = mode === 'labwork' ? HIDDEN_HALF_LIFE_S : halfLifeS;
  const sampleKey=[mode,initialCount,effectiveT,seed].join('|');
  const liveSampleKey=useRef(sampleKey);
  const [firstDecayTimes] = useState(() => generateDecayTimes(initialCount, effectiveT, seed));
  const decayTimesRef = useRef<Float32Array>(firstDecayTimes);
  const timeRef = useRef<number>(0);
  const lastSampleRef = useRef(0);
  const halfReachedRef = useRef(false);

  const confirmNewSample=()=>records.length===0&&halfObservation===null ||
    window.confirm('Изменение параметров начнёт новую серию и очистит её текущие записи. Продолжить?');

  const restartClock = useCallback((count: number, tHalf: number, nextSeed: number, nextMode:LabMode): void => {
    liveSampleKey.current=[nextMode,count,tHalf,nextSeed].join('|');
    decayTimesRef.current = generateDecayTimes(count, tHalf, nextSeed);
    timeRef.current = 0;
    setSimTimeS(0);
    setRemainingCount(count);
    setSamples([{ x: 0, y: count }]);
    lastSampleRef.current = 0;
    halfReachedRef.current = false;
    setHalfTime(null);
  },[]);

  // The saved controls can be refreshed by a second browser tab (or by
  // reactivating a hidden lab). Rebind the *model*, not just its labels.
  // This resets local animation/clock only; the journal belongs to storage.
  useLayoutEffect(()=>{
    if(liveSampleKey.current===sampleKey)return;
    restartClock(initialCount,effectiveT,seed,mode);
    setIsPaused(true);
  },[sampleKey,initialCount,effectiveT,seed,mode,restartClock]);

  const resetSample = (count: number, tHalf: number, nextSeed: number, nextMode:LabMode=mode):void=>{
    restartClock(count,tHalf,nextSeed,nextMode);
    setHalfObservation(null);
    setRecords([]);
  };

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({ timeScale, isPaused, showVectors, viewAngle, viewLayer: selectedLayer });

  useEffect(() => {
    stateRef.current = { timeScale, isPaused, showVectors, viewAngle, viewLayer: selectedLayer };
  }, [timeScale, isPaused, showVectors, viewAngle, selectedLayer]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const chamber=new DecayChamberView();
    let width = container.clientWidth;
    let height = container.clientHeight;
    const resize = (): void => {
      const rect = container.getBoundingClientRect();
      width = Math.max(280, Math.floor(rect.width));
      height = Math.max(width<620?448:428, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const obs = new ResizeObserver(resize);
    obs.observe(container);

    let animId = 0;
    let last = performance.now();
    let lastUi = 0;
    let wasPaused = stateRef.current.isPaused;

    const render = (now: number): void => {
      const realDt = Math.min((now - last) / 1000, 0.033);
      last = now;
      const cur = stateRef.current;

      if (!cur.isPaused) {
        timeRef.current += realDt * cur.timeScale;
      }

      const t = timeRef.current;
      const times = decayTimesRef.current;
      let alive = 0;
      for (let i = 0; i < times.length; i++) {
        if (times[i] > t) alive++;
      }

      // Publish the exact final simulation frame when Pause is pressed,
      // rather than leaving the instrument one UI tick behind the chamber.
      const newlyPaused=cur.isPaused&&!wasPaused;
      wasPaused=cur.isPaused;
      if (newlyPaused || (!cur.isPaused && now - lastUi > 100)) {
        lastUi = now;
        setSimTimeS(t);
        setRemainingCount(alive);
        if (t > lastSampleRef.current) {
          lastSampleRef.current = t;
          setSamples((prev) => {
            const history = [...prev, { x: t, y: alive }];
            // Bound memory while preserving full time range and first measurement.
            if (history.length > 1600) return history.filter((_, index) => index % 2 === 0 || index === history.length - 1);
            return history;
          });
        }
        if (!halfReachedRef.current && alive <= times.length / 2) {
          halfReachedRef.current = true;
          setHalfTime(t);
        }
      }

      chamber.draw(ctx,width,height,times,t,alive,cur.viewAngle,cur.viewLayer,cur.showVectors);

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      obs.disconnect();
    };
  }, []);

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    setIsPaused(false);
    setMode('free');
    setHalfLifeS(4.0);
    const nextCnt = presetId === 'large' ? 4096 : 64;
    setInitialCount(nextCnt);
    const nextSeed = seed + 1;
    setSeed(nextSeed);
    resetSample(nextCnt, 4.0, nextSeed,'free');
  };

  const lambda = decayConstant(effectiveT);
  const expN = expectedRemaining(initialCount, effectiveT, simTimeS);
  const expAct = expectedActivity(initialCount, effectiveT, simTimeS);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            gradeLabel="11 класс • Ядерная физика"
            title="15. Статистический закон радиоактивного распада"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              setMode(m);
              if (m === 'labwork') {
                setIsPaused(true);
                resetSample(1024, HIDDEN_HALF_LIFE_S, seed,'labwork');
              } else {
                resetSample(freeInitialCount, halfLifeS, seed,'free');
              }
            }}
            presets={DECAY_PRESETS}
            onApplyPreset={handleApplyPreset}
            vectorLabel="Подписи"
            showVectors={showVectors}
            onToggleVectors={() => setShowVectors((v) => !v)}
            isPaused={isPaused}
            onTogglePause={() => {
              labAudio.playClick();
              setIsPaused((p) => !p);
            }}
            timeScale={timeScale}
            onChangeTimeScale={(s) => {
              labAudio.playClick();
              setTimeScale(s);
            }}
            onReset={() => {
              labAudio.playClick();
              const nextSeed = seed + 1;
              setSeed(nextSeed);
              resetSample(initialCount, effectiveT, nextSeed);
            }}
          />

          <div className="space-y-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">3D-образец · один шар = одно ядро</span>
              <button type="button" aria-label="Повернуть объёмный образец" onClick={()=>setViewAngle(a=>a===0?Math.PI*.40:0)} className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700"><RotateCw className="h-3 w-3"/> Ракурс</button>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label htmlFor="decay-layer" className="font-medium text-slate-600">Срез образца</label>
              <input type="range" id="decay-layer" aria-label="Слой объёмного образца (0 — весь объём)" min={0} max={layers} step={1} value={selectedLayer} onChange={e=>setViewLayer(Number(e.target.value))} className="min-w-[90px] flex-1 accent-sky-600" />
              <span className="min-w-16 text-right font-semibold tabular-nums text-slate-700">{selectedLayer===0?'Весь объём':`Слой ${selectedLayer}/${layers}`}</span>
            </div>
          </div>
          <div ref={containerRef} className="min-h-[450px] flex-1 lg:min-h-[430px]">
            <canvas ref={canvasRef} className="block h-full w-full" role="img" aria-label={`Статистическая модель в трёхмерной камере. Начальное число ядер ${initialCount}, осталось ${remainingCount}, распалось ${initialCount-remainingCount}. ${selectedLayer===0?'Вид всего объёма':`Выбран слой ${selectedLayer} из ${layers}`}.`}/>
          </div>
          <p className="border-t border-slate-200 px-3 py-2 text-xs text-slate-600">Цвет и размер шаров условны. Срез и поворот не меняют число ядер или время распада.</p>
          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Осталось N(t)</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">{remainingCount}</div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Теория E[N(t)]</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {mode === 'labwork' ? '—' : expN.toFixed(0)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Средняя активность A</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {mode === 'labwork' ? '—' : `${expAct.toFixed(1)} Бк`}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Время t</div>
              <div className="font-mono-tech text-sm font-bold text-red-600">
                {simTimeS.toFixed(1)} с
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-600" />
            <h3 className="text-xs font-bold tracking-wide text-slate-900">
              Кривая распада N(t)
            </h3>
          </div>
          <LiveChartCanvas
            mode="waveform"
            samples={samples.map((s) => s.y)}
            times={samples.map((s) => s.x)}
            referenceLine={initialCount / 2}
            minVal={0}
            maxVal={initialCount}
            xLabel="t, с"
            unitLabel="N, ядер"
          />
          <p className="mt-2 text-xs text-slate-600">Пунктир — N₀/2. {halfTime !== null ? `Первый отсчёт при N ≤ N₀/2: t ≈ ${halfTime.toFixed(1)} с.` : 'Начни наблюдение и найди пересечение кривой с половиной.'}</p>
        </section>
      </div>

      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Atom className="h-4 w-4 text-sky-600" />
            Параметры образца
          </h3>
          <div className="space-y-3 text-xs">
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Начальное число ядер N₀</span>
                <span className="font-mono-tech text-sky-700">{initialCount}</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[64, 256, 1024, 4096].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    disabled={mode === 'labwork'}
                    aria-label={`Начальное число ядер: ${cnt}`}
                    aria-pressed={initialCount === cnt}
                    onClick={() => {
                      if(cnt===initialCount||!confirmNewSample())return;
                      labAudio.playClick();
                      setInitialCount(cnt);
                      resetSample(cnt, effectiveT, seed);
                    }}
                    className={`rounded border py-1 font-semibold ${
                      initialCount === cnt
                        ? 'border-sky-600 bg-sky-50 text-sky-800'
                        : mode === 'labwork' ? 'border-slate-100 bg-slate-50 text-slate-400' : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {cnt}
                  </button>
                ))}
              </div>
            </div>

            {mode === 'free' && (
              <div>
                <div className="mb-1 flex justify-between font-semibold">
                  <span>Период полураспада T½ (с)</span>
                  <span className="font-mono-tech text-emerald-700">{halfLifeS.toFixed(1)} с</span>
                </div>
                <input aria-label="Период полураспада, с"
                  type="range"
                  min={1}
                  max={20}
                  step={0.5}
                  value={halfLifeS}
                  onChange={(e) => {
                    const nextT = Number(e.target.value);
                    if(nextT===halfLifeS)return;
                    if(!confirmNewSample()){e.currentTarget.value=String(halfLifeS);return;}
                    setHalfLifeS(nextT);
                    resetSample(initialCount, nextT, seed);
                  }}
                  className="w-full accent-emerald-600"
                />
              </div>
            )}
          </div>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Постоянная распада',
                symbolic: 'λ = ln 2 / T½',
                substituted: `0.693 / ${effectiveT.toFixed(1)}`,
                result: `${lambda.toFixed(3)} с⁻¹`,
                accentClass: 'text-sky-700',
              },
              {
                label: '2. Среднее число оставшихся ядер',
                symbolic: 'E[N(t)] = N₀ · 2^(−t/T½)',
                substituted: `${initialCount} · 2^(−${simTimeS.toFixed(1)}/${effectiveT.toFixed(1)})`,
                result: `${expN.toFixed(0)} ядер`,
                accentClass: 'text-emerald-600',
              },
            ]}
          />
        ) : (
          <LabWorkPanel automaticSteps={[halfTime!==null||halfObservation!==null,halfObservation!==null,false]} automaticAnswerStep
            goal="Оценить период полураспада по случайной серии и сравнить с теоретическим периодом ансамбля."
            steps={[
              'Нажмите «Продолжить» и следите за первым отсчётом N(t) ≤ 512 из 1024 ядер.',
              'Зафиксируйте первое показание прибора N ≤ N₀/2. Затем можно проверить следующий интервал (до 256).',
              'Введите оценку периода по зафиксированному отсчёту, а не теоретическое значение.',
            ]}
            targetLabel="Период полураспада T½"
            targetUnit="с"
            referenceValue={halfObservation===null?0:Number(halfObservation.toFixed(1))}
            absoluteTolerance={.15}
            hintText="Из-за случайности распада число ядер может перескочить точную половину. Важен первый отсчёт N ≤ N₀/2."
            disabledReason={halfObservation===null ? "Сначала дождитесь половины и зафиксируйте её отсчёт отдельной кнопкой." : undefined}
          />
        )}

        {mode==='labwork'&&<div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-700">
          <button type="button" disabled={halfTime===null||halfObservation!==null} onClick={()=>{if(halfTime!==null)setHalfObservation(halfTime);}} className="rounded-lg bg-sky-700 px-3 py-2 font-semibold text-white disabled:opacity-50">Зафиксировать половину образца</button>
          {halfObservation!==null&&<p className="mt-2 leading-relaxed">Зафиксированный отсчёт этой случайной серии: <strong>{halfObservation.toFixed(1)} с</strong>. Теоретический период множества одинаковых образцов: {HIDDEN_HALF_LIFE_S.toFixed(1)} с; относительное отклонение серии {(Math.abs(Number(halfObservation.toFixed(1))-effectiveT)/effectiveT*100).toFixed(1)}%. Случайные отклонения ожидаемы; корректно снятое показание не считается ошибкой расчёта.</p>}
        </div>}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Таблица замеров</h3>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if(capacityReached)return;
                  labAudio.playRecord();
                  setRecords((prev) => recordModernMeasurement(prev,{
                    timeS: simTimeS,
                    remaining: remainingCount,
                    expected: expN,
                  }));
                }}
                disabled={capacityReached}
                className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                В таблицу
              </button>
              {records.length > 0 && (
                <button
                  aria-label="Очистить таблицу"
                  type="button"
                  onClick={() => {
                    labAudio.playClick();
                    setRecords([]);
                  }}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
          {capacityReached&&<p className="mb-2 text-xs text-amber-800">Журнал заполнен. Скачайте таблицу в CSV и удалите лишний замер, чтобы продолжить.</p>}
          <MeasurementTable labId="radioactive-decay" mode={mode} recordCount={records.length} contextLabel={
            `N₀ = ${initialCount} ядер; ${mode === 'labwork' ? 'период полураспада неизвестен' : `T½ = ${halfLifeS} с`}; одна виртуальная случайная серия № ${seed}`
          } className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                <th className="py-1">t, с</th>
                <th className="py-1">N(t)</th>
                <th className="py-1">Теория</th>
                <th className="py-1 text-right">×</th>
              </tr>
            </thead>
            <tbody className="font-mono-tech divide-y divide-slate-100">
              {records.map((r) => (
                <tr data-measurement-row="true" data-measurement-id={r.id} key={r.id}>
                  <td className="py-1">{r.timeS.toFixed(1)}</td>
                  <td className="py-1 font-semibold text-sky-700">{r.remaining}</td>
                  <td className="py-1 text-emerald-600">{mode === 'labwork' ? '—' : r.expected.toFixed(0)}</td>
                  <td className="py-1 text-right">
                    <button
                      aria-label="Удалить замер"
                          type="button"
                      onClick={() => {
                        labAudio.playClick();
                        setRecords((prev) => prev.filter((i) => i.id !== r.id));
                      }}
                      className="rounded p-1 text-slate-400 hover:text-red-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </MeasurementTable>
        </div>
      </aside>
    </div>
  );
};
