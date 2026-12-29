import { MeasurementTable } from '../../components/common/MeasurementTable';
import { useSavedLabState } from '../../utils/useSavedLabState';
import { hooke as draftSchemas } from '../../utils/generatedDraftSchemas';
import React, { useCallback, useState } from 'react';
import { Activity, AlertTriangle, Hand, Plus, Trash2, Wrench, X, Zap } from 'lucide-react';
import { snapHookeMass, measuredHookeStiffness, hookeSnapshotStable, HOOKE_MASS_MIN_G, HOOKE_MASS_MAX_G, HOOKE_MASS_STEP_G } from '../../physics/hooke';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import type { HookeParams } from '../../physics/hooke';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';
import { HookeCanvas, type HookeTelemetry } from './HookeCanvas';

interface HookeRecord {
  id: number;
  massGrams: number;
  forceN: number;
  extensionCm: number;
  stiffnessNm: number;
}

const HOOKE_PRESETS: LabPreset[] = [
  {
    id: 'linear',
    label: 'Линейный участок (250 г)',
    description: 'Стандартная проверка закона Гука при k = 35 Н/м',
  },
  {
    id: 'overload',
    label: 'Экстрим: разрыв пружины',
    description: 'Перегрузка выше предела прочности с пластической деформацией и разрывом',
  },
];

export const HookeLab: React.FC = () => {
  const [mode, setMode] = useSavedLabState<LabMode>('hooke','mode','free',draftSchemas.mode);
  const [massGrams, setMassGrams] = useSavedLabState<number>('hooke','massGrams',250,draftSchemas.massGrams);
  const [massInput,setMassInput] = useState<string|null>(null);
  const [stiffnessNm, setStiffnessNm] = useSavedLabState<number>('hooke','stiffnessNm',35,draftSchemas.stiffnessNm);
  const [amplitudeCm, setAmplitudeCm] = useSavedLabState<number>('hooke','amplitudeCm',5,draftSchemas.amplitudeCm);
  const [extremeEnabled, setExtremeEnabled] = useSavedLabState<boolean>('hooke','extremeEnabled',true,draftSchemas.extremeEnabled);
  const [elasticLimitN, setElasticLimitN] = useSavedLabState<number>('hooke','elasticLimitN',8,draftSchemas.elasticLimitN);

  const [showVectors, setShowVectors] = useState<boolean>(true);
  const [timeScale, setTimeScale] = useState<number>(0.5);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [pluckSignal, setPluckSignal] = useState<number>(0);
  const [resetSignal, setResetSignal] = useState<number>(0);
  const [freeSetup,setFreeSetup]=useSavedLabState('hooke','freeSetup',{massGrams,stiffnessNm,amplitudeCm,extremeEnabled,elasticLimitN},draftSchemas.freeSetup);
  const inWork = mode==='labwork';
  const [chartView, setChartView] = useState<'hooke' | 'wave'>('hooke');

  const params: HookeParams = {
    massKg: massGrams / 1000,
    stiffnessNm,
    damping: 0.35,
    elasticLimitN,
    breakingLimitN: elasticLimitN * 1.35,
    extremeEnabled,
  };

  const [telemetry, setTelemetry] = useState<HookeTelemetry>({
    velocityMs: 0,
    simTimeS: 0, dragging: false,
    stiffnessNm,
    extensionCm: ((massGrams / 1000) * 9.81 * 100) / stiffnessNm,
    forces: {
      gravityN: (massGrams / 1000) * 9.81,
      elasticN: (massGrams / 1000) * 9.81,
      equilibriumExtensionM: (massGrams / 1000) * 9.81 / stiffnessNm,
      periodS: 2 * Math.PI * Math.sqrt((massGrams / 1000) / stiffnessNm),
      stressRatio: ((massGrams / 1000) * 9.81) / elasticLimitN,
    },
    isDeformed: false,
    isBroken: false,
  });

  const [samples, setSamples] = useState<{ value: number; time: number }[]>([]);
  const [records, setRecords] = useSavedLabState<HookeRecord[]>('hooke','records',[],draftSchemas.records);

  const handleTelemetry = useCallback((data: HookeTelemetry, sampleCm: number) => {
    setTelemetry(data);
    setSamples((prev) => {
      const last = prev.at(-1);
      if (last?.time === data.simTimeS) return prev;
      const point = { value: sampleCm, time: data.simTimeS };
      return last && data.simTimeS < last.time ? [point] : [...prev.slice(-119), point];
    });
  }, []);

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    setIsPaused(false);
    if (presetId === 'linear') {
      setExtremeEnabled(true);
      setElasticLimitN(8);
      setStiffnessNm(35);
      setMassGrams(250);
      setResetSignal((n) => n + 1);
    } else if (presetId === 'overload') {
      setExtremeEnabled(true);
      setElasticLimitN(7);
      setStiffnessNm(35);
      setMassGrams(1100);
      setResetSignal((n) => n + 1);
    }
  };

  const validSnapshot = !telemetry.isBroken && !telemetry.isDeformed && !telemetry.dragging
    && telemetry.stiffnessNm === stiffnessNm
    && Math.abs(telemetry.forces.gravityN - massGrams * 9.81 / 1000) < 1e-8
    && hookeSnapshotStable(telemetry.forces.gravityN,telemetry.extensionCm,telemetry.velocityMs,stiffnessNm,massGrams/1000);
  const recordReason = telemetry.isBroken || telemetry.isDeformed ? 'Для замера замените повреждённую пружину.'
    : validSnapshot ? undefined : 'Дождитесь равновесия целой пружины.';
  const handleAddRecord = (): void => {
    if (!validSnapshot) return;
    labAudio.playRecord();
    setRecords((prev) => [
      {
        id: Date.now(),
        massGrams,
        stiffnessNm,
        forceN: telemetry.forces.gravityN,
        extensionCm: telemetry.extensionCm,
      },
      ...prev.filter(r=>r.massGrams!==massGrams || r.stiffnessNm!==stiffnessNm).slice(0, 9),
    ]);
  };

  const f = telemetry.forces;
  const currentRecords = records.filter(r => r.stiffnessNm === stiffnessNm);
  const labReference = measuredHookeStiffness(currentRecords);
  const scatterPoints = currentRecords.map((r) => ({ x: r.extensionCm, y: r.forceN }));

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Canvas + Live Graph */}
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            gradeLabel="9 класс • Механика"
            title="2. Проверка закона Гука (упругая деформация пружины)"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              if(m===mode)return;
              setMode(m);setMassInput(null);setRecords([]);setSamples([]);setIsPaused(false);
              if (m === 'labwork') {
                setFreeSetup({massGrams,stiffnessNm,amplitudeCm,extremeEnabled,elasticLimitN});
                // The virtual spring has unknown, fixed stiffness.
                setStiffnessNm(42);setExtremeEnabled(false);setMassGrams(200);setChartView('hooke');
              } else {
                const v=freeSetup;setMassGrams(v.massGrams);setStiffnessNm(v.stiffnessNm);
                setAmplitudeCm(v.amplitudeCm);setExtremeEnabled(v.extremeEnabled);setElasticLimitN(v.elasticLimitN);
              }
              setResetSignal((n)=>n+1);
            }}
            presets={inWork?[]:HOOKE_PRESETS}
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
              if(inWork){setRecords([]);setMassGrams(200);setMassInput(null);}
              setResetSignal((n) => n + 1);
            }}
          />

          {(telemetry.isBroken || telemetry.isDeformed) && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-800">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-red-600" />
                {telemetry.isBroken
                  ? 'Превышен предел прочности! Пружина порвалась.'
                  : 'Превышен предел упругости! Наблюдается пластическая (необратимая) деформация.'}
              </div>
              <button
                type="button"
                onClick={() => {
                  labAudio.playClick();
                  setMassGrams(200);
                  setResetSignal((n) => n + 1);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-white hover:bg-red-700"
              >
                <Wrench className="h-3.5 w-3.5" />
                Заменить пружину
              </button>
            </div>
          )}

          <div id="hooke-drag-help" className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
            <Hand aria-hidden="true" className="h-4 w-4 shrink-0 text-sky-600" />
            <span>{telemetry.dragging ? 'Отпустите груз — он начнёт колебаться.' : 'Потяните груз и отпустите.'} {isPaused ? 'Опыт приостановлен: запустите его для колебаний.' : 'Масса при этом прежняя.'}</span>
          </div>
          <div className="min-h-[380px] flex-1 lg:min-h-[430px]">
            <HookeCanvas
              params={params}
              amplitudeCm={amplitudeCm}
              timeScale={timeScale}
              isPaused={isPaused}
              showVectors={showVectors}
              pluckSignal={pluckSignal}
              resetSignal={resetSignal}
              onTelemetry={handleTelemetry}
            />
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Удлинение Δx</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {telemetry.extensionCm.toFixed(2)} см
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Сила тяжести Fтяж</div>
              <div className="font-mono-tech text-sm font-bold text-red-600">
                {f.gravityN.toFixed(2)} Н
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Сила упругости Fупр</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {f.elasticN.toFixed(2)} Н
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Идеальный период T₀</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {inWork || telemetry.isBroken ? "—" : `${f.periodS.toFixed(2)} с`}
              </div>
            </div>
          </div>
        </section>

        {/* Live Graph: Hooke's Law F(Δx) OR Oscillations Δx(t) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-sky-600" />
              <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
                {chartView === 'hooke'
                  ? 'График закона Гука F(Δx) по замерам'
                  : 'График колебаний Δx(t), см'}
              </h3>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setChartView('hooke')}
                className={`rounded-md px-2.5 py-0.5 ${
                  chartView === 'hooke' ? 'bg-sky-600 text-white' : 'text-slate-600'
                }`}
              >
                Линия Гука F(Δx)
              </button>
              <button
                type="button"
                onClick={() => setChartView('wave')}
                className={`rounded-md px-2.5 py-0.5 ${
                  chartView === 'wave' ? 'bg-sky-600 text-white' : 'text-slate-600'
                }`}
              >
                Колебания Δx(t)
              </button>
            </div>
          </div>

          {chartView === 'hooke' ? (
            <LiveChartCanvas
              mode="scatter-line"
              points={scatterPoints}
              slope={stiffnessNm / 100}
              showTheory={!inWork}
              maxX={Math.max(25, ...scatterPoints.map(p => Math.ceil(p.x * 1.1)), Math.ceil(f.equilibriumExtensionM * 105))}
              maxY={Math.max(10, ...scatterPoints.map(p => Math.ceil(p.y * 1.1)), Math.ceil(f.gravityN * 1.1))}
              xLabel="Δx, см"
              yLabel="F, Н"
            />
          ) : (
            <LiveChartCanvas
              mode="waveform"
              samples={samples.map(p => p.value)}
              times={samples.map(p => p.time)}
              xLabel="Модельное время, с"
              referenceLine={f.equilibriumExtensionM * 100}
              minVal={Math.min(0, ...samples.map(p => p.value))}
              maxVal={Math.max(20, ...samples.map(p => p.value), Math.ceil((f.equilibriumExtensionM * 100 + amplitudeCm + 4) / 5) * 5)}
              unitLabel="см"
            />
          )}
        </section>
      </div>

      {/* Right: Controls, Formulas / LabWork, Table */}
      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Набор гирь и пружина</h3>
            <button
              type="button"
              onClick={() => {
                setIsPaused(false);
                setPluckSignal((n) => n + 1);
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-700"
            >
              <Zap className="h-3.5 w-3.5" />
              Оттянуть на {amplitudeCm} см
            </button>
          </div>

          {/* Quick Weight Chips */}
          <div className="mb-3 flex flex-wrap gap-1.5">
            {[50, 100, 200, 500].map((gAdd) => (
              <button
                key={gAdd}
                type="button"
                onClick={() => {
                  labAudio.playClick();
                  setMassInput(null);setMassGrams((m) => snapHookeMass(m + gAdd));
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-sky-300 hover:bg-sky-50"
              >
                +{gAdd} г
              </button>
            ))}
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">Масса груза m (г)</span>
                <input aria-label="Масса груза, г"
                  type="number"
                  min={HOOKE_MASS_MIN_G} max={HOOKE_MASS_MAX_G} step={HOOKE_MASS_STEP_G}
                  value={massInput ?? massGrams}
                  onChange={(e)=>{
                    const v=Number(e.target.value);setMassInput(e.target.value);
                    if(e.target.value.trim() && Number.isFinite(v) && snapHookeMass(v)===v)setMassGrams(v);
                  }}
                  onBlur={()=>{if(massInput?.trim() && Number.isFinite(Number(massInput)))setMassGrams(snapHookeMass(Number(massInput)));setMassInput(null);}}
                  onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}
                  className="font-mono-tech w-24 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-right font-bold text-sky-700"
                />
              </div>
              <input aria-label="Масса груза, г"
                type="range"
                min={HOOKE_MASS_MIN_G} max={HOOKE_MASS_MAX_G} step={HOOKE_MASS_STEP_G}
                value={massGrams}
                onChange={(e)=>{setMassInput(null);setMassGrams(Number(e.target.value));}}
                className="h-2 w-full cursor-pointer accent-sky-600"
              />
            </div>

            {inWork ? <p className="rounded-lg bg-slate-50 p-2 text-slate-700">Жёсткость пружины неизвестна. Определите её по трём разным грузам.</p> : <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">Жёсткость k (Н/м)</span>
                <input aria-label="Жёсткость пружины, Н/м"
                  type="number"
                  min={1}
                  max={500}
                  step={1}
                  value={stiffnessNm}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 1) setStiffnessNm(Math.min(v, 500));
                  }}
                  className="font-mono-tech w-24 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-right font-bold text-sky-700"
                />
              </div>
              <input aria-label="Жёсткость пружины, Н/м"
                type="range"
                min={10}
                max={120}
                step={5}
                value={Math.min(stiffnessNm, 120)}
                onChange={(e) => setStiffnessNm(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-sky-600"
              />
            </div>}

            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">Амплитуда оттягивания A (см)</span>
                <input aria-label="Амплитуда оттягивания, см"
                  type="number"
                  min={1}
                  max={25}
                  step={0.5}
                  value={amplitudeCm}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 0) setAmplitudeCm(Math.min(v, 25));
                  }}
                  className="font-mono-tech w-24 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-right font-bold text-emerald-700"
                />
              </div>
              <input aria-label="Амплитуда оттягивания, см"
                type="range"
                min={1}
                max={20}
                step={0.5}
                value={Math.min(amplitudeCm, 20)}
                onChange={(e) => setAmplitudeCm(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-emerald-600"
              />
            </div>

            {mode === 'free' && (
              <div className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
                <span className="font-semibold text-slate-700">
                  Предел прочности ({elasticLimitN} Н)
                </span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={extremeEnabled}
                    onChange={(e) => setExtremeEnabled(e.target.checked)}
                    className="accent-red-600"
                  />
                  Экстрим
                </label>
              </div>
            )}
          </div>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Сила тяжести',
                symbolic: 'Fтяж = m · g',
                substituted: `${(massGrams / 1000).toFixed(3)} · 9.81`,
                result: `${f.gravityN.toFixed(2)} Н`,
                accentClass: 'text-red-600',
              },
              {
                label: '2. Удлинение целой пружины в равновесии',
                symbolic: 'Δx₀ = (m · g) / k',
                substituted: `${f.gravityN.toFixed(2)} / ${stiffnessNm}`,
                result: telemetry.isDeformed || telemetry.isBroken ? "— (неупругий режим)" : `${(f.equilibriumExtensionM * 100).toFixed(2)} см`,
                accentClass: 'text-sky-700',
              },
              {
                label: '3. Период идеальных колебаний',
                symbolic: 'T = 2π · √(m / k)',
                substituted: `2π · √(${(massGrams / 1000).toFixed(3)} / ${stiffnessNm})`,
                result: telemetry.isBroken ? "— (пружина порвана)" : `${f.periodS.toFixed(2)} с (без затухания)`,
                accentClass: 'text-emerald-600',
              },
            ]}
          />
        ) : (
          <LabWorkPanel automaticSteps={[validSnapshot||currentRecords.length>0,currentRecords.length>0,labReference!==null,false]} automaticAnswerStep
            goal="Проверить закон Гука и экспериментально определить коэффициент жёсткости пружины k."
            steps={[
              'Подвесьте груз известной массы m и дождитесь равновесия.',
              'Снимите удлинение Δx по линейке (в метрах: 1 см = 0.01 м) и запишите в таблицу.',
              'Получите три замера с разными массами.',
              'Для каждой найдите k = Fтяж / Δx, вычислите среднее и проверьте ответ.',
            ]}
            targetLabel="Коэффициент жёсткости пружины k"
            targetUnit="Н/м"
            referenceValue={labReference ?? 0}
            disabledReason={labReference !== null ? undefined : 'Снимите минимум три равновесных замера с разными массами.'}
            tolerancePercent={5}
            hintText="Переведите Δx из сантиметров в метры (разделите на 100), затем разделите Fтяж на Δx."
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
                disabled={!validSnapshot}
                title={recordReason}
                className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Plus className="h-3.5 w-3.5" />
                В таблицу
              </button>
              {records.length > 0 && (
                <button
                   aria-label="Очистить таблицу" type="button"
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

          {recordReason && <p className="mb-2 text-xs text-slate-600">{recordReason}</p>}
          <div className="overflow-x-auto">
            <MeasurementTable labId="hooke" mode={mode} recordCount={records.length} className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="py-1 pr-2">m, г</th>
                  <th className="py-1 pr-2">F, Н</th>
                  <th className="py-1 pr-2">Δx, см</th>
                  <th className="py-1 pr-2">k, Н/м</th>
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
                  records.map((r) => {
                    const kExp = r.extensionCm > 0.05 ? r.forceN / (r.extensionCm / 100) : 0;
                    return (
                      <tr data-measurement-row="true" data-measurement-id={r.id} key={r.id}>
                        <td className="py-1 pr-2">{r.massGrams}</td>
                        <td className="py-1 pr-2 text-red-600">{r.forceN.toFixed(2)}</td>
                        <td className="py-1 pr-2 font-semibold text-sky-700">
                          {r.extensionCm.toFixed(2)}
                        </td>
                        <td className="py-1 pr-2">{inWork ? "—" : kExp.toFixed(1)}</td>
                        <td className="py-1 text-right">
                          <button
                             aria-label="Удалить замер" type="button"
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
                    );
                  })
                )}
              </tbody>
            </MeasurementTable>
          </div>
        </div>
      </aside>
    </div>
  );
};
