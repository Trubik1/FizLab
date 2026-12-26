import React, { useState } from 'react';
import { Activity, Flame, Plus, Trash2, X } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computeGasState, type GasProcess, R_GAS } from '../../physics/gasLaws';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';
import { GasLawsCanvas } from './GasLawsCanvas';

interface GasRecord {
  id: number;
  pKpa: number;
  vL: number;
  tK: number;
  pvJ: number;
}

const GAS_PRESETS: LabPreset[] = [
  {
    id: 'boyle',
    label: 'Изотерма (V: 1 → 0.5 л)',
    description: 'ν=0.04 моль, T=300 K: сжатие вдвое удваивает давление (99.8 → 199.5 кПа)',
  },
  {
    id: 'charles',
    label: 'Изобара (T: 300 → 450 K)',
    description: 'p=100 кПа, нагрев с 300 до 450 K увеличивает объём в 1.5 раза',
  },
];

export const GasLawsLab: React.FC = () => {
  const [mode, setMode] = useState<LabMode>('free');
  const [process, setProcess] = useState<GasProcess>('isothermal');
  const [moles, setMoles] = useState<number>(0.04);
  const [volumeL, setVolumeL] = useState<number>(1.0);
  const [temperatureK, setTemperatureK] = useState<number>(300);
  const [fixedPressureKpa, setFixedPressureKpa] = useState<number>(100);

  const [showVectors, setShowVectors] = useState<boolean>(true);
  const [timeScale, setTimeScale] = useState<number>(1);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [records, setRecords] = useState<GasRecord[]>([]);

  const metrics = computeGasState({
    process,
    moles,
    volumeL,
    temperatureK,
    fixedPressureKpa,
  });

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    if (presetId === 'boyle') {
      setProcess('isothermal');
      setMoles(0.04);
      setTemperatureK(300);
      setVolumeL(0.5);
    } else if (presetId === 'charles') {
      setProcess('isobaric');
      setMoles(0.04);
      setFixedPressureKpa(100);
      setTemperatureK(450);
    }
  };

  const handleAddRecord = (): void => {
    labAudio.playRecord();
    setRecords((prev) => [
      {
        id: Date.now(),
        pKpa: metrics.pressureKpa,
        vL: metrics.volumeL,
        tK: metrics.temperatureK,
        pvJ: metrics.pvProductJ,
      },
      ...prev.slice(0, 9),
    ]);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Cylinder Canvas + p(V) Chart */}
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            overlayLabel="Направления движения"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              setMode(m);
              if (m === 'labwork') {
                setProcess('isothermal');
                setMoles(0.04);
                setTemperatureK(300);
              }
            }}
            presets={GAS_PRESETS}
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
              setMoles(0.04);
              setProcess('isothermal');
              setVolumeL(1.0);
              setTemperatureK(300);
              setFixedPressureKpa(100);
              setIsPaused(false);
              setTimeScale(1);
            }}
          />

          <div className="min-h-[380px] flex-1 lg:min-h-[430px]">
            <GasLawsCanvas showOverlay={showVectors} metrics={metrics} timeScale={timeScale} isPaused={isPaused} />
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Давление p</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {metrics.pressureKpa.toFixed(1)} кПа
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Объём V</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {metrics.volumeL.toFixed(2)} л
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Температура T</div>
              <div className="font-mono-tech text-sm font-bold text-red-600">
                {metrics.temperatureK.toFixed(0)} K
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Произведение p·V</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {metrics.pvProductJ.toFixed(1)} Дж
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-600" />
            <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
              Диаграмма p(V) по вашим замерам
            </h3>
          </div>
          <LiveChartCanvas
            mode="scatter-line"
            points={records.map((r) => ({ x: r.vL, y: r.pKpa }))}
            slope={0}
            maxX={3.2}
            maxY={320}
            xLabel="V, л"
            yLabel="p, кПа"
          />
        </section>
      </div>

      {/* Right: Controls, Formulas / LabWork, Table */}
      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center gap-2">
            <Flame className="h-4 w-4 text-sky-600" />
            <h3 className="text-sm font-bold text-slate-900">Выбор изопроцесса</h3>
          </div>

          <div className="mb-3 grid gap-1.5 text-xs font-semibold">
            {(
              [
                { id: 'isothermal', label: 'Изотермический · T = const' },
                { id: 'isobaric', label: 'Изобарный · P = const' },
                { id: 'isochoric', label: 'Изохорный · V = const' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                aria-pressed={process === item.id}
                type="button"
                onClick={() => {
                  labAudio.playClick();
                  setProcess(item.id);
                }}
                className={`flex cursor-pointer justify-between rounded-lg border px-3 py-2 transition ${
                  process === item.id
                    ? 'border-sky-600 bg-sky-50 text-sky-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span>{item.label.split(' · ')[0]}</span><span>{item.label.split(' · ')[1]}</span>
              </button>
            ))}
          </div>
          <p className="mb-3 text-[11px] leading-relaxed text-slate-500">
            {process === 'isothermal' ? 'Задайте температуру и меняйте объём. Чем меньше объём, тем больше давление.' :
              process === 'isobaric' ? 'Задайте давление и нагревайте газ. Следите за подъёмом поршня.' :
              'Задайте объём и нагревайте газ. Поршень останется на месте, давление вырастет.'} Для сравнения оставьте количество газа прежним.
          </p>

          <div className="space-y-3 text-xs">
            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">Количество ν (моль)</span>
                <span className="font-mono-tech font-bold text-slate-800">{moles.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.01}
                max={0.08}
                step={0.01}
                value={moles}
                onChange={(e) => setMoles(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-sky-600"
              />
            </div>

            {process !== 'isobaric' && (
              <div>
                <div className="mb-1 flex justify-between">
                  <span className="font-semibold text-slate-700">{process === 'isochoric' ? 'Заданный объём V (л)' : 'Объём V (л)'}</span>
                  <input
                    type="number"
                    min={0.25}
                    max={3}
                    step={0.05}
                    value={volumeL}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v >= 0.25) setVolumeL(Math.min(v, 3));
                    }}
                    className="font-mono-tech w-20 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-right font-bold text-emerald-700"
                  />
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={3}
                  step={0.05}
                  value={volumeL}
                  onChange={(e) => setVolumeL(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-emerald-600"
                />
              </div>
            )}

            {process === 'isobaric' && (
              <div>
                <div className="mb-1 flex justify-between">
                  <span className="font-semibold text-slate-700">Заданное p (кПа)</span>
                  <span className="font-mono-tech font-bold text-sky-700">
                    {fixedPressureKpa} кПа
                  </span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={250}
                  step={10}
                  value={fixedPressureKpa}
                  onChange={(e) => setFixedPressureKpa(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-sky-600"
                />
              </div>
            )}

            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">{process === 'isothermal' ? 'Заданная T (К)' : 'Температура T (К)'}</span>
                <input
                  type="number"
                  min={250}
                  max={600}
                  step={10}
                  value={temperatureK}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 250) setTemperatureK(Math.min(v, 600));
                  }}
                  className="font-mono-tech w-20 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-right font-bold text-red-600"
                />
              </div>
              <input
                type="range"
                min={250}
                max={600}
                step={10}
                value={temperatureK}
                onChange={(e) => setTemperatureK(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-red-600"
              />
            </div>
          </div>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Менделеев–Клапейрон',
                symbolic: 'p · V = ν · R · T',
                substituted: `${moles.toFixed(2)} · ${R_GAS.toFixed(2)} · ${temperatureK}`,
                result: `${(moles * R_GAS * temperatureK).toFixed(1)} Дж`,
                accentClass: 'text-sky-700',
              },
              {
                label: '2. Давление газа',
                symbolic: 'p = (ν · R · T) / V',
                substituted: `${(moles * R_GAS * temperatureK).toFixed(1)} / ${metrics.volumeL.toFixed(2)}`,
                result: `${metrics.pressureKpa.toFixed(1)} кПа`,
                accentClass: 'text-emerald-600',
              },
            ]}
          />
        ) : (
          <LabWorkPanel
            goal="Проверить закон Бойля–Мариотта: постоянство произведения p·V при изотермическом сжатии (T = const)."
            steps={[
              'Установите процесс T = const (300 K) и ν = 0.04 моль.',
              'Снимите 3–4 пары (V, p) для объёмов 0.5, 1.0, 1.5, 2.0 л в таблицу.',
              'Вычислите константу C = p · V (в кПа·л = Дж) и проверьте ответ.',
            ]}
            targetLabel="Константа изотермы p·V"
            targetUnit="Дж"
            referenceValue={moles * R_GAS * temperatureK}
            tolerancePercent={5}
            hintText="Умножьте давление в кПа на объём в литрах (1 кПа · 1 л = 1 Дж)."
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
                  <th className="py-1 pr-2">V, л</th>
                  <th className="py-1 pr-2">p, кПа</th>
                  <th className="py-1 pr-2">T, K</th>
                  <th className="py-1 pr-2">pV, Дж</th>
                  <th className="py-1 text-right">×</th>
                </tr>
              </thead>
              <tbody className="font-mono-tech divide-y divide-slate-100">
                {records.map((r) => (
                  <tr key={r.id}>
                    <td className="py-1 pr-2">{r.vL.toFixed(2)}</td>
                    <td className="py-1 pr-2 text-sky-700">{r.pKpa.toFixed(1)}</td>
                    <td className="py-1 pr-2 text-red-600">{r.tK.toFixed(0)}</td>
                    <td className="py-1 pr-2 font-semibold text-emerald-600">{r.pvJ.toFixed(1)}</td>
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
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </aside>
    </div>
  );
};
