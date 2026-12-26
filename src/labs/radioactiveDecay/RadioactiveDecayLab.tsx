import React, { useEffect, useRef, useState } from 'react';
import { Activity, Atom, Plus, Trash2, X } from 'lucide-react';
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
  const [mode, setMode] = useState<LabMode>('free');
  const [initialCount, setInitialCount] = useState<number>(1024);
  const [halfLifeS, setHalfLifeS] = useState<number>(4.0);
  const [seed, setSeed] = useState<number>(42);
  const [showVectors, setShowVectors] = useState<boolean>(true);
  const [timeScale, setTimeScale] = useState<number>(1);
  const [isPaused, setIsPaused] = useState<boolean>(false);

  const [simTimeS, setSimTimeS] = useState<number>(0);
  const [remainingCount, setRemainingCount] = useState<number>(initialCount);
  const [samples, setSamples] = useState<DecaySample[]>([{ x: 0, y: initialCount }]);
  const [halfTime, setHalfTime] = useState<number | null>(null);
  const [records, setRecords] = useState<DecayRecord[]>([]);

  const effectiveT = mode === 'labwork' ? HIDDEN_HALF_LIFE_S : halfLifeS;
  const [firstDecayTimes] = useState(() => generateDecayTimes(initialCount, effectiveT, seed));
  const decayTimesRef = useRef<Float32Array>(firstDecayTimes);
  const timeRef = useRef<number>(0);
  const lastSampleRef = useRef(0);
  const halfReachedRef = useRef(false);

  const resetSample = (count: number, tHalf: number, nextSeed: number): void => {
    decayTimesRef.current = generateDecayTimes(count, tHalf, nextSeed);
    timeRef.current = 0;
    setSimTimeS(0);
    setRemainingCount(count);
    setSamples([{ x: 0, y: count }]);
    lastSampleRef.current = 0;
    halfReachedRef.current = false;
    setHalfTime(null);
    setRecords([]);
  };

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({ timeScale, isPaused, showVectors });

  useEffect(() => {
    stateRef.current = { timeScale, isPaused, showVectors };
  }, [timeScale, isPaused, showVectors]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bead = (colors: [string,string,string]) => {
      const tile=document.createElement('canvas');tile.width=32;tile.height=32;
      const t=tile.getContext('2d')!;
      const g=t.createRadialGradient(11,9,1,16,16,15);
      g.addColorStop(0,colors[0]);g.addColorStop(.55,colors[1]);g.addColorStop(1,colors[2]);
      t.fillStyle=g;t.beginPath();t.arc(16,16,14,0,Math.PI*2);t.fill();
      t.strokeStyle='rgba(20,47,65,.20)';t.lineWidth=1.2;t.stroke();
      return tile;
    };
    const aliveBead=bead(['#d5f4fd','#459fbc','#176283']);
    const recentBead=bead(['#fff1cd','#e8a250','#9a5a28']);
    const decayedBead=bead(['#f1f5f6','#b7c5ce','#869da8']);
    let width = container.clientWidth;
    let height = container.clientHeight;
    const resize = (): void => {
      const rect = container.getBoundingClientRect();
      width = Math.max(280, Math.floor(rect.width));
      height = Math.max(320, Math.floor(rect.height));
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

      if (!cur.isPaused && now - lastUi > 100) {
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

      // Each visible bead corresponds to exactly one simulated nucleus.
      // The tray is an educational counting model, not literal atomic imaging.
      const bg=ctx.createLinearGradient(0,0,0,height);
      bg.addColorStop(0,'#eaf1f4');bg.addColorStop(.7,'#f5f7f8');bg.addColorStop(1,'#d7e1e6');
      ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);
      const trayW=Math.min(width-28,height*2),trayH=height-93;
      const trayX=(width-trayW)/2,trayY=50;
      ctx.save();ctx.shadowColor='rgba(40,71,87,.22)';ctx.shadowBlur=15;ctx.shadowOffsetY=6;
      const frame=ctx.createLinearGradient(0,trayY,0,trayY+trayH);frame.addColorStop(0,'#94acb7');frame.addColorStop(.08,'#e1e8ea');frame.addColorStop(.78,'#d5e0e6');frame.addColorStop(1,'#96aebc');
      ctx.fillStyle=frame;ctx.strokeStyle='#8ca6b1';ctx.lineWidth=1;ctx.beginPath();ctx.roundRect(trayX,trayY,trayW,trayH,13);ctx.fill();ctx.stroke();ctx.restore();
      ctx.fillStyle='#f1f6f7';ctx.strokeStyle='#a7bdc8';ctx.beginPath();ctx.roundRect(trayX+11,trayY+11,trayW-22,trayH-22,8);ctx.fill();ctx.stroke();
      const n=times.length;
      const usableW=trayW-38,usableH=trayH-38;
      const cols=Math.ceil(Math.sqrt(n*usableW/usableH)),rows=Math.ceil(n/cols);
      const cell=Math.min(usableW/cols,usableH/rows);
      const x0=trayX+(trayW-cols*cell)/2,y0=trayY+(trayH-rows*cell)/2;
      const r=Math.min(13,cell*.39);
      // At very dense grids, keep crisp circles rather than upscaled gradients.
      for(let i=0;i<n;i++){
        const cx=x0+(i%cols+.5)*cell,cy=y0+(Math.floor(i/cols)+.5)*cell;
        const isAlive=times[i]>t,justDecayed=!isAlive&&t-times[i]<.25;
        if(r>=2.4)ctx.drawImage(isAlive?aliveBead:justDecayed?recentBead:decayedBead,cx-r,cy-r,r*2,r*2);
        else {ctx.fillStyle=isAlive?'#2086ae':justDecayed?'#d99042':'#b9cad2';ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fill();}
      }
      ctx.textAlign='left';ctx.fillStyle='#405d6b';ctx.font='700 10px system-ui,sans-serif';
      ctx.fillText('УЧЕБНЫЙ ОБРАЗЕЦ',trayX+3,19);
      ctx.fillStyle='#193a50';ctx.font='700 13px ui-monospace,monospace';
      if(cur.showVectors)ctx.fillText(`N = ${alive} / ${n}`,trayX+3,36,trayW-100);
      ctx.fillStyle='#476473';ctx.textAlign='right';ctx.font='600 11px ui-monospace,monospace';
      if(cur.showVectors)ctx.fillText(`t = ${t.toFixed(1)} с`,trayX+trayW-3,36);
      ctx.fillStyle='#536d7a';ctx.textAlign='center';ctx.font='600 10px system-ui,sans-serif';
      ctx.fillText('Одна точка = одно ядро в модели',width/2,height-17,width-24);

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
    resetSample(nextCnt, 4.0, nextSeed);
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
                setInitialCount(1024);
                setIsPaused(true);
                resetSample(1024, HIDDEN_HALF_LIFE_S, seed);
              } else {
                resetSample(initialCount, halfLifeS, seed);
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

          <div ref={containerRef} className="min-h-[360px] flex-1 lg:min-h-[410px]">
            <canvas ref={canvasRef} className="block h-full w-full" role="img" aria-label="Синие ядра ещё не распались, оранжевые только что распались, серые уже распались" />
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-slate-100 px-4 py-2 text-[11px] text-slate-700"><span><i aria-hidden="true" className="mr-1.5 inline-block size-2.5 rounded-full bg-sky-600" />Не распалось</span><span><i aria-hidden="true" className="mr-1.5 inline-block size-2.5 rounded-full bg-amber-500" />Только что распалось</span><span><i aria-hidden="true" className="mr-1.5 inline-block size-2.5 rounded-full bg-slate-300" />Распалось</span></div>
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
          <p className="mt-2 text-xs text-slate-600">Пунктир — N₀/2. {halfTime !== null ? `Первый отсчёт ниже половины: t ≈ ${halfTime.toFixed(1)} с.` : 'Начни наблюдение и найди пересечение кривой с половиной.'}</p>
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
                label: '2. Закон распада',
                symbolic: 'N(t) = N₀ · 2^(−t/T½)',
                substituted: `${initialCount} · 2^(−${simTimeS.toFixed(1)}/${effectiveT.toFixed(1)})`,
                result: `${expN.toFixed(0)} ядер`,
                accentClass: 'text-emerald-600',
              },
            ]}
          />
        ) : (
          <LabWorkPanel
            goal="Определить неизвестный период полураспада T½ образца, наблюдая за уменьшением числа ядер вдвое."
            steps={[
              'Нажмите «Продолжить» и следите за первым отсчётом N(t) ≤ 512 из 1024 ядер.',
              'Запишите время t₁/₂ и при желании проверьте ещё через один интервал (до 256).',
              'Введите найденный период полураспада T½ ниже.',
            ]}
            targetLabel="Период полураспада T½"
            targetUnit="с"
            referenceValue={HIDDEN_HALF_LIFE_S}
            tolerancePercent={10}
            hintText="Из-за случайности распада число ядер может перескочить точную половину. Важен первый отсчёт N ≤ N₀/2."
            disabledReason={halfTime === null ? "Сначала запусти опыт и дождись, когда число ядер станет не больше половины начального." : undefined}
          />
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Таблица замеров</h3>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  labAudio.playRecord();
                  setRecords((prev) => [
                    {
                      id: Date.now(),
                      timeS: simTimeS,
                      remaining: remainingCount,
                      expected: expN,
                    },
                    ...prev.slice(0, 9),
                  ]);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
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
          <table className="w-full text-left text-xs tabular-nums">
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
                <tr key={r.id}>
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
          </table>
        </div>
      </aside>
    </div>
  );
};
