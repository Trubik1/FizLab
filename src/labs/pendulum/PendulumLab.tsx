import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Play, Plus, RotateCcw, Square, Timer, Trash2, X } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import type { PendulumParams } from '../../physics/pendulum';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';
import { PendulumCanvas, type PendulumTelemetry } from './PendulumCanvas';

interface PendulumRecord {
  id: number;
  lengthM: number;
  massGrams: number;
  cycles: number;
  elapsedS: number;
  measuredPeriodS: number;
}

const PENDULUM_PRESETS: LabPreset[] = [
  {
    id: 'short',
    label: 'Короткий маятник (0.5 м)',
    description: 'Быстрые колебания при l = 0.50 м',
  },
  {
    id: 'long',
    label: 'Длинный маятник (1.4 м)',
    description: 'Медленные колебания при l = 1.40 м',
  },
  {
    id: 'mass-test',
    label: 'Удвоить массу (T не меняется!)',
    description: 'Доказательство независимости периода от массы груза',
  },
];

export const PendulumLab: React.FC = () => {
  const [mode, setMode] = useState<LabMode>('free');
  const [lengthM, setLengthM] = useState<number>(0.8);
  const [massGrams, setMassGrams] = useState<number>(200);
  const [initialAngleDeg, setInitialAngleDeg] = useState<number>(15);
  const [showVectors, setShowVectors] = useState<boolean>(true);
  const [timeScale, setTimeScale] = useState<number>(1);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [resetSignal, setResetSignal] = useState<number>(0);
  const [chartView, setChartView] = useState<'angle' | 'energy'>('angle');

  // Built-in interactive stopwatch & automatic oscillation counter
  const [stopwatchRunning, setStopwatchRunning] = useState<boolean>(false);
  const [stopwatchS, setStopwatchS] = useState<number>(0);
  const [cycleCount, setCycleCount] = useState<number>(0);

  const params: PendulumParams = {
    lengthM,
    massKg: massGrams / 1000,
    damping: 0.004,
  };

  const [telemetry, setTelemetry] = useState<PendulumTelemetry>({
    metrics: {
      angleDeg: initialAngleDeg,
      periodTheoreticalS: 2 * Math.PI * Math.sqrt(lengthM / 9.81),
      frequencyHz: 1 / (2 * Math.PI * Math.sqrt(lengthM / 9.81)),
      potentialEnergyJ: 0,
      kineticEnergyJ: 0,
      totalEnergyJ: 0.05,
      maxSpeedMs: 0,
    },
    simTimeS: 0,
  });

  const [samples, setSamples] = useState<number[]>([]);
  const [records, setRecords] = useState<PendulumRecord[]>([]);

  // Stopwatch ticker synced with simulation speed
  useEffect(() => {
    if (!stopwatchRunning || isPaused) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const dt = ((now - last) / 1000) * timeScale;
      last = now;
      setStopwatchS((t) => t + dt);
    }, 50);
    return () => window.clearInterval(id);
  }, [stopwatchRunning, isPaused, timeScale]);

  const handleTelemetry = useCallback((data: PendulumTelemetry, angleSample: number) => {
    setTelemetry(data);
    setSamples((prev) => [...prev.slice(-119), angleSample]);
  }, []);

  const handleCycleComplete = useCallback(() => {
    setCycleCount((n) => n + 1);
  }, []);

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    setIsPaused(false);
    if (presetId === 'short') {
      setLengthM(0.5);
      setInitialAngleDeg(15);
      setCycleCount(0);
      setStopwatchS(0);
      setResetSignal((n) => n + 1);
    } else if (presetId === 'long') {
      setLengthM(1.4);
      setInitialAngleDeg(15);
      setCycleCount(0);
      setStopwatchS(0);
      setResetSignal((n) => n + 1);
    } else if (presetId === 'mass-test') {
      setMassGrams((m) => (m >= 600 ? 150 : m * 2));
    }
  };

  const handleAddRecord = (): void => {
    labAudio.playRecord();
    const measuredT =
      cycleCount > 0 && stopwatchS > 0.1
        ? stopwatchS / cycleCount
        : telemetry.metrics.periodTheoreticalS;
    setRecords((prev) => [
      {
        id: Date.now(),
        lengthM,
        massGrams,
        cycles: cycleCount > 0 ? cycleCount : 1,
        elapsedS: stopwatchS > 0.1 ? stopwatchS : measuredT,
        measuredPeriodS: measuredT,
      },
      ...prev.slice(0, 9),
    ]);
  };

  const m = telemetry.metrics;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Canvas + Charts */}
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            gradeLabel="9 класс • Колебания"
            title="3. Колебания нитяного (математического) маятника"
            mode={mode}
            onChangeMode={(newMode) => {
              labAudio.playClick();
              setMode(newMode);
            }}
            presets={PENDULUM_PRESETS}
            onApplyPreset={handleApplyPreset}
            showVectors={showVectors}
            onToggleVectors={() => {
              labAudio.playClick();
              setShowVectors((v) => !v);
            }}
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
              setIsPaused(false);
              setCycleCount(0);
              setStopwatchS(0);
              setStopwatchRunning(false);
              setResetSignal((n) => n + 1);
            }}
          />

          <div className="min-h-[380px] flex-1 lg:min-h-[430px]">
            <PendulumCanvas
              params={params}
              initialAngleDeg={initialAngleDeg}
              timeScale={timeScale}
              isPaused={isPaused}
              showVectors={showVectors}
              resetSignal={resetSignal}
              onTelemetry={handleTelemetry}
              onCycleComplete={handleCycleComplete}
            />
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Угол α(t)</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {m.angleDeg.toFixed(1)}°
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Период T</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {m.periodTheoreticalS.toFixed(2)} с
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Частота ν = 1/T</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {m.frequencyHz.toFixed(2)} Гц
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Колебаний N</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">{cycleCount}</div>
            </div>
          </div>
        </section>

        {/* Live Angle Waveform / Energy Conservation Bars */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-sky-600" />
              <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
                {chartView === 'angle'
                  ? 'График угла отклонения α(t), °'
                  : 'Превращение энергии Eп ↔ Eк'}
              </h3>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setChartView('angle')}
                className={`rounded-md px-2.5 py-0.5 ${
                  chartView === 'angle' ? 'bg-sky-600 text-white' : 'text-slate-600'
                }`}
              >
                Угол α(t)
              </button>
              <button
                type="button"
                onClick={() => setChartView('energy')}
                className={`rounded-md px-2.5 py-0.5 ${
                  chartView === 'energy' ? 'bg-sky-600 text-white' : 'text-slate-600'
                }`}
              >
                Энергия Eп ↔ Eк
              </button>
            </div>
          </div>

          {chartView === 'angle' ? (
            <LiveChartCanvas
              mode="waveform"
              samples={samples}
              referenceLine={0}
              minVal={-Math.max(20, initialAngleDeg + 5)}
              maxVal={Math.max(20, initialAngleDeg + 5)}
              unitLabel="°"
            />
          ) : (
            <LiveChartCanvas
              mode="energy-bars"
              potentialJ={m.potentialEnergyJ}
              kineticJ={m.kineticEnergyJ}
              totalJ={Math.max(0.005, m.totalEnergyJ)}
            />
          )}
        </section>
      </div>

      {/* Right: Stopwatch, Controls, Formulas/LabWork, Table */}
      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        {/* Built-in Interactive Stopwatch */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Timer className="h-4 w-4 text-sky-600" />
              <h3 className="text-sm font-bold text-slate-900">Секундомер и счётчик N</h3>
            </div>
            <span className="font-mono-tech rounded bg-sky-50 px-2 py-0.5 text-xs font-bold text-sky-700 tabular-nums">
              N = {cycleCount}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5">
            <div className="font-mono-tech text-xl font-bold text-slate-900 tabular-nums">
              {stopwatchS.toFixed(2)} <span className="text-xs font-normal text-slate-500">с</span>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  labAudio.playClick();
                  setStopwatchRunning((r) => !r);
                }}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition ${
                  stopwatchRunning
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {stopwatchRunning ? (
                  <>
                    <Square className="h-3 w-3" /> Стоп
                  </>
                ) : (
                  <>
                    <Play className="h-3 w-3" /> Старт
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  labAudio.playClick();
                  setStopwatchRunning(false);
                  setStopwatchS(0);
                  setCycleCount(0);
                }}
                title="Обнулить секундомер"
                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Parameters */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-sm font-bold text-slate-900">Параметры маятника</h3>

          <div className="space-y-3 text-xs">
            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">Длина нити l (м)</span>
                <input
                  type="number"
                  min={0.15}
                  max={2.5}
                  step={0.05}
                  value={lengthM}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 0.1) setLengthM(Math.min(v, 3));
                  }}
                  className="font-mono-tech w-24 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-right font-bold text-sky-700"
                />
              </div>
              <input
                type="range"
                min={0.2}
                max={2.0}
                step={0.05}
                value={Math.min(lengthM, 2.0)}
                onChange={(e) => setLengthM(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-sky-600"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">Масса груза m (г)</span>
                <input
                  type="number"
                  min={20}
                  max={2000}
                  step={20}
                  value={massGrams}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 10) setMassGrams(Math.min(v, 3000));
                  }}
                  className="font-mono-tech w-24 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-right font-bold text-emerald-700"
                />
              </div>
              <input
                type="range"
                min={50}
                max={1000}
                step={25}
                value={Math.min(massGrams, 1000)}
                onChange={(e) => setMassGrams(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-emerald-600"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">Начальный угол α₀ (°)</span>
                <span className="font-mono-tech font-bold text-sky-700">{initialAngleDeg}°</span>
              </div>
              <input
                type="range"
                min={3}
                max={45}
                step={1}
                value={initialAngleDeg}
                onChange={(e) => {
                  setInitialAngleDeg(Number(e.target.value));
                  setResetSignal((n) => n + 1);
                }}
                className="h-2 w-full cursor-pointer accent-sky-600"
              />
            </div>
          </div>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Период колебаний',
                symbolic: 'T = 2π · √(l / g)',
                substituted: `2π · √(${lengthM.toFixed(2)} / 9.81)`,
                result: `${m.periodTheoreticalS.toFixed(2)} с`,
                accentClass: 'text-emerald-600',
              },
              {
                label: '2. Частота колебаний',
                symbolic: 'ν = 1 / T',
                substituted: `1 / ${m.periodTheoreticalS.toFixed(2)}`,
                result: `${m.frequencyHz.toFixed(2)} Гц`,
                accentClass: 'text-sky-700',
              },
            ]}
          />
        ) : (
          <LabWorkPanel
            goal="Измерить период колебаний нитяного маятника с помощью секундомера и проверить формулу T = 2π√(l/g)."
            steps={[
              'Задайте длину нити l (например, 0.80 м) и отклоните маятник на небольшой угол (10–15°).',
              'Нажмите «Старт» на секундомере и отсчитайте N = 10 полных колебаний.',
              'Вычислите период T = t / N и введите результат ниже для проверки погрешности.',
            ]}
            targetLabel="Период колебаний маятника T"
            targetUnit="с"
            referenceValue={m.periodTheoreticalS}
            tolerancePercent={5}
            hintText="Разделите измеренное время t на число колебаний N (или проверьте по формуле 2π·√(l/9.81))."
          />
        )}

        {/* Measurement Table */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Таблица замеров</h3>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={handleAddRecord}
                className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
              >
                <Plus className="h-3.5 w-3.5" />
                В таблицу
              </button>
              {records.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    labAudio.playClick();
                    setRecords([]);
                  }}
                  title="Очистить всё"
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="py-1 pr-2">l, м</th>
                  <th className="py-1 pr-2">m, г</th>
                  <th className="py-1 pr-2">N</th>
                  <th className="py-1 pr-2">T, с</th>
                  <th className="py-1 text-right">×</th>
                </tr>
              </thead>
              <tbody className="font-mono-tech divide-y divide-slate-100">
                {records.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-center font-sans text-slate-400">
                      Нажмите «В таблицу», чтобы зафиксировать замер
                    </td>
                  </tr>
                ) : (
                  records.map((r) => (
                    <tr key={r.id}>
                      <td className="py-1 pr-2">{r.lengthM.toFixed(2)}</td>
                      <td className="py-1 pr-2">{r.massGrams}</td>
                      <td className="py-1 pr-2">{r.cycles}</td>
                      <td className="py-1 pr-2 font-semibold text-emerald-600">
                        {r.measuredPeriodS.toFixed(2)}
                      </td>
                      <td className="py-1 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            labAudio.playClick();
                            setRecords((prev) => prev.filter((item) => item.id !== r.id));
                          }}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </aside>
    </div>
  );
};
