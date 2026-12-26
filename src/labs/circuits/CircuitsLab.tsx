import React, { useState } from 'react';
import { Activity, AlertTriangle, Plus, Trash2, X, Zap } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { type CircuitParams, computeCircuit } from '../../physics/circuits';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';
import { CircuitsCanvas } from './CircuitsCanvas';

interface CircuitRecord {
  id: number;
  rOhm: number;
  currentA: number;
  voltageV: number;
  powerW: number;
}

const CIRCUITS_PRESETS: LabPreset[] = [
  {
    id: 'normal',
    label: 'Нормальная нагрузка',
    description: 'ℰ=6 В, r=1 Ом, R=5 Ом → I=1 А, U=5 В, η=83.3%',
  },
  {
    id: 'short',
    label: 'Виртуальное КЗ (R=0)',
    description: 'Короткое замыкание: Iкз = ℰ/r = 6 А, U = 0, срабатывание защиты',
  },
];

const HIDDEN_EMF_V = 9.0;
const HIDDEN_R_OHM = 1.5;

export const CircuitsLab: React.FC = () => {
  const [mode, setMode] = useState<LabMode>('free');
  const [emfV, setEmfV] = useState<number>(6.0);
  const [internalR, setInternalR] = useState<number>(1.0);
  const [loadR, setLoadR] = useState<number>(5.0);
  const [isClosed, setIsClosed] = useState<boolean>(true);
  const [showVectors, setShowVectors] = useState<boolean>(true);
  const [records, setRecords] = useState<CircuitRecord[]>([]);

  const params: CircuitParams = {
    emfV: mode === 'labwork' ? HIDDEN_EMF_V : emfV,
    internalResistanceOhm: mode === 'labwork' ? HIDDEN_R_OHM : internalR,
    loadResistanceOhm: loadR,
    isClosed,
  };

  const metrics = computeCircuit(params);

  const handleApplyPreset = (presetId: string): void => {
    setMode('free');
    setIsClosed(true);
    setEmfV(6.0);
    setInternalR(1.0);
    if (presetId === 'normal') {
      labAudio.playClick();
      setLoadR(5.0);
    } else if (presetId === 'short') {
      labAudio.playSnap();
      setLoadR(0);
    }
  };

  const handleAddRecord = (): void => {
    labAudio.playRecord();
    setRecords((prev) => [
      {
        id: Date.now(),
        rOhm: loadR,
        currentA: metrics.currentA,
        voltageV: metrics.terminalVoltageV,
        powerW: metrics.loadPowerW,
      },
      ...prev.slice(0, 9),
    ]);
  };

  return (
    <>
    <section className="mb-4 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm leading-relaxed text-slate-800">
      <h2 className="mb-1 font-bold">Почему ток меняется</h2>
      <p>Батарея создаёт напряжение, а сопротивление мешает движению зарядов. В полной цепи ток I = ε / (R + r), где R — сопротивление нагрузки, r — сопротивление внутри батареи, ε — её ЭДС.</p>
      <p className="mt-2">Увеличьте сопротивление нагрузки. Сравните показание тока до и после и понаблюдайте за движением зарядов.</p>
    </section>
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Canvas + U(I) Chart */}
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              setMode(m);
              if (m === 'labwork') {
                setLoadR(4.5);
                setIsClosed(true);
              }
            }}
            presets={CIRCUITS_PRESETS}
            onApplyPreset={handleApplyPreset}
            showVectors={showVectors}
            onToggleVectors={() => {
              labAudio.playClick();
              setShowVectors((v) => !v);
            }}
            onReset={() => {
              labAudio.playClick();
              setLoadR(5.0);
              setIsClosed(true);
            }}
          />

          {metrics.isShortCircuit && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-800">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-red-600" />
                Виртуальное короткое замыкание (R = 0): ток Iкз = {metrics.shortCircuitCurrentA.toFixed(1)} А, вся мощность выделяется внутри источника!
              </div>
              <button
                type="button"
                onClick={() => {
                  labAudio.playClick();
                  setLoadR(5.0);
                }}
                className="rounded-lg bg-red-600 px-2.5 py-1 text-white hover:bg-red-700"
              >
                Восстановить нагрузку
              </button>
            </div>
          )}

          <div className="min-h-[380px] flex-1 lg:min-h-[430px]">
            <CircuitsCanvas
              params={params}
              metrics={metrics}
              showVectors={showVectors}
              hideSourceLabels={mode === 'labwork'}
              onToggleSwitch={() => setIsClosed((c) => !c)}
            />
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Ток в цепи I</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {metrics.currentA.toFixed(2)} А
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Напряжение U</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {metrics.terminalVoltageV.toFixed(2)} В
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Мощность Pнаг</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {metrics.loadPowerW.toFixed(2)} Вт
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">КПД η</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {metrics.efficiencyPct === null ? '—' : `${metrics.efficiencyPct.toFixed(1)}%`}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-600" />
            <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
              Вольт-амперная характеристика источника U(I) по замерам
            </h3>
          </div>
          <LiveChartCanvas
            mode="scatter-line"
            points={records.map((r) => ({ x: r.currentA, y: r.voltageV }))}
            slope={0}
            maxX={Math.ceil(metrics.shortCircuitCurrentA + 1)}
            maxY={Math.ceil(params.emfV + 1)}
            xLabel="I, А"
            yLabel="U, В"
          />
        </section>
      </div>

      {/* Right: Controls, Formulas / LabWork, Table */}
      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Zap className="h-4 w-4 text-sky-600" />
              Параметры цепи
            </h3>
            <button
              type="button"
              onClick={() => {
                labAudio.playClick();
                setIsClosed((c) => !c);
              }}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                isClosed
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                  : 'bg-red-50 text-red-700 ring-1 ring-red-200'
              }`}
            >
              {isClosed ? 'Ключ замкнут' : 'Ключ разомкнут'}
            </button>
          </div>

          <div className="space-y-3 text-xs">
            {mode === 'free' && (
              <>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-semibold text-slate-700">ЭДС источника ℰ (В)</span>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      step={0.5}
                      value={emfV}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v) && v >= 1) setEmfV(Math.min(v, 12));
                      }}
                      className="font-mono-tech w-20 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-right font-bold text-sky-700"
                    />
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={12}
                    step={0.5}
                    value={emfV}
                    onChange={(e) => setEmfV(Number(e.target.value))}
                    className="h-2 w-full cursor-pointer accent-sky-600"
                  />
                </div>

                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-semibold text-slate-700">Внутреннее r (Ом)</span>
                    <input
                      type="number"
                      min={0.1}
                      max={5}
                      step={0.1}
                      value={internalR}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v) && v >= 0.1) setInternalR(Math.min(v, 5));
                      }}
                      className="font-mono-tech w-20 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-right font-bold text-red-600"
                    />
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={5}
                    step={0.1}
                    value={internalR}
                    onChange={(e) => setInternalR(Number(e.target.value))}
                    className="h-2 w-full cursor-pointer accent-red-600"
                  />
                </div>
              </>
            )}

            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">Нагрузка реостата R (Ом)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.5}
                  value={loadR}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 0) setLoadR(Math.min(v, 100));
                  }}
                  className="font-mono-tech w-20 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-right font-bold text-emerald-700"
                />
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={0.5}
                value={loadR}
                onChange={(e) => setLoadR(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-emerald-600"
              />
            </div>
          </div>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Закон Ома для полной цепи',
                symbolic: 'I = ℰ / (R + r)',
                substituted: isClosed ? `${params.emfV} / (${loadR} + ${params.internalResistanceOhm})` : 'цепь разомкнута',
                result: `${metrics.currentA.toFixed(2)} А`,
                accentClass: 'text-sky-700',
              },
              {
                label: '2. Напряжение на нагрузке',
                symbolic: 'U = ℰ − I · r',
                substituted: `${params.emfV} − ${metrics.currentA.toFixed(2)} · ${params.internalResistanceOhm}`,
                result: `${metrics.terminalVoltageV.toFixed(2)} В`,
                accentClass: 'text-emerald-600',
              },
              {
                label: '3. Баланс мощностей',
                symbolic: 'ℰI = Pнаг + Pвнутр',
                substituted: `${metrics.loadPowerW.toFixed(2)} + ${metrics.internalPowerW.toFixed(2)}`,
                result: `${metrics.totalPowerW.toFixed(2)} Вт`,
                accentClass: 'text-slate-800',
              },
            ]}
          />
        ) : (
          <LabWorkPanel
            goal="Определить ЭДС (ℰ) и внутреннее сопротивление (r) источника тока по показаниям амперметра и вольтметра."
            steps={[
              'Разомкните ключ и снимите ЭДС источника ℰ по вольтметру.',
              'Замкните ключ и запишите 3–4 пары (I, U) при разных положениях реостата R.',
              'Вычислите внутреннее сопротивление r = (ℰ − U) / I и проверьте ответ.',
            ]}
            targetLabel="Внутреннее сопротивление r"
            targetUnit="Ом"
            referenceValue={HIDDEN_R_OHM}
            tolerancePercent={6}
            hintText="Снимите U₀ при разомкнутом ключе (= ℰ), затем при замкнутом ключе вычислите r = (ℰ − U)/I."
          />
        )}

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
                  <th className="py-1 pr-2">R, Ом</th>
                  <th className="py-1 pr-2">I, А</th>
                  <th className="py-1 pr-2">U, В</th>
                  <th className="py-1 pr-2">P, Вт</th>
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
                      <td className="py-1 pr-2">{r.rOhm.toFixed(1)}</td>
                      <td className="py-1 pr-2 font-semibold text-sky-700">
                        {r.currentA.toFixed(2)}
                      </td>
                      <td className="py-1 pr-2 text-emerald-600">{r.voltageV.toFixed(2)}</td>
                      <td className="py-1 pr-2">{r.powerW.toFixed(2)}</td>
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
    </>
  );
};
