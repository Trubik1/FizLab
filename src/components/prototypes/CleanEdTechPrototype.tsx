import React from 'react';
import {
  Activity,
  Calculator,
  Clock,
  Eye,
  EyeOff,
  FlaskConical,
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

const TIME_SCALES = [
  { value: 0.1, label: '0.1×' },
  { value: 0.25, label: '0.25×' },
  { value: 0.5, label: '0.5×' },
  { value: 1, label: '1×' },
];

export const CleanEdTechPrototype: React.FC<PrototypeProps> = ({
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
  const eqCm = telemetry.equilibriumCm;
  const periodS = telemetry.periodS;

  return (
    <div className="min-h-[calc(100svh-49px)] bg-[#F1F5F9] text-slate-900">
      {/* Crisp Scientific Top Bar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-600 text-white shadow-sm">
              <FlaskConical className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900">
                ФизЛаб • Практикум
              </h1>
              <p className="text-xs text-slate-500">
                Школьная программа РБ • 9–11 классы
              </p>
            </div>
          </div>

          <nav className="flex max-w-full items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {labs.map((lab) => {
              const isActive = lab.id === activeLabId;
              return (
                <button
                  key={lab.id}
                  type="button"
                  onClick={() => onSelectLab(lab)}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    isActive
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                  }`}
                >
                  {lab.shortTitle}
                  {lab.status === 'planned' && (
                    <span className="ml-1.5 rounded bg-slate-200/90 px-1 py-0.5 text-[10px] text-slate-600">
                      11 кл
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-3 py-4 sm:px-6">
        {labNotice && (
          <div className="mb-4 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-medium text-sky-900">
            {labNotice}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left / Main Stage: Canvas + Live Amplitude Graph */}
          <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
            <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              {/* Bench Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-700">
                      9 класс • g = 9.81 м/с²
                    </span>
                    <span className="text-xs text-slate-400">Механика</span>
                  </div>
                  <h2 className="mt-0.5 text-sm font-bold text-slate-900 sm:text-base">
                    Закон Гука и колебания пружинного маятника
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleVectors}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                      showVectors
                        ? 'border-sky-200 bg-sky-50 text-sky-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {showVectors ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    Векторы
                  </button>
                  <button
                    type="button"
                    onClick={onTogglePause}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    {isPaused ? <Play className="h-3.5 w-3.5 text-emerald-600" /> : <Pause className="h-3.5 w-3.5 text-amber-600" />}
                    {isPaused ? 'Пуск' : 'Пауза'}
                  </button>
                  <button
                    type="button"
                    onClick={onPluck}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-sky-700"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    Оттянуть на {amplitudeCm} см
                  </button>
                  <button
                    type="button"
                    onClick={onReset}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Сброс
                  </button>
                </div>
              </div>

              {/* 60 FPS Canvas */}
              <div className="min-h-[370px] flex-1 lg:min-h-[430px]">
                <DemoCanvas
                  theme="clean-edtech"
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

              {/* Live Metrics Bar */}
              <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
                <div>
                  <div className="text-[11px] font-medium text-slate-500">Текущее Δx(t)</div>
                  <div className="font-mono-tech text-sm font-bold text-sky-700">
                    {telemetry.extensionCm.toFixed(2)} см
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500">Сила тяжести Fтяж</div>
                  <div className="font-mono-tech text-sm font-bold text-red-600">
                    {telemetry.forceGravityN.toFixed(2)} Н
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500">Сила упругости Fупр</div>
                  <div className="font-mono-tech text-sm font-bold text-emerald-600">
                    {telemetry.forceElasticN.toFixed(2)} Н
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500">Период T</div>
                  <div className="font-mono-tech text-sm font-bold text-slate-800">
                    {periodS.toFixed(2)} с
                  </div>
                </div>
              </div>
            </section>

            {/* Always-Visible Responsive Amplitude Graph (Desktop + Mobile) */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-sky-600" />
                  <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
                    График колебаний и амплитуды Δx(t), см
                  </h3>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-0.5 w-3 bg-sky-600" /> Δx(t)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-0.5 w-3 border-t-2 border-dashed border-emerald-600" /> Δx₀ ={' '}
                    {eqCm.toFixed(1)} см
                  </span>
                </div>
              </div>
              <LiveOscilloscope
                theme="clean-edtech"
                samples={samples}
                equilibriumCm={eqCm}
                amplitudeCm={amplitudeCm}
              />
            </section>
          </div>

          {/* Right Column: Arbitrary Inputs, Time Scale, Live Substituted Formulas & Table */}
          <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
            {/* Controls Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Параметры установки</h3>
                <div className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                    {TIME_SCALES.map((s) => (
                      <button
                        key={s.value}
                        type="button"
                        onClick={() => onChangeTimeScale(s.value)}
                        className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                          timeScale === s.value
                            ? 'bg-sky-600 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Mass: arbitrary input + slider */}
              <div className="mb-3.5">
                <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                  <label htmlFor="mass-input" className="font-semibold text-slate-700">
                    Масса груза m (г)
                  </label>
                  <input
                    id="mass-input"
                    type="number"
                    min={10}
                    max={5000}
                    step={10}
                    value={massGrams}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val) && val > 0) onChangeMassGrams(Math.min(val, 5000));
                    }}
                    className="font-mono-tech w-24 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-right text-xs font-bold text-sky-700 focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <input
                  type="range"
                  min={50}
                  max={1000}
                  step={25}
                  value={Math.min(massGrams, 1000)}
                  onChange={(e) => onChangeMassGrams(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-sky-600"
                />
              </div>

              {/* Stiffness: arbitrary input + slider */}
              <div className="mb-3.5">
                <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                  <label htmlFor="stiffness-input" className="font-semibold text-slate-700">
                    Жёсткость пружины k (Н/м)
                  </label>
                  <input
                    id="stiffness-input"
                    type="number"
                    min={1}
                    max={500}
                    step={1}
                    value={params.stiffnessNm}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val) && val >= 1) onChangeStiffness(Math.min(val, 500));
                    }}
                    className="font-mono-tech w-24 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-right text-xs font-bold text-sky-700 focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <input
                  type="range"
                  min={10}
                  max={120}
                  step={5}
                  value={Math.min(params.stiffnessNm, 120)}
                  onChange={(e) => onChangeStiffness(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-sky-600"
                />
              </div>

              {/* Initial Amplitude A: arbitrary input + slider */}
              <div>
                <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                  <label htmlFor="amp-input" className="font-semibold text-slate-700">
                    Амплитуда оттягивания A (см)
                  </label>
                  <input
                    id="amp-input"
                    type="number"
                    min={1}
                    max={25}
                    step={0.5}
                    value={amplitudeCm}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val) && val >= 0) onChangeAmplitudeCm(Math.min(val, 25));
                    }}
                    className="font-mono-tech w-24 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-right text-xs font-bold text-emerald-700 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <input
                  type="range"
                  min={1}
                  max={20}
                  step={0.5}
                  value={Math.min(amplitudeCm, 20)}
                  onChange={(e) => onChangeAmplitudeCm(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-emerald-600"
                />
              </div>
            </div>

            {/* Live Substituted Formulas Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-2.5 flex items-center gap-2">
                <Calculator className="h-4 w-4 text-sky-600" />
                <h3 className="text-sm font-bold text-slate-900">Расчёт по формулам (онлайн)</h3>
              </div>

              <div className="font-mono-tech space-y-2 text-[11.5px] tabular-nums">
                <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
                  <div className="font-sans text-[11px] font-semibold text-slate-500">
                    1. Сила тяжести: Fтяж = m · g
                  </div>
                  <div className="mt-0.5 text-slate-800">
                    Fтяж = {params.massKg.toFixed(3)} · 9.81 ={' '}
                    <span className="font-bold text-red-600">
                      {telemetry.forceGravityN.toFixed(2)} Н
                    </span>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
                  <div className="font-sans text-[11px] font-semibold text-slate-500">
                    2. Равновесное удлинение: Δx₀ = (m · g) / k
                  </div>
                  <div className="mt-0.5 text-slate-800">
                    Δx₀ = {telemetry.forceGravityN.toFixed(2)} / {params.stiffnessNm} ={' '}
                    <span className="font-bold text-sky-700">{eqCm.toFixed(2)} см</span>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
                  <div className="font-sans text-[11px] font-semibold text-slate-500">
                    3. Период колебаний: T = 2π · √(m / k)
                  </div>
                  <div className="mt-0.5 text-slate-800">
                    T = 2π · √({params.massKg.toFixed(3)} / {params.stiffnessNm}) ={' '}
                    <span className="font-bold text-emerald-700">{periodS.toFixed(2)} с</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Measurement Table with Per-Row Delete */}
            <div className="flex flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Таблица замеров</h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onAddRecord}
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    В таблицу
                  </button>
                  {records.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearRecords}
                      title="Очистить всю таблицу"
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-400 transition hover:border-red-200 hover:text-red-600"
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
                      <th className="py-1.5 pr-2">m, г</th>
                      <th className="py-1.5 pr-2">F, Н</th>
                      <th className="py-1.5 pr-2">Δx, см</th>
                      <th className="py-1.5 pr-2">k, Н/м</th>
                      <th className="py-1.5 text-right">Удалить</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono-tech divide-y divide-slate-100">
                    {records.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-5 text-center font-sans text-slate-400">
                          Нажмите «В таблицу», чтобы зафиксировать замер
                        </td>
                      </tr>
                    ) : (
                      records.map((r) => {
                        const kExp = r.extensionCm > 0.05 ? r.forceGravityN / (r.extensionCm / 100) : 0;
                        return (
                          <tr key={r.id}>
                            <td className="py-1.5 pr-2 text-slate-700">{r.massGrams}</td>
                            <td className="py-1.5 pr-2 text-red-600">{r.forceGravityN.toFixed(2)}</td>
                            <td className="py-1.5 pr-2 font-semibold text-sky-700">
                              {r.extensionCm.toFixed(2)}
                            </td>
                            <td className="py-1.5 pr-2 text-slate-700">{kExp.toFixed(1)}</td>
                            <td className="py-1.5 text-right">
                              <button
                                type="button"
                                onClick={() => onDeleteRecord(r.id)}
                                title="Удалить строку"
                                className="inline-flex rounded p-1 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
};
