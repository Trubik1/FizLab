import { MeasurementTable } from '../../components/common/MeasurementTable';
import { useSavedLabState } from '../../utils/useSavedLabState';
import { archimedes as draftSchemas } from '../../utils/generatedDraftSchemas';
import React, { useCallback, useState } from 'react';
import { BarChart3, Droplets, Plus, Trash2, X } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import {
  type ArchimedesParams,
  LIQUIDS,
  type LiquidSpec,
  MATERIALS,
  archimedesRunId,
  type MaterialSpec,
} from '../../physics/archimedes';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';
import { ArchimedesCanvas, type ArchimedesTelemetry } from './ArchimedesCanvas';

interface ArchimedesRecord {
  id: number;
  liquidName: string;
  materialName: string;
  densityBody: number;
  bodyVolumeCm3: number;
  suspended: boolean;
  fraction: number;
  volumeCm3: number;
  gravityN: number;
  buoyancyN: number;
  dynamometerN: number;
}

/** The learner must be able to type e.g. 120 without rejecting the initial
 * "1". Only complete values within the apparatus range reach the model. */
function ApparatusNumber({ label, value, min, max, change }: {
  label: string; value: number; min: number; max: number; change: (n: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return <input type="number" aria-label={label} min={min} max={max} step={1}
    value={draft ?? value}
    onChange={event => {
      const raw = event.target.value;
      setDraft(raw);
      const n = event.target.valueAsNumber;
      if (Number.isInteger(n) && n >= min && n <= max) change(n);
    }}
    onBlur={event => {
      const n = event.currentTarget.valueAsNumber;
      if (Number.isFinite(n)) change(Math.max(min, Math.min(max, Math.round(n))));
      setDraft(null);
    }}
    onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
    className="font-mono-tech w-24 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-right text-xs font-bold text-sky-700" />;
}

const ARCHIMEDES_PRESETS: LabPreset[] = [
  {
    id: 'cork-water',
    label: 'Всплытие пробки',
    description: 'Пробка (240 кг/м³) всплывает в воде',
  },
  {
    id: 'iron-water',
    label: 'Погружение железа',
    description: 'Железо (7800 кг/м³) на динамометре в воде',
  },
  {
    id: 'iron-mercury',
    label: 'Железо в ртути',
    description: 'Железо всплывает в плотной ртути (13600 кг/м³)',
  },
];

export const ArchimedesLab: React.FC = () => {
  const [mode, setMode] = useSavedLabState<LabMode>('archimedes','mode','free',draftSchemas.mode);
  const [liquid, setLiquid] = useSavedLabState<LiquidSpec>('archimedes','liquid',LIQUIDS[0],draftSchemas.liquid,value=>LIQUIDS.find(item=>item.id===value.id)??LIQUIDS[0]);
  const [material, setMaterial] = useSavedLabState<MaterialSpec>('archimedes','material',MATERIALS[2],draftSchemas.material,value=>MATERIALS.find(item=>item.id===value.id)??MATERIALS[2]); // Aluminum
  const [customDensity, setCustomDensity] = useSavedLabState<number>('archimedes','customDensity',1200,draftSchemas.customDensity);
  const [bodyVolumeCm3, setBodyVolumeCm3] = useSavedLabState<number>('archimedes','bodyVolumeCm3',120,draftSchemas.bodyVolumeCm3);
  const [isSuspended, setIsSuspended] = useSavedLabState<boolean>('archimedes','isSuspended',true,draftSchemas.isSuspended);
  const [targetSubmerged, setTargetSubmerged] = useSavedLabState<number>('archimedes','targetSubmerged',1,draftSchemas.targetSubmerged);
  const [showVectors, setShowVectors] = useState<boolean>(true);
  const [timeScale, setTimeScale] = useState<number>(1);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [resetSignal, setResetSignal] = useState<number>(0);

  const effectiveDensity = material.id === 'custom' ? customDensity : material.densityKgM3;

  const params: ArchimedesParams = {
    liquidDensityKgM3: liquid.densityKgM3,
    liquidViscosity: liquid.viscosity,
    bodyDensityKgM3: effectiveDensity,
    bodyVolumeCm3,
    isSuspended,
    targetSubmergedFraction: targetSubmerged,
  };

  const [telemetry, setTelemetry] = useState<ArchimedesTelemetry>({
    forces: {
      massKg: (effectiveDensity * bodyVolumeCm3) / 1e6,
      gravityN: ((effectiveDensity * bodyVolumeCm3) / 1e6) * 9.81,
      submergedFraction: 1,
      submergedVolumeCm3: bodyVolumeCm3,
      buoyancyN: (liquid.densityKgM3 * 9.81 * bodyVolumeCm3) / 1e6,
      dynamometerN: 0,
      displacedMl: bodyVolumeCm3,
      willFloat: effectiveDensity < liquid.densityKgM3,
    },
    liquidLevelMl: 400 + bodyVolumeCm3,
    runId: "", stable: false,
  });

  const [records, setRecords] = useSavedLabState<ArchimedesRecord[]>('archimedes','records',[],draftSchemas.records);

  const handleTelemetry = useCallback((data: ArchimedesTelemetry) => {
    setTelemetry(data);
  }, []);

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    setIsPaused(false);
    if (presetId === 'cork-water') {
      setLiquid(LIQUIDS[0]);
      setMaterial(MATERIALS[0]);
      setBodyVolumeCm3(150);
      setIsSuspended(false);
    } else if (presetId === 'iron-water') {
      setLiquid(LIQUIDS[0]);
      setMaterial(MATERIALS[3]);
      setBodyVolumeCm3(100);
      setIsSuspended(true);
      setTargetSubmerged(1);
    } else if (presetId === 'iron-mercury') {
      setLiquid(LIQUIDS[3]);
      setMaterial(MATERIALS[3]);
      setBodyVolumeCm3(120);
      setIsSuspended(false);
    }
    setResetSignal((n) => n + 1);
  };

  const recordReason = mode === 'labwork' && !isSuspended
    ? 'Для этой работы подвесьте тело на динамометр: нужны показания его шкалы.'
    : !telemetry.stable || telemetry.runId !== archimedesRunId(params)
      ? 'Дождитесь установившегося показания.' : undefined;
  const canRecord = recordReason === undefined;
  const matchingRecords = records.filter(r => r.suspended && r.liquidName === liquid.name && r.densityBody === effectiveDensity && r.bodyVolumeCm3 === bodyVolumeCm3);
  const displayedRecords=mode==='labwork'?matchingRecords:records;
  const air=matchingRecords.find(r=>r.fraction<.005);
  const half=matchingRecords.find(r=>Math.abs(r.fraction-.5)<.005);
  const full=matchingRecords.find(r=>r.fraction>.995);
  const canCheck = effectiveDensity >= liquid.densityKgM3 && !!air && !!half && !!full;
  const reference = air && full ? Number(air.dynamometerN.toFixed(2))-Number(full.dynamometerN.toFixed(2)) : 0;
  const handleAddRecord = (): void => {
    if (!canRecord) return;
    labAudio.playRecord();
    setRecords((prev) => [
      {
        id: Date.now(),
        liquidName: liquid.name,
        materialName: material.name,
        densityBody: effectiveDensity, bodyVolumeCm3, suspended: isSuspended, fraction: telemetry.forces.submergedFraction,
        volumeCm3: telemetry.forces.submergedVolumeCm3,
        gravityN: telemetry.forces.gravityN,
        buoyancyN: telemetry.forces.buoyancyN,
        dynamometerN: telemetry.forces.dynamometerN,
      },
      ...prev.slice(0, 9),
    ]);
  };

  const f = telemetry.forces;
  const scatterPoints = records.filter(r => r.liquidName === liquid.name).map((r) => ({ x: r.volumeCm3, y: r.buoyancyN }));

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Workbench + Chart */}
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            gradeLabel="9 класс • Механика"
            title="1. Закон Архимеда (выталкивающая сила в жидкости)"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              if(m===mode)return;
              setMode(m);setRecords([]);
              if (m === 'labwork') {
                setIsSuspended(true);setLiquid(LIQUIDS[0]);setMaterial(MATERIALS[3]);setBodyVolumeCm3(100);setTargetSubmerged(0);setIsPaused(false);setResetSignal(n=>n+1);
              }
            }}
            presets={ARCHIMEDES_PRESETS}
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
              if(mode==='labwork')setRecords([]);
              setResetSignal((n) => n + 1);
            }}
          />

          <div className="min-h-[380px] flex-1 lg:min-h-[430px]">
            <ArchimedesCanvas
              params={params}
              liquid={liquid}
              material={material}
              showVectors={showVectors}
              hideBuoyancyValue={mode==='labwork'}
              timeScale={timeScale}
              isPaused={isPaused}
              resetSignal={resetSignal}
              onTelemetry={handleTelemetry}
              onImmersionChange={setTargetSubmerged}
            />
          </div>

          <p className="border-t border-slate-100 px-3 py-1.5 text-xs leading-snug text-slate-600">Красная стрелка — сила тяжести, зелёная — сила Архимеда, фиолетовая — натяжение нити T или реакция дна N. В равновесии сумма сил равна нулю; при свободном движении сопротивление жидкости учитывается условно и отдельной стрелкой не показано. Подвес моделируется квазистатически.</p>
          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Сила тяжести Fтяж</div>
              <div className="font-mono-tech text-sm font-bold text-red-600">
                {f.gravityN.toFixed(2)} Н
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Сила Архимеда Fₐ</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {mode==='labwork'?'Вычислите':`${f.buoyancyN.toFixed(2)} Н`}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Вес в жидкости P</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {isSuspended ? `${f.dynamometerN.toFixed(2)} Н` : 'Свободно'}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Вытеснено Vпогр</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {f.submergedVolumeCm3.toFixed(0)} см³
              </div>
            </div>
          </div>
        </section>

        {/* Live Graph F_A(V_погр) */}
        {mode==='free' && <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-sky-600" />
              <h3 className="text-xs font-bold text-slate-800">
                Зависимость Fₐ(Vпогр) по вашим замерам
              </h3>
            </div>
            <span className="text-[11px] text-slate-500">
              Пунктир: теория для «{liquid.name}»
            </span>
          </div>
          <LiveChartCanvas
            mode="scatter-line"
            points={scatterPoints}
            slope={(liquid.densityKgM3 * 9.81) / 1e6}
            maxX={Math.max(350, ...scatterPoints.map(p => p.x))}
            maxY={Math.max(4, Math.ceil(((liquid.densityKgM3 * 9.81 * 350) / 1e6) * 1.1), ...scatterPoints.map(p => Math.ceil(p.y * 1.1)))}
            xLabel="Vпогр, см³"
            yLabel="Fₐ, Н"
          />
        </section>}
      </div>

      {/* Right: Controls, Formulas / LabWork, Table */}
      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Droplets className="h-4 w-4 text-sky-600" />
              Параметры среды и тела
            </h3>
            <div className="inline-flex max-w-full rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                aria-pressed={isSuspended}
                onClick={() => {
                  labAudio.playClick();
                  setIsSuspended(true);
                }}
                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                  isSuspended ? 'bg-sky-600 text-white' : 'text-slate-600'
                }`}
              >
                Динамометр
              </button>
              <button
                type="button"
                aria-pressed={!isSuspended}
                onClick={() => {
                  labAudio.playClick();
                  setIsSuspended(false);
                }}
                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                  !isSuspended ? 'bg-sky-600 text-white' : 'text-slate-600'
                }`}
              >
                Отпустить
              </button>
            </div>
          </div>

          {/* Liquids */}
          <div className="mb-3">
            <div className="mb-1 text-xs font-semibold text-slate-600">Жидкость (ρж):</div>
            <div className="grid grid-cols-2 gap-1.5">
              {LIQUIDS.map((liq) => (
                <button
                  key={liq.id}
                  type="button"
                  aria-pressed={liquid.id === liq.id}
                  onClick={() => {
                    labAudio.playClick();
                    setLiquid(liq);
                  }}
                  className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                    liquid.id === liq.id
                      ? 'border-sky-600 bg-sky-50 text-sky-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span>{liq.name}</span>
                  <span className="font-mono-tech text-[10px] opacity-75">{liq.densityKgM3}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Materials */}
          <div className="mb-3">
            <div className="mb-1 text-xs font-semibold text-slate-600">Материал тела (ρт):</div>
            <div className="flex flex-wrap gap-1.5">
              {MATERIALS.map((mat) => (
                <button
                  key={mat.id}
                  type="button"
                  aria-pressed={material.id === mat.id}
                  onClick={() => {
                    labAudio.playClick();
                    setMaterial(mat);
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                    material.id === mat.id
                      ? 'border-sky-600 bg-sky-50 text-sky-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {mat.name}
                </button>
              ))}
            </div>
          </div>

          {material.id === 'custom' && (
            <div className="mb-3">
              <div className="mb-1 flex justify-between text-xs">
                <span className="font-semibold text-slate-700">Плотность тела (кг/м³)</span>
                <ApparatusNumber label="Плотность тела, кг/м³" min={100} max={15000}
                  value={customDensity} change={setCustomDensity} />
              </div>
              <input aria-label="Плотность тела, кг/м³"
                type="range"
                min={100}
                max={15000}
                step={1}
                value={customDensity}
                onChange={(e) => setCustomDensity(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-sky-600"
              />
            </div>
          )}

          {/* Volume */}
          <div className="mb-3">
            <div className="mb-1 flex justify-between text-xs">
              <span className="font-semibold text-slate-700">Объём тела V (см³)</span>
              <ApparatusNumber label="Объём тела, см³" min={20} max={350}
                value={bodyVolumeCm3} change={setBodyVolumeCm3} />
            </div>
            <input
              type="range"
              min={20}
              max={350}
              step={1}
              aria-label="Объём тела, см³"
              value={bodyVolumeCm3}
              onChange={(e) => setBodyVolumeCm3(Number(e.target.value))}
              className="h-2 w-full cursor-pointer accent-sky-600"
            />
          </div>

          {isSuspended && (
            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="font-semibold text-slate-700">Глубина погружения</span>
                <span className="font-mono-tech font-bold text-emerald-700">
                  {Math.round(targetSubmerged * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                aria-label="Заданная доля погружения"
                value={targetSubmerged}
                onChange={(e) => setTargetSubmerged(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-emerald-600"
              />
              {effectiveDensity < liquid.densityKgM3 && (
                <p className="mt-1.5 text-xs text-slate-600">Плавучее тело: нить сверху не может погрузить глубже {Math.round(100 * effectiveDensity / liquid.densityKgM3)}% (при дальнейшем опускании нить провисает).</p>
              )}
            </div>
          )}
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Сила тяжести',
                symbolic: 'Fтяж = ρт · V · g',
                substituted: `${effectiveDensity} · ${(bodyVolumeCm3 * 1e-6).toFixed(5)} · 9.81`,
                result: `${f.gravityN.toFixed(2)} Н`,
                accentClass: 'text-red-600',
              },
              {
                label: '2. Сила Архимеда',
                symbolic: 'Fₐ = ρж · g · Vпогр',
                substituted: `${liquid.densityKgM3} · 9.81 · ${(f.submergedVolumeCm3 * 1e-6).toFixed(5)}`,
                result: `${f.buoyancyN.toFixed(2)} Н`,
                accentClass: 'text-emerald-600',
              },
              {
                label: '3. Показание динамометра',
                symbolic: 'P = max(0; Fтяж − Fₐ)',
                substituted: `max(0; ${f.gravityN.toFixed(2)} − ${f.buoyancyN.toFixed(2)})`,
                result: isSuspended ? `${f.dynamometerN.toFixed(2)} Н` : "— (без подвеса)",
                accentClass: 'text-sky-700',
              },
            ]}
          />
        ) : (
          <LabWorkPanel automaticSteps={[effectiveDensity>=liquid.densityKgM3&&!!air,canCheck,false]} automaticAnswerStep
            goal="Определить выталкивающую силу (силу Архимеда), действующую на погружённое в жидкость тело, и проверить её зависимость от объёма."
            steps={[
              'Выберите тело плотнее жидкости (например, железо в воде). Поднимите его из жидкости (0%) и запишите вес Fтяж.',
              'Запишите показания динамометра P при 50% и при 100% погружения того же тела.',
              'Вычислите Fₐ = P₀ − P при полном погружении и сравните с результатом при половинном.',
            ]}
            targetLabel="Выталкивающая сила Fₐ при полном погружении"
            targetUnit="Н"
            referenceValue={reference}
            disabledReason={canCheck ? undefined : "Запишите три установившихся показания динамометра — в воздухе, при 50% и 100% погружении одного тела."}
            tolerancePercent={6}
            hintText="Умножьте плотность жидкости (кг/м³) на 9.81 и на объём тела в м³ (1 см³ = 10⁻⁶ м³)."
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
                disabled={!canRecord}
                title={recordReason}
                className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
              >
                <Plus className="h-3.5 w-3.5" />
                В таблицу
              </button>
              {displayedRecords.length > 0 && (
                <button
                   aria-label={mode === 'labwork' ? 'Очистить текущую серию' : 'Очистить таблицу'} type="button"
                  onClick={() => {
                    labAudio.playClick();
                    const shown = new Set(displayedRecords.map(r => r.id));
                    setRecords(previous => previous.filter(r => !shown.has(r.id)));
                  }}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {recordReason && <p className="mb-2 text-xs text-slate-600">{recordReason}</p>}
          <div className="overflow-x-auto">
            <MeasurementTable labId="archimedes" mode={mode} data-retained-measurements={records.length > 0} recordCount={displayedRecords.length} contextLabel={mode==='labwork'?`Жидкость: ${liquid.name}; плотность тела ${effectiveDensity} кг/м³; объём тела ${bodyVolumeCm3} см³`:undefined} className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="py-1 pr-2">Жидкость</th>
                  <th className="py-1 pr-2">Vпогр, см³</th>
                  <th className="py-1 pr-2">Fₐ, Н</th>
                  <th className="py-1 pr-2">P, Н</th>
                  <th className="py-1 text-right">×</th>
                </tr>
              </thead>
              <tbody className="font-mono-tech divide-y divide-slate-100">
                {displayedRecords.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-center font-sans text-slate-400">
                      Нажмите «В таблицу», чтобы зафиксировать замер
                    </td>
                  </tr>
                ) : (
                  displayedRecords.map((r) => (
                    <tr data-measurement-row="true" data-measurement-id={r.id} key={r.id}>
                      <td className="py-1 pr-2 font-sans text-slate-700">{r.liquidName}</td>
                      <td className="py-1 pr-2">{r.volumeCm3.toFixed(1)}</td>
                      <td className="py-1 pr-2 font-semibold text-emerald-600">
                        {mode==='labwork'?'—':r.buoyancyN.toFixed(2)}
                      </td>
                      <td className="py-1 pr-2 text-sky-700">{r.suspended ? r.dynamometerN.toFixed(2) : "—"}</td>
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
                  ))
                )}
              </tbody>
            </MeasurementTable>
          </div>
        </div>
      </aside>
    </div>
  );
};
