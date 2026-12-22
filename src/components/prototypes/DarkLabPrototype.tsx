import React from 'react';
import {
  Activity,
  Atom,
  Eye,
  EyeOff,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { DemoCanvas } from '../DemoCanvas';
import { LiveOscilloscope } from '../LiveOscilloscope';
import type { PrototypeProps } from './types';

export const DarkLabPrototype: React.FC<PrototypeProps> = ({
  labs,
  activeLabId,
  onSelectLab,
  labNotice,
  params,
  amplitudeCm,
  timeScale,
  isPaused,
  onChangeMassGrams,
  onChangeStiffness,
  onChangeAmplitudeCm,
  onChangeTimeScale,
  onTogglePause,
  showVectors,
  onToggleVectors,
  pluckSignal,
  resetSignal,
  onPluck,
  onReset,
  telemetry,
  samples,
  onTelemetry,
  records,
  onAddRecord,
  onDeleteRecord,
  onClearRecords,
}) => {
  const massGrams = Math.round(params.massKg * 1000);

  return (
    <div className="bg-cyber-grid min-h-[calc(100svh-49px)] bg-[#070B12] text-slate-100">
      <div className="mx-auto max-w-[1440px] px-3 py-4 sm:px-6">
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-500/20 bg-slate-900/75 px-4 py-3 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-cyan-400/40 bg-cyan-500/10 text-cyan-300">
              <Atom className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-wider text-white uppercase sm:text-base">
                ФизЛаб // Кибер-стенд
              </h1>
              <p className="text-xs text-slate-400">
                9–11 классы • g = 9.81 м/с²
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleVectors}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                showVectors
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-white/10 bg-white/5 text-slate-300'
              }`}
            >
              {showVectors ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              Векторы
            </button>
            <button
              type="button"
              onClick={onTogglePause}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200"
            >
              {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              {isPaused ? 'Пуск' : 'Пауза'}
            </button>
            <button
              type="button"
              onClick={onPluck}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-300"
            >
              <Zap className="h-3.5 w-3.5" />
              Оттянуть ({amplitudeCm} см)
            </button>
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Сброс
            </button>
          </div>
        </header>

        {labNotice && (
          <div className="mb-4 rounded-xl border border-cyan-500/30 bg-cyan-950/60 px-4 py-2.5 text-xs text-cyan-200">
            {labNotice}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <aside className="rounded-xl border border-white/10 bg-slate-900/65 p-3 lg:col-span-3 xl:col-span-2">
            <nav className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
              {labs.map((lab) => (
                <button
                  key={lab.id}
                  type="button"
                  onClick={() => onSelectLab(lab)}
                  className={`shrink-0 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition lg:w-full ${
                    lab.id === activeLabId
                      ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                      : 'border-white/5 bg-slate-950/50 text-slate-300 hover:bg-slate-800/60'
                  }`}
                >
                  {lab.shortTitle}
                </button>
              ))}
            </nav>
          </aside>

          <div className="flex flex-col gap-4 lg:col-span-5 xl:col-span-6">
            <section className="flex flex-col overflow-hidden rounded-xl border border-cyan-500/25 bg-slate-900/60">
              <div className="min-h-[380px] flex-1">
                <DemoCanvas
                  theme="dark-lab"
                  params={params}
                  amplitudeCm={amplitudeCm}
                  timeScale={timeScale}
                  isPaused={isPaused}
                  showVectors={showVectors}
                  pluckSignal={pluckSignal}
                  resetSignal={resetSignal}
                  onTelemetry={onTelemetry}
                />
              </div>
            </section>
            <section className="rounded-xl border border-white/10 bg-slate-900/70 p-3">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
                <Activity className="h-3.5 w-3.5" />
                Осциллограф Δx(t)
              </div>
              <LiveOscilloscope
                theme="dark-lab"
                samples={samples}
                equilibriumCm={telemetry.equilibriumCm}
                amplitudeCm={amplitudeCm}
              />
            </section>
          </div>

          <aside className="flex flex-col gap-4 lg:col-span-4">
            <div className="rounded-xl border border-white/10 bg-slate-900/70 p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-semibold text-cyan-300 uppercase">Параметры</span>
                <div className="flex gap-1">
                  {[0.1, 0.25, 0.5, 1].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => onChangeTimeScale(s)}
                      className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                        timeScale === s ? 'bg-cyan-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {s}×
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <div className="mb-1 flex justify-between">
                    <span>Масса m (г)</span>
                    <input
                      type="number"
                      min={10}
                      max={5000}
                      value={massGrams}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v) && v > 0) onChangeMassGrams(Math.min(v, 5000));
                      }}
                      className="font-mono-tech w-20 rounded bg-slate-950 px-2 py-0.5 text-right text-cyan-300"
                    />
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={1000}
                    step={25}
                    value={Math.min(massGrams, 1000)}
                    onChange={(e) => onChangeMassGrams(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span>Жёсткость k (Н/м)</span>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={params.stiffnessNm}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v) && v >= 1) onChangeStiffness(Math.min(v, 500));
                      }}
                      className="font-mono-tech w-20 rounded bg-slate-950 px-2 py-0.5 text-right text-emerald-300"
                    />
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={120}
                    step={5}
                    value={Math.min(params.stiffnessNm, 120)}
                    onChange={(e) => onChangeStiffness(Number(e.target.value))}
                    className="w-full accent-emerald-400"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span>Амплитуда A (см)</span>
                    <span className="font-mono-tech text-amber-300">{amplitudeCm} см</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={20}
                    step={0.5}
                    value={Math.min(amplitudeCm, 20)}
                    onChange={(e) => onChangeAmplitudeCm(Number(e.target.value))}
                    className="w-full accent-amber-400"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-slate-900/70 p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-cyan-300 uppercase">Замеры</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={onAddRecord}
                    className="inline-flex items-center gap-1 rounded bg-cyan-500 px-2.5 py-1 text-xs font-semibold text-slate-950"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Записать
                  </button>
                  {records.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearRecords}
                      className="rounded border border-white/10 p-1 text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <table className="w-full text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] text-slate-400">
                    <th className="py-1">m, г</th>
                    <th className="py-1">F, Н</th>
                    <th className="py-1">Δx, см</th>
                    <th className="py-1 text-right">×</th>
                  </tr>
                </thead>
                <tbody className="font-mono-tech divide-y divide-white/5">
                  {records.map((r) => (
                    <tr key={r.id}>
                      <td className="py-1">{r.massGrams}</td>
                      <td className="py-1 text-rose-300">{r.forceGravityN.toFixed(2)}</td>
                      <td className="py-1 text-cyan-300">{r.extensionCm.toFixed(2)}</td>
                      <td className="py-1 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteRecord(r.id)}
                          className="text-slate-400 hover:text-rose-400"
                        >
                          <X className="inline h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
