import React from 'react';
import {
  Activity,
  BookOpen,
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

export const TactileLabPrototype: React.FC<PrototypeProps> = ({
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
    <div className="bg-notebook-grid min-h-[calc(100svh-49px)] bg-[#F7F2E7] text-[#2C261F]">
      <div className="mx-auto max-w-[1440px] px-3 py-4 sm:px-6">
        <header className="mb-4 rounded-xl border border-[#D3C7B2] bg-[#FFFDF8] px-4 py-3 shadow-[0_2px_0_#DFD5C3]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#2A6F68] bg-[#E8F3F1] text-[#2A6F68]">
                <BookOpen className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-base font-bold text-[#2C261F]">
                  Лабораторный журнал по физике
                </h1>
                <p className="text-xs text-[#6E6456]">9 класс • g = 9.81 м/с²</p>
              </div>
            </div>

            <nav className="flex max-w-full items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {labs.map((lab) => (
                <button
                  key={lab.id}
                  type="button"
                  onClick={() => onSelectLab(lab)}
                  className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    lab.id === activeLabId
                      ? 'border-[#2A6F68] bg-[#2A6F68] text-white'
                      : 'border-[#D3C7B2] bg-[#FAF6EE] text-[#5C5346]'
                  }`}
                >
                  {lab.shortTitle}
                </button>
              ))}
            </nav>
          </div>
        </header>

        {labNotice && (
          <div className="mb-4 rounded-xl border border-[#D99B26]/60 bg-[#FEF7E6] px-4 py-2 text-xs font-medium text-[#7C530B]">
            {labNotice}
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="flex flex-col gap-4 lg:col-span-7">
            <section className="flex flex-col overflow-hidden rounded-xl border border-[#D3C7B2] bg-[#FFFDF8] shadow-[0_3px_0_#DFD5C3]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7DEC9] bg-[#F5EFE1] px-4 py-2.5">
                <h2 className="text-sm font-bold text-[#2C261F]">Закон Гука</h2>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleVectors}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D3C7B2] bg-white px-2.5 py-1 text-xs font-semibold"
                  >
                    {showVectors ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    Векторы
                  </button>
                  <button
                    type="button"
                    onClick={onTogglePause}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D3C7B2] bg-white px-2.5 py-1 text-xs font-semibold"
                  >
                    {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                    {isPaused ? 'Пуск' : 'Пауза'}
                  </button>
                  <button
                    type="button"
                    onClick={onPluck}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#C84B31]/40 bg-[#FCECE8] px-2.5 py-1 text-xs font-semibold text-[#C84B31]"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    Оттянуть ({amplitudeCm} см)
                  </button>
                  <button
                    type="button"
                    onClick={onReset}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D3C7B2] bg-white px-2.5 py-1 text-xs font-semibold"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Сброс
                  </button>
                </div>
              </div>

              <div className="min-h-[380px] flex-1">
                <DemoCanvas
                  theme="tactile-lab"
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

            <section className="rounded-xl border border-[#D3C7B2] bg-[#FFFDF8] p-3 shadow-[0_3px_0_#DFD5C3]">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#2A6F68]">
                <Activity className="h-3.5 w-3.5" />
                График колебаний Δx(t), см
              </div>
              <LiveOscilloscope
                theme="tactile-lab"
                samples={samples}
                equilibriumCm={telemetry.equilibriumCm}
                amplitudeCm={amplitudeCm}
              />
            </section>
          </div>

          <aside className="flex flex-col gap-4 lg:col-span-5">
            <div className="rounded-xl border border-[#D3C7B2] bg-[#FFFDF8] p-4 shadow-[0_3px_0_#DFD5C3]">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold">Настройка</h3>
                <div className="flex gap-1">
                  {[0.1, 0.25, 0.5, 1].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => onChangeTimeScale(s)}
                      className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                        timeScale === s ? 'bg-[#2A6F68] text-white' : 'bg-[#FAF6EE] text-[#5C5346]'
                      }`}
                    >
                      {s}×
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <div className="mb-1 flex justify-between font-semibold">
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
                      className="font-mono-tech w-20 rounded border border-[#D3C7B2] bg-[#FAF6EE] px-2 py-0.5 text-right"
                    />
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={1000}
                    step={25}
                    value={Math.min(massGrams, 1000)}
                    onChange={(e) => onChangeMassGrams(Number(e.target.value))}
                    className="w-full accent-[#C84B31]"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between font-semibold">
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
                      className="font-mono-tech w-20 rounded border border-[#D3C7B2] bg-[#FAF6EE] px-2 py-0.5 text-right"
                    />
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={120}
                    step={5}
                    value={Math.min(params.stiffnessNm, 120)}
                    onChange={(e) => onChangeStiffness(Number(e.target.value))}
                    className="w-full accent-[#2A6F68]"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between font-semibold">
                    <span>Амплитуда A (см)</span>
                    <span>{amplitudeCm} см</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={20}
                    step={0.5}
                    value={Math.min(amplitudeCm, 20)}
                    onChange={(e) => onChangeAmplitudeCm(Number(e.target.value))}
                    className="w-full accent-[#2A6F68]"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#D3C7B2] bg-[#FFFDF8] p-4 shadow-[0_3px_0_#DFD5C3]">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-bold">Таблица наблюдений</h3>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={onAddRecord}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#2A6F68] px-3 py-1 text-xs font-semibold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Записать
                  </button>
                  {records.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearRecords}
                      className="rounded border border-[#D3C7B2] p-1 text-[#6E6456] hover:text-[#C84B31]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <table className="w-full text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-[#D3C7B2] text-[11px] text-[#6E6456]">
                    <th className="py-1">m, г</th>
                    <th className="py-1">F, Н</th>
                    <th className="py-1">Δx, см</th>
                    <th className="py-1 text-right">×</th>
                  </tr>
                </thead>
                <tbody className="font-mono-tech divide-y divide-[#EDE5D6]">
                  {records.map((r) => (
                    <tr key={r.id}>
                      <td className="py-1">{r.massGrams}</td>
                      <td className="py-1 text-[#C84B31]">{r.forceGravityN.toFixed(2)}</td>
                      <td className="py-1 text-[#2A6F68]">{r.extensionCm.toFixed(2)}</td>
                      <td className="py-1 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteRecord(r.id)}
                          className="text-[#6E6456] hover:text-[#C84B31]"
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
