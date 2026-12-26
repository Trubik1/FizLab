import React, { useState } from 'react';
import { Activity, Plus, Sun, Trash2, X } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computePhotoelectric } from '../../physics/photoelectric';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';
import { PhotoelectricCanvas } from './PhotoelectricCanvas';

interface PhotoRecord {
  id: number;
  lambdaNm: number;
  freqThz: number;
  uStopV: number;
}

const PHOTO_PRESETS: LabPreset[] = [
  {
    id: 'red-no',
    label: 'Красный (650 нм, нет тока)',
    description: 'A=2.3 эВ, λ=650 нм → Eγ=1.91 эВ < A: даже яркий свет не выбивает электроны',
  },
  {
    id: 'violet-yes',
    label: 'Фиолетовый (400 нм)',
    description: 'A=2.3 эВ, λ=400 нм → Eγ=3.10 эВ, Kmax=0.80 эВ, Uст=0.80 В',
  },
];

const HIDDEN_WORK_EV = 2.4;

export const PhotoelectricLab: React.FC = () => {
  const [mode, setMode] = useState<LabMode>('free');
  const [wavelengthNm, setWavelengthNm] = useState<number>(400);
  const [workFunctionEv, setWorkFunctionEv] = useState<number>(2.3);
  const [intensityPct, setIntensityPct] = useState<number>(70);
  const [voltageV, setVoltageV] = useState<number>(1.5);

  const [lampOn,setLampOn] = useState(false);
  const [showVectors, setShowVectors] = useState<boolean>(true);
  const [timeScale, setTimeScale] = useState<number>(1);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [records, setRecords] = useState<PhotoRecord[]>([]);

  const effectiveWork = mode === 'labwork' ? HIDDEN_WORK_EV : workFunctionEv;
  const params = {
    wavelengthNm,
    workFunctionEv: effectiveWork,
    intensityPct: lampOn ? intensityPct : 0,
    voltageV,
  };
  const res = computePhotoelectric(params);

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    setMode('free');
    setWorkFunctionEv(2.3);
    setVoltageV(1.5);
    setIntensityPct(80); setLampOn(true);
    if (presetId === 'red-no') setWavelengthNm(650);
    else if (presetId === 'violet-yes') setWavelengthNm(400);
  };

  const handleAddRecord = (): void => {
    if (!res.hasEmission) return;
    labAudio.playRecord();
    setRecords((prev) => [
      {
        id: Date.now(),
        lambdaNm: wavelengthNm,
        freqThz: res.frequencyThz,
        uStopV: res.stoppingVoltageV,
      },
      ...prev.slice(0, 9),
    ]);
  };

  return (
    <div className="photo-layout">
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">


          <div>
            <PhotoelectricCanvas lampOn={lampOn} toggleLamp={()=>setLampOn(v=>!v)} selectColor={setWavelengthNm} setVoltage={setVoltageV} showOverlay={showVectors}
              params={params}
              result={res}
              timeScale={timeScale}
              isPaused={isPaused}
            />
          </div>

        </section>
        <details className="photo-drawer"><summary>Режим опыта и воспроизведение</summary>
          <LabWorkspaceToolbar
            overlayLabel="Подписи в колбе"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              setMode(m);
              if (m === 'labwork') {
                setWavelengthNm(360); setLampOn(true);
                setVoltageV(-1.0);
              }
            }}
            presets={PHOTO_PRESETS}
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
              setWavelengthNm(400);
              setWorkFunctionEv(2.3);
              setIntensityPct(70); setLampOn(false);
              setVoltageV(1.5);
              setIsPaused(false);
              setTimeScale(1);
            }}
          />
        </details>


      </div>

      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Sun className="h-4 w-4 text-sky-600" />
            Параметры света и катода
          </h3>

          <div className="space-y-3 text-xs">
            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">Длина волны λ (нм)</span>
                <input
                  type="number"
                  min={200}
                  max={750}
                  step={10}
                  value={wavelengthNm}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 200) setWavelengthNm(Math.min(v, 750));
                  }}
                  className="font-mono-tech w-20 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-right font-bold text-sky-700"
                />
              </div>
              <input
                type="range"
                min={200}
                max={750}
                step={10}
                value={wavelengthNm}
                onChange={(e) => setWavelengthNm(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-sky-600"
              />
            </div>

            {mode === 'free' && (
              <div>
                <div className="mb-1 flex justify-between">
                  <span className="font-semibold text-slate-700">Работа выхода A (эВ)</span>
                  <span className="font-mono-tech font-bold text-red-600">
                    {workFunctionEv.toFixed(1)} эВ
                  </span>
                </div>
                <input
                  type="range"
                  min={1.5}
                  max={5.0}
                  step={0.1}
                  value={workFunctionEv}
                  onChange={(e) => setWorkFunctionEv(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-red-600"
                />
              </div>
            )}

            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">Интенсивность света (%)</span>
                <span className="font-mono-tech font-bold text-slate-800">{intensityPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={intensityPct}
                onChange={(e) => setIntensityPct(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-sky-600"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">Напряжение U (В)</span>
                <span className="font-mono-tech font-bold text-emerald-700">
                  {voltageV.toFixed(2)} В
                </span>
              </div>
              <input
                type="range"
                min={-5.0}
                max={5.0}
                step={0.1}
                value={voltageV}
                onChange={(e) => setVoltageV(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-emerald-600"
              />
            </div>
          </div>
        </div>

      </aside>
      <details className="photo-drawer photo-results" open={mode==="labwork" || undefined} key={mode}>
        <summary>{mode==="labwork" ? "Лабораторная работа и измерения" : "Расчёты и замеры"}</summary>
        <div className="photo-notebook">          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Энергия фотона Eγ</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {res.photonEnergyEv.toFixed(2)} эВ
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Kmax электронов</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {res.hasEmission ? `${res.maxKineticEv.toFixed(2)} эВ` : 'Нет эмиссии'}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Запирающее Uст</div>
              <div className="font-mono-tech text-sm font-bold text-red-600">
                {res.hasEmission ? `${res.stoppingVoltageV.toFixed(2)} В` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Фототок I</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {res.currentMa.toFixed(2)} мА
              </div>
            </div>
          </div>
        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Энергия фотона',
                symbolic: 'Eγ = hc / λ',
                substituted: `1239.8 / ${wavelengthNm}`,
                result: `${res.photonEnergyEv.toFixed(2)} эВ`,
                accentClass: 'text-sky-700',
              },
              {
                label: res.hasEmission ? '2. Уравнение Эйнштейна' : params.intensityPct === 0 ? '2. Свет выключен' : '2. Энергии фотона недостаточно',
                symbolic: res.hasEmission ? 'Kmax = Eγ − A' : 'ΔE = Eγ − A',
                substituted: `${res.photonEnergyEv.toFixed(2)} − ${effectiveWork.toFixed(2)}`,
                result: `${(res.photonEnergyEv-effectiveWork).toFixed(2)} эВ`,
                accentClass: 'text-emerald-600',
              },
            ]}
          />
        ) : (
          <LabWorkPanel
            goal="Определить работу выхода A неизвестного катода, находя запирающее напряжение Uст."
            steps={[
              'Уменьшайте напряжение U в отрицательную сторону до момента, когда фототок I станет равен 0.00 мА.',
              'Вычислите энергию фотона Eγ = 1239.8 / λ (в эВ).',
              'Найдите работу выхода A = Eγ − e·|Uст| и проверьте результат.',
            ]}
            targetLabel="Работа выхода катода A"
            targetUnit="эВ"
            referenceValue={HIDDEN_WORK_EV}
            tolerancePercent={6}
            hintText="Сначала добейтесь ненулевого тока. Найдите первое напряжение, при котором ток исчезает. Тогда A = Eγ − |Uст| в эВ."
          />
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Таблица замеров</h3>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={handleAddRecord}
                disabled={!res.hasEmission}
                className="disabled:cursor-not-allowed disabled:opacity-50 inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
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
          {!res.hasEmission && <p className="mb-2 text-xs text-slate-600">Для замера включите свет и выберите длину волны ниже красной границы катода.</p>}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="py-1 pr-2">λ, нм</th>
                  <th className="py-1 pr-2">ν, ТГц</th>
                  <th className="py-1 pr-2">Uст, В</th>
                  <th className="py-1 text-right">×</th>
                </tr>
              </thead>
              <tbody className="font-mono-tech divide-y divide-slate-100">
                {records.map((r) => (
                  <tr key={r.id}>
                    <td className="py-1 pr-2">{r.lambdaNm}</td>
                    <td className="py-1 pr-2 text-sky-700">{r.freqThz.toFixed(0)}</td>
                    <td className="py-1 pr-2 font-semibold text-red-600">{r.uStopV.toFixed(2)}</td>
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
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-600" />
            <h3 className="text-xs font-bold tracking-wide text-slate-900">
              Зависимость |Uст| от частоты света ν (ТГц)
            </h3>
          </div>
          <LiveChartCanvas
            mode="scatter-line"
            points={records.map((r) => ({ x: r.freqThz, y: r.uStopV }))}
            slope={0}
            maxX={1600}
            maxY={5}
            xLabel="ν, ТГц"
            yLabel="Uст, В"
          />
        </section>
        </div>
      </details>
    </div>
  );
};
