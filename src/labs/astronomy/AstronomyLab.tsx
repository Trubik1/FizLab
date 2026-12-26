import React, { useCallback, useState } from 'react';
import { Activity, Compass, Plus, Trash2, X } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computeOrbitSummary, type OrbitParams } from '../../physics/astronomy';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';
import { AstronomyCanvas, type AstronomyTelemetry } from './AstronomyCanvas';

interface OrbitRecord {
  massSolar: number;
  id: number;
  aAu: number;
  e: number;
  periodYr: number;
  t2: number;
  a3: number;
}

const ASTRONOMY_PRESETS: LabPreset[] = [
  {
    id: 'comet',
    label: 'Комета (a=1.6, e=0.6)',
    description: 'Вытянутая орбита: T ≈ 2.024 года, отношение скоростей 4:1',
  },
  {
    id: 'earth',
    label: 'Земля (a=1.0, e=0.017)',
    description: 'Почти круговая орбита: T = 1.00 год',
  },
  {
    id: 'fall',
    label: 'Падение на звезду',
    description: 'Радиальное падение с r₀ = 0.25 а.е. при v₀ = 0 (~8 суток)',
  },
];

export const AstronomyLab: React.FC = () => {
  const [mode, setMode] = useState<LabMode>('free');
  const [starMassSolar, setStarMassSolar] = useState<number>(1.0);
  const [semiMajorAu, setSemiMajorAu] = useState<number>(1.6);
  const [eccentricity, setEccentricity] = useState<number>(0.6);
  const [isRadialFall, setIsRadialFall] = useState<boolean>(false);

  const [showVectors, setShowVectors] = useState<boolean>(true);
  const [showSectors, setShowSectors] = useState<boolean>(true);
  const [timeScale, setTimeScale] = useState<number>(0.5);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [resetSignal, setResetSignal] = useState<number>(0);

  const params: OrbitParams = {
    starMassSolar,
    semiMajorAu,
    eccentricity,
  };

  const summary = computeOrbitSummary(params);

  const [telemetry, setTelemetry] = useState<AstronomyTelemetry>({
    timeYears: 0,
    rAu: summary.periapsisAu,
    speedAuYr: summary.speedPeriapsisAuYr,
    accelAuYr2: summary.mu / (summary.periapsisAu * summary.periapsisAu),
    impacted: false,
  });

  const [records, setRecords] = useState<OrbitRecord[]>([]);
  const currentRecords = records.filter((r) => Math.abs(r.massSolar - starMassSolar) < 1e-8);

  const handleTelemetry = useCallback((data: AstronomyTelemetry) => {
    setTelemetry(data);
  }, []);

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    setIsPaused(false);
    if (presetId === 'comet') {
      setIsRadialFall(false);
      setStarMassSolar(1.0);
      setSemiMajorAu(1.6);
      setEccentricity(0.6);
      setShowSectors(true);
    } else if (presetId === 'earth') {
      setIsRadialFall(false);
      setStarMassSolar(1.0);
      setSemiMajorAu(1.0);
      setEccentricity(0.017);
    } else if (presetId === 'fall') {
      setMode('free');
      setStarMassSolar(1.0);
      setIsRadialFall(true);
    }
    setResetSignal((n) => n + 1);
  };

  const handleAddRecord = (): void => {
    if (isRadialFall) return;
    labAudio.playRecord();
    const T = summary.periodYears;
    setRecords((prev) => [
      {
        id: Date.now(),
        massSolar: starMassSolar,
        aAu: semiMajorAu,
        e: eccentricity,
        periodYr: T,
        t2: T * T,
        a3: semiMajorAu * semiMajorAu * semiMajorAu,
      },
      ...prev.slice(0, 9),
    ]);
  };

  const keplerK = (summary.periodYears * summary.periodYears) / Math.pow(semiMajorAu, 3);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Canvas + T²(a³) Chart */}
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            gradeLabel="11 класс • Астрономия"
            title="5. Законы Кеплера (движение небесных тел)"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              setMode(m);
              if (m === 'labwork') {
                setIsRadialFall(false);
                setStarMassSolar(1.0);
                setRecords([]);
                setResetSignal((n) => n + 1);
              }
            }}
            presets={ASTRONOMY_PRESETS}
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
              setResetSignal((n) => n + 1);
            }}
          />

          <div className="min-h-[380px] flex-1 lg:min-h-[430px]">
            <AstronomyCanvas
              params={params}
              isRadialFall={isRadialFall}
              showVectors={showVectors}
              showSectors={showSectors}
              timeScale={timeScale}
              isPaused={isPaused}
              resetSignal={resetSignal}
              onTelemetry={handleTelemetry}
            />
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Расстояние r</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {telemetry.rAu.toFixed(3)} а.е.
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Скорость v</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {telemetry.speedAuYr.toFixed(2)} а.е./год
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Период T</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {isRadialFall ? '—' : `${summary.periodYears.toFixed(3)} лет`}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Время t</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {isRadialFall
                  ? `${(telemetry.timeYears * 365.25).toFixed(1)} сут`
                  : `${telemetry.timeYears.toFixed(2)} лет`}
              </div>
            </div>
          </div>
        </section>

        {!isRadialFall && <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-sky-600" />
              <h3 className="text-xs font-bold tracking-wide text-slate-900">
                Третий закон Кеплера: зависимость T²(a³)
              </h3>
            </div>
            <span className="text-[11px] text-slate-500">
              Пунктир: T² = a³ / (M / M☉)
            </span>
          </div>
          <LiveChartCanvas
            mode="scatter-line"
            points={currentRecords.map((r) => ({ x: r.a3, y: r.t2 }))}
            slope={1 / Math.max(0.1, starMassSolar)}
            maxX={Math.max(1, ...currentRecords.map((r) => r.a3)) * 1.12}
            maxY={Math.max(1, ...currentRecords.map((r) => r.t2)) * 1.12}
            xLabel="a³, а.е.³"
            yLabel="T², год²"
          />
          <p className="mt-2 text-xs text-slate-600">На графике только орбиты для текущей массы звезды; все замеры с указанием массы сохранены в таблице.</p>
        </section>}
      </div>

      {/* Right: Controls, Formulas / LabWork, Table */}
      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Compass className="h-4 w-4 text-sky-600" />
              Параметры орбиты
            </h3>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-600">
              <input aria-label="Секторы второго закона Кеплера"
                type="checkbox"
                checked={showSectors}
                disabled={isRadialFall}
                onChange={(e) => setShowSectors(e.target.checked)}
                className="accent-sky-600"
              />
              Секторы 2-го закона
            </label>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">Большая полуось a (а.е.)</span>
                <input aria-label="Большая полуось, а.е."
                  type="number"
                  min={0.2}
                  max={3.0}
                  step={0.1}
                  disabled={isRadialFall}
                  value={semiMajorAu}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 0.2) setSemiMajorAu(Math.min(v, 3.0));
                  }}
                  className="font-mono-tech w-20 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-right font-bold text-sky-700"
                />
              </div>
              <input aria-label="Большая полуось, а.е."
                type="range"
                min={0.2}
                max={3.0}
                step={0.1}
                disabled={isRadialFall}
                value={semiMajorAu}
                onChange={(e) => setSemiMajorAu(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-sky-600"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">Эксцентриситет e</span>
                <input aria-label="Эксцентриситет"
                  type="number"
                  min={0}
                  max={0.9}
                  step={0.05}
                  disabled={isRadialFall}
                  value={eccentricity}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 0) setEccentricity(Math.min(v, 0.9));
                  }}
                  className="font-mono-tech w-20 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-right font-bold text-emerald-700"
                />
              </div>
              <input aria-label="Эксцентриситет"
                type="range"
                min={0}
                max={0.9}
                step={0.05}
                disabled={isRadialFall}
                value={eccentricity}
                onChange={(e) => setEccentricity(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-emerald-600"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">Масса звезды M (M☉)</span>
                <span className="font-mono-tech font-bold text-slate-800">
                  {starMassSolar.toFixed(1)} M☉
                </span>
              </div>
              <input aria-label="Масса звезды, солнечные массы"
                type="range"
                min={0.5}
                max={3.0}
                step={0.1}
                value={starMassSolar}
                disabled={mode === 'labwork' || isRadialFall}
                onChange={(e) => setStarMassSolar(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-sky-600"
              />
            </div>
          </div>
        </div>

        {isRadialFall ? (
          <LiveFormulaCard items={[{label: 'Радиальное движение', symbolic: 'a = GM/r²; L = 0', substituted: 'Орбитального периода нет; секторы не образуются', result: telemetry.impacted ? 'Падение завершено' : `t = ${(telemetry.timeYears * 365.25).toFixed(1)} сут.`, accentClass: 'text-sky-700'}]} />
        ) : mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Перицентр и апоцентр',
                symbolic: 'rₚ = a(1−e), rₐ = a(1+e)',
                substituted: `${semiMajorAu.toFixed(2)}·(1∓${eccentricity.toFixed(2)})`,
                result: `${summary.periapsisAu.toFixed(2)} / ${summary.apoapsisAu.toFixed(2)} а.е.`,
                accentClass: 'text-sky-700',
              },
              {
                label: '2. 3-й закон Кеплера',
                symbolic: 'T² / a³ = 1 / (M/M☉)',
                substituted: `${(summary.periodYears ** 2).toFixed(2)} / ${(semiMajorAu ** 3).toFixed(2)}`,
                result: `${keplerK.toFixed(3)} год²/а.е.³`,
                accentClass: 'text-emerald-600',
              },
              {
                label: '3. Секторная скорость',
                symbolic: 'σ = |r × v| / 2 = const',
                substituted: `0.5 · ${summary.periapsisAu.toFixed(2)} · ${summary.speedPeriapsisAuYr.toFixed(2)}`,
                result: `${summary.arealVelocityAu2Yr.toFixed(2)} а.е.²/год`,
                accentClass: 'text-slate-800',
              },
            ]}
          />
        ) : (
          <LabWorkPanel
            goal="Проверить третий закон Кеплера K = T² / a³ для звезды массы 1 M☉ на трёх орбитах (a = 1; 1.6; 2 а.е.)."
            steps={[
              'Задайте a = 1.0, 1.6 и 2.0 а.е. при M = 1.0 M☉.',
              'Зафиксируйте расчётный период T в таблице для каждой орбиты.',
              'Вычислите отношение K = T² / a³ и введите значение для проверки.',
            ]}
            targetLabel="Постоянная Кеплера K = T² / a³"
            targetUnit="год²/а.е.³"
            referenceValue={1.0 / starMassSolar}
            tolerancePercent={5}
            disabledReason={![1, 1.6, 2].every((a) => currentRecords.some((r) => Math.abs(r.aAu - a) < 0.001)) ? "Запишите замеры на трёх заданных орбитах: a = 1; 1,6 и 2 а.е." : undefined}
            hintText="Для звезды массой 1 M☉ в единицах а.е. и год отношение T²/a³ равно 1.00."
          />
        )}

        {!isRadialFall && <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Таблица расчётов орбит</h3>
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

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="py-1 pr-2">M, M☉</th>
                  <th className="py-1 pr-2">a, а.е.</th>
                  <th className="py-1 pr-2">T, лет</th>
                  <th className="py-1 pr-2">a³</th>
                  <th className="py-1 pr-2">T²</th>
                  <th className="py-1 text-right">×</th>
                </tr>
              </thead>
              <tbody className="font-mono-tech divide-y divide-slate-100">
                {records.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-4 text-center font-sans text-slate-400">
                      Нажмите «В таблицу», чтобы зафиксировать орбиту
                    </td>
                  </tr>
                ) : (
                  records.map((r) => (
                    <tr key={r.id}>
                      <td className="py-1 pr-2">{r.massSolar.toFixed(1)}</td>
                      <td className="py-1 pr-2">{r.aAu.toFixed(2)}</td>
                      <td className="py-1 pr-2 font-semibold text-sky-700">
                        {r.periodYr.toFixed(2)}
                      </td>
                      <td className="py-1 pr-2">{r.a3.toFixed(2)}</td>
                      <td className="py-1 pr-2 text-emerald-600">{r.t2.toFixed(2)}</td>
                      <td className="py-1 text-right">
                        <button
                          aria-label="Удалить замер"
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
        </div>}
      </aside>
    </div>
  );
};
