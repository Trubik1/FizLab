import { MeasurementTable } from '../../components/common/MeasurementTable';
import { useSavedLabState } from '../../utils/useSavedLabState';
import { collisions as draftSchemas } from '../../utils/generatedDraftSchemas';
import React, { useCallback, useState } from 'react';
import { Activity, ArrowLeftRight, Plus, Trash2, X } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computeCollisionOutcome, collisionRunId } from '../../physics/collisions';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';
import { CollisionsCanvas, type CollisionTelemetry } from './CollisionsCanvas';

interface CollisionRecord {
  id: number;
  series:string;
  runId:string;
  v1:number;
  v2:number;
  e: number;
  pBefore: number;
  pAfter: number;
  heatLossJ: number;
}

const COLLISION_PRESETS: LabPreset[] = [
  {
    id: 'elastic',
    label: 'Упругий обмен (e=1)',
    description: '1 кг + 1 кг, u₁=2, u₂=0 → обмен скоростями: 0 и 2 м/с',
  },
  {
    id: 'inelastic',
    label: 'Сцепка (e=0)',
    description: '1 кг + 1 кг, u₁=2, u₂=-1 → общая скорость 0.5 м/с, Q=2.25 Дж',
  },
];

export const CollisionsLab: React.FC = () => {
  const [mode, setMode] = useSavedLabState<LabMode>('collisions','mode','free',draftSchemas.mode);
  const [m1Kg, setM1Kg] = useSavedLabState<number>('collisions','m1Kg',1.0,draftSchemas.m1Kg);
  const [m2Kg, setM2Kg] = useSavedLabState<number>('collisions','m2Kg',1.0,draftSchemas.m2Kg);
  const [u1Ms, setU1Ms] = useSavedLabState<number>('collisions','u1Ms',2.0,draftSchemas.u1Ms);
  const [u2Ms, setU2Ms] = useSavedLabState<number>('collisions','u2Ms',0.0,draftSchemas.u2Ms);
  const [restitution, setRestitution] = useSavedLabState<number>('collisions','restitution',1.0,draftSchemas.restitution);

  const [spatial,setSpatial]=useState(true);
  const [cameraTurn,setCameraTurn]=useState(0);
  const [showVectors, setShowVectors] = useState<boolean>(true);
  const [timeScale, setTimeScale] = useState<number>(0.5);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [resetSignal, setResetSignal] = useState<number>(0);
  const [records, setRecords] = useSavedLabState<CollisionRecord[]>('collisions','records',[],draftSchemas.records);

  const params = { m1Kg, m2Kg, u1Ms, u2Ms, restitution };
  const outcome = computeCollisionOutcome(params);
  const series = [m1Kg,m2Kg,u1Ms,u2Ms].join("|");
  const displayedRecords = mode === 'labwork' ? records.filter(r => r.series === series) : records;

  const [tel, setTel] = useState<CollisionTelemetry>({
    x1M: -1.4,
    x2M: 0.8,
    v1Ms: u1Ms,
    v2Ms: u2Ms,
    collided: false,
    runId: collisionRunId(params, resetSignal),
  });

  const measured = tel.collided && tel.runId === collisionRunId(params, resetSignal);
  const recordReason = measured ? undefined : outcome.willCollide ? "Дождитесь столкновения, затем запишите замер." : "Тележки не столкнутся: задайте u₁ > u₂.";
  const sample = records.find(r=>r.series===series && r.e===restitution);
  const compared = [0,1].every(e=>records.some(r=>r.series===series && r.e===e));
  const workReference=sample?m1Kg*Number(sample.v1.toFixed(2))+m2Kg*Number(sample.v2.toFixed(2)):0;
  const workReason=!sample ? 'Добавьте состоявшийся удар в таблицу.' : !compared ? 'Сравните e = 0 и e = 1 при одинаковых массах и начальных скоростях.' : undefined;
  const handleTel = useCallback((d: CollisionTelemetry) => setTel(d), []);

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    setIsPaused(false);
    setM1Kg(1.0);
    setM2Kg(1.0);
    if (presetId === 'elastic') {
      setU1Ms(2.0);
      setU2Ms(0.0);
      setRestitution(1.0);
    } else if (presetId === 'inelastic') {
      setU1Ms(2.0);
      setU2Ms(mode==='labwork'?0:-1.0);
      setRestitution(0.0);
    }
    setResetSignal((n) => n + 1);
  };

  const measuredMomentum = m1Kg * tel.v1Ms + m2Kg * tel.v2Ms;
  const currentKineticJ =
    0.5 * m1Kg * tel.v1Ms * tel.v1Ms + 0.5 * m2Kg * tel.v2Ms * tel.v2Ms;

  const measuredLoss = Math.max(0, outcome.kBeforeJ - currentKineticJ);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            gradeLabel="9 класс • Законы сохранения"
            title="9. Закон сохранения импульса (соударение тележек)"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              if(m===mode)return;setMode(m);setRecords([]);setIsPaused(false);setResetSignal(n=>n+1);
            }}
            presets={COLLISION_PRESETS}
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

          <div role="group" aria-label="Ракурс экспериментальной установки" className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-3 py-2">
            <button type="button" aria-pressed={spatial} onClick={()=>setSpatial(true)} className={`min-h-9 rounded-md border px-2.5 text-xs font-bold ${spatial?'border-sky-500 bg-white text-sky-800':'border-slate-300 text-slate-600'}`}>3D-стенд</button>
            <button type="button" aria-pressed={!spatial} onClick={()=>setSpatial(false)} className={`min-h-9 rounded-md border px-2.5 text-xs font-bold ${!spatial?'border-sky-500 bg-white text-sky-800':'border-slate-300 text-slate-600'}`}>Шкала и схема</button>
            {spatial&&<button type="button" aria-label="Повернуть 3D-стенд" onClick={()=>setCameraTurn(a=>a===0?-.63:0)} className="min-h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700">Ракурс</button>}
          </div>
          <div className="min-h-[360px] flex-1 lg:min-h-[410px]">
            <CollisionsCanvas
              params={params}
              spatial={spatial} cameraTurn={cameraTurn}
              showVectors={showVectors}
              timeScale={timeScale}
              isPaused={isPaused}
              resetSignal={resetSignal}
              onTelemetry={handleTel}
            />
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Импульс Pдо</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {outcome.pBefore.toFixed(2)} кг·м/с
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Импульс Pпосле {measured ? "(замер)" : "(расчёт)"}</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {mode==='labwork'?'Вычислите':`${(measured?measuredMomentum:outcome.pAfter).toFixed(2)} кг·м/с`}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Энергия Kдо</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {outcome.kBeforeJ.toFixed(2)} Дж
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Потери Q {measured ? "(замер)" : "(расчёт)"}</div>
              <div className="font-mono-tech text-sm font-bold text-red-600">
                {(measured?measuredLoss:outcome.heatLossJ).toFixed(2)} Дж
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-600" />
            <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
              Баланс кинетической энергии и тепла
            </h3>
          </div>
          <LiveChartCanvas
            mode="energy-bars"
            potentialJ={measured ? measuredLoss : 0}
            kineticJ={currentKineticJ}
            totalJ={outcome.kBeforeJ}
            labels={['Q (теплота)', 'K (кинет.)', 'Eдо (энергия)']}
          />
        </section>
      </div>

      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <ArrowLeftRight className="h-4 w-4 text-sky-600" />
            Параметры тележек
          </h3>

          <div className="space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-semibold text-sky-700">m₁ (кг): {m1Kg.toFixed(1)}</label>
                <input aria-label="Масса первой тележки, кг"
                  type="range"
                  min={0.2}
                  max={3.0}
                  step={0.2}
                  value={m1Kg}
                  onChange={(e) => setM1Kg(Number(e.target.value))}
                  className="w-full accent-sky-600"
                />
              </div>
              <div>
                <label className="font-semibold text-emerald-700">m₂ (кг): {m2Kg.toFixed(1)}</label>
                <input aria-label="Масса второй тележки, кг"
                  type="range"
                  min={0.2}
                  max={3.0}
                  step={0.2}
                  value={m2Kg}
                  onChange={(e) => setM2Kg(Number(e.target.value))}
                  className="w-full accent-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-semibold text-sky-700">u₁ (м/с): {u1Ms.toFixed(1)}</label>
                <input aria-label="Начальная скорость первой тележки, м/с"
                  type="range"
                  min={-3.0}
                  max={3.0}
                  step={0.2}
                  value={u1Ms}
                  onChange={(e) => setU1Ms(Number(e.target.value))}
                  className="w-full accent-sky-600"
                />
              </div>
              <div>
                <label className="font-semibold text-emerald-700">u₂ (м/с): {u2Ms.toFixed(1)}</label>
                <input aria-label="Начальная скорость второй тележки, м/с"
                  type="range"
                  min={-3.0}
                  max={3.0}
                  step={0.2}
                  value={u2Ms}
                  onChange={(e) => setU2Ms(Number(e.target.value))}
                  className="w-full accent-emerald-600"
                />
              </div>
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">
                  Упругость e (0 = сцепка, 1 = упругий)
                </span>
                <span className="font-mono-tech font-bold text-sky-700">
                  {restitution.toFixed(2)}
                </span>
              </div>
              <input aria-label="Коэффициент восстановления"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={restitution}
                onChange={(e) => setRestitution(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-sky-600"
              />
            </div>
          </div>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Суммарный импульс',
                symbolic: 'P = m₁u₁ + m₂u₂',
                substituted: `${m1Kg.toFixed(1)}·(${u1Ms.toFixed(1)}) + ${m2Kg.toFixed(1)}·(${u2Ms.toFixed(1)})`,
                result: `${outcome.pBefore.toFixed(2)} кг·м/с`,
                accentClass: 'text-sky-700',
              },
              {
                label: '2. Скорости после удара',
                symbolic: 'v₁, v₂ (с учётом e)',
                substituted: `v₁=${outcome.v1Ms.toFixed(2)}, v₂=${outcome.v2Ms.toFixed(2)}`,
                result: `Pпосле = ${outcome.pAfter.toFixed(2)}`,
                accentClass: 'text-emerald-600',
              },
            ]}
          />
        ) : (
          <LabWorkPanel automaticSteps={[records.some(r=>r.series===series&&r.e===1),!workReason,false]} automaticAnswerStep
            goal="Проверить закон сохранения импульса при упругом и неупругом соударении двух тележек."
            steps={[
              'Задайте массы и скорости u₁ > u₂. Установите e = 1, дождитесь удара и запишите скорости.',
              'Повторите при e = 0, сохранив массы и начальные скорости. Запишите состоявшийся удар.',
              'По последнему удару вычислите Pпосле = m₁v₁ + m₂v₂. Сравните с Pдо.',
            ]}
            targetLabel="Суммарный импульс после удара Pпосле"
            targetUnit="кг·м/с"
            referenceValue={workReference}
            disabledReason={workReason}
            zeroAbsoluteTolerance={0.01}
            tolerancePercent={5}
            hintText="Умножьте каждую записанную скорость после удара на соответствующую массу, затем сложите с учётом знака."
          />
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Таблица замеров</h3>
            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={!measured}
                title={recordReason}
                onClick={() => {
                  if (!measured) return;
                  labAudio.playRecord();
                  setRecords((prev) => [
                    {
                      id: Date.now(),
                      series,runId:tel.runId,v1:tel.v1Ms,v2:tel.v2Ms,
                      e: restitution,
                      pBefore: outcome.pBefore,
                      pAfter: measuredMomentum,
                      heatLossJ: measuredLoss,
                    },
                    ...prev.filter(r=>r.series!==series || r.e!==restitution).slice(0, 9),
                  ]);
                }}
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
            <MeasurementTable labId="collisions" mode={mode} data-retained-measurements={records.length > 0} recordCount={displayedRecords.length} contextLabel={mode==='labwork'?`m₁ = ${m1Kg} кг; m₂ = ${m2Kg} кг; u₁ = ${u1Ms} м/с; u₂ = ${u2Ms} м/с`:undefined} className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="py-1 pr-2">e</th>
                  <th className="py-1 pr-2">Pдо, кг·м/с</th>
                  {mode==='labwork'?<><th className="py-1 pr-2">v₁, м/с</th><th className="py-1 pr-2">v₂, м/с</th></>:<th className="py-1 pr-2">Pпосле, кг·м/с</th>}
                  <th className="py-1 pr-2">Q, Дж</th>
                  <th className="py-1 text-right">×</th>
                </tr>
              </thead>
              <tbody className="font-mono-tech divide-y divide-slate-100">
                {displayedRecords.map((r) => (
                  <tr data-measurement-row="true" data-measurement-id={r.id} key={r.id}>
                    <td className="py-1 pr-2">{r.e.toFixed(2)}</td>
                    <td className="py-1 pr-2 text-sky-700">{r.pBefore.toFixed(2)}</td>
                    {mode==='labwork'?<><td>{r.v1.toFixed(2)}</td><td>{r.v2.toFixed(2)}</td></>:<td className="py-1 pr-2 text-emerald-600">{r.pAfter.toFixed(2)}</td>}
                    <td className="py-1 pr-2 text-red-600">{r.heatLossJ.toFixed(2)}</td>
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
                ))}
              </tbody>
            </MeasurementTable>
          </div>
        </div>
      </aside>
    </div>
  );
};
