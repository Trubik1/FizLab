import { MeasurementTable } from '../../components/common/MeasurementTable';
import { useSavedLabState } from '../../utils/useSavedLabState';
import { refraction as draftSchemas } from '../../utils/generatedDraftSchemas';
import React, { useState } from 'react';
import { Activity, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computeRefraction, measuredIndexRatio } from '../../physics/refraction';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';
import { RefractionCanvas } from './RefractionCanvas';

interface RefractionRecord {
  id: number;
  alphaDeg: number;
  betaDeg: number;
  nRatio: number;
  n1: number;
  n2: number;
}

const REFRACTION_PRESETS: LabPreset[] = [
  {
    id: 'air-glass',
    label: 'Воздух → Стекло (45°)',
    description: 'n₁=1.0, n₂=1.5, α=45° → β ≈ 28.1°',
  },
  {
    id: 'tir',
    label: 'Свет в ловушке (ПВО, 50°)',
    description: 'Стекло → Воздух при α=50° > αкр (41.8°): полное внутреннее отражение',
  },
];

const HIDDEN_GLASS_N = 1.52;

export const RefractionLab: React.FC = () => {
  const [mode, setMode] = useSavedLabState<LabMode>('refraction','mode','free',draftSchemas.mode);
  const [n1, setN1] = useSavedLabState<number>('refraction','n1',1.0,draftSchemas.n1);
  const [n2, setN2] = useSavedLabState<number>('refraction','n2',1.5,draftSchemas.n2);
  const [incidentDeg, setIncidentDeg] = useSavedLabState<number>('refraction','incidentDeg',45,draftSchemas.incidentDeg);
  const [showAngles, setShowAngles] = useState<boolean>(true);
  const [spatial,setSpatial]=useState(true);
  const [recordsByMode, setRecordsByMode] = useSavedLabState<Record<LabMode, RefractionRecord[]>>('refraction','recordsByMode',{ free: [], labwork: [] },draftSchemas.recordsByMode);
  const allRecords = recordsByMode[mode];

  const effectiveN1 = mode === 'labwork' ? 1.0 : n1;
  const effectiveN2 = mode === 'labwork' ? HIDDEN_GLASS_N : n2;

  // Only compare measurements from the same pair of media.
  const records = allRecords.filter((r) => r.n1 === effectiveN1 && r.n2 === effectiveN2);
  const setRecords = (update: RefractionRecord[] | ((prev: RefractionRecord[]) => RefractionRecord[])) =>
    setRecordsByMode((prev) => ({
      ...prev,
      [mode]: [
        ...prev[mode].filter((r) => r.n1 !== effectiveN1 || r.n2 !== effectiveN2),
        ...(typeof update === 'function' ? update(prev[mode].filter(r=>r.n1===effectiveN1&&r.n2===effectiveN2)) : update),
      ],
    }));
  const res = computeRefraction({
    n1: effectiveN1,
    n2: effectiveN2,
    incidentDeg,
  });

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    setMode('free');
    if (presetId === 'air-glass') {
      setN1(1.0);
      setN2(1.5);
      setIncidentDeg(45);
    } else if (presetId === 'tir') {
      setN1(1.5);
      setN2(1.0);
      setIncidentDeg(50);
    }
  };

  // The instrument reads to 0.01°. Compute from the rounded readings,
  // not from more digits than the learner can actually observe.
  const roundedAlpha = Number(res.incidentDeg.toFixed(2));
  const roundedBeta = res.refractedDeg === null ? null : Number(res.refractedDeg.toFixed(2));
  const ratio = roundedBeta === null ? null : measuredIndexRatio(roundedAlpha, roundedBeta);
  const measurementIssue = roundedBeta === null
    ? 'При ПВО преломлённого луча нет: замер отношения синусов недоступен.'
    : ratio === null
      ? 'Для надёжного замера оба угла должны быть не меньше 1°.'
      : null;
  const distinctAngles = new Set(records.map((r) => r.alphaDeg)).size;

  const handleAddRecord = (): void => {
    if (ratio === null || roundedBeta === null) return;
    labAudio.playRecord();
    setRecords((prev) => [
      { id: Date.now(), alphaDeg: roundedAlpha, betaDeg: roundedBeta, nRatio: ratio, n1: effectiveN1, n2: effectiveN2 },
      ...prev.filter(r=>r.alphaDeg!==roundedAlpha).slice(0, 9),
    ]);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            gradeLabel="11 класс • Оптика"
            title="14. Преломление света и полное внутреннее отражение"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              setMode(m);
              if (m === 'labwork' && mode !== m) setIncidentDeg(40);
            }}
            presets={mode === 'free' ? REFRACTION_PRESETS : []}
            onApplyPreset={handleApplyPreset}
            showVectors={showAngles}
            vectorLabel="Углы лучей"
            onToggleVectors={() => {
              labAudio.playClick();
              setShowAngles((v) => !v);
            }}
            onReset={() => {
              labAudio.playClick();
              setRecords([]);
              setN1(1.0);
              setN2(1.5);
              setShowAngles(true);
              setIncidentDeg(mode === 'labwork' ? 40 : 45);
            }}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-3 py-2">
            <div className="inline-flex gap-1 rounded-lg border border-slate-200 bg-white p-0.5" role="group" aria-label="Режим изображения">
              <button type="button" aria-pressed={spatial} onClick={()=>setSpatial(true)} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${spatial?'bg-sky-700 text-white':'text-slate-600'}`}>3D-стенд</button>
              <button type="button" aria-pressed={!spatial} onClick={()=>setSpatial(false)} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${!spatial?'bg-sky-700 text-white':'text-slate-600'}`}>Схема</button>
            </div>
            <span className="text-xs text-slate-600">Перетащите лазер. Цвета лучей условно различают направления, а не длины волн; точнее углы видны на схеме сверху.</span>
          </div>
          <div className="min-h-[380px] flex-1 lg:min-h-[430px]">
            <RefractionCanvas
              params={{ n1: effectiveN1, n2: effectiveN2, incidentDeg }}
              spatial={spatial}
              showAngles={showAngles}
              hideIndex={mode === 'labwork'}
              onChangeAngle={setIncidentDeg}
            />
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Угол падения α</div>
              <div className="font-mono-tech text-sm font-bold text-red-600">
                {res.incidentDeg.toFixed(2)}°
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Преломление β</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {res.refractedDeg === null ? 'ПВО' : `${res.refractedDeg.toFixed(2)}°`}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Крит. угол αкр</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {res.criticalAngleDeg === null ? '—' : `${res.criticalAngleDeg.toFixed(2)}°`}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Скорость v₂</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {mode === 'labwork' ? 'Скрыто' : `${(res.speed2Kms / 1000).toFixed(0)} тыс. км/с`}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-600" />
            <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
              График закона Снеллиуса: sin(α) от sin(β)
            </h3>
          </div>
          <p className="mb-2 text-xs text-slate-500">{mode === 'free' ? 'Показаны измерения только для текущих сред.' : 'Точки получены по измеренным углам; наклон найдите по результатам.'}</p>
          <LiveChartCanvas
            mode="scatter-line"
            points={records.map((r) => ({
              x: Math.sin((r.betaDeg * Math.PI) / 180),
              y: Math.sin((r.alphaDeg * Math.PI) / 180),
            }))}
            showTheory={mode === 'free'}
            slope={effectiveN2 / effectiveN1}
            maxX={1}
            maxY={1}
            xLabel="sin β"
            yLabel="sin α"
          />
        </section>
      </div>

      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Sparkles className="h-4 w-4 text-sky-600" />
            Параметры сред и луча
          </h3>
          <div className="space-y-3 text-xs">
            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">Угол падения α (°)</span>
                <input
                  type="number"
                  aria-label="Угол падения α (°)"
                  min={0}
                  max={89.9}
                  step={0.01}
                  value={incidentDeg}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 0) setIncidentDeg(Math.min(v, 89.9));
                  }}
                  className="font-mono-tech w-20 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-right font-bold text-red-600"
                />
              </div>
              <input
                type="range"
                aria-label="Угол падения α (°)"
                min={0}
                max={89.9}
                step={0.1}
                value={incidentDeg}
                onChange={(e) => setIncidentDeg(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-red-600"
              />
            </div>

            {mode === 'free' && (
              <>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-semibold text-slate-700">Показатель n₁</span>
                    <span className="font-mono-tech font-bold text-sky-700">{n1.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Показатель n₁"
                    min={1.0}
                    max={2.4}
                    step={0.05}
                    value={n1}
                    onChange={(e) => setN1(Number(e.target.value))}
                    className="h-2 w-full cursor-pointer accent-sky-600"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-semibold text-slate-700">Показатель n₂</span>
                    <span className="font-mono-tech font-bold text-emerald-700">
                      {n2.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Показатель n₂"
                    min={1.0}
                    max={2.4}
                    step={0.05}
                    value={n2}
                    onChange={(e) => setN2(Number(e.target.value))}
                    className="h-2 w-full cursor-pointer accent-emerald-600"
                  />
                </div>
              </>
            )}
          </div>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Закон Снеллиуса',
                symbolic: 'n₁ · sin α = n₂ · sin β',
                substituted: `${effectiveN1.toFixed(2)}·sin(${res.incidentDeg.toFixed(2)}°) = ${effectiveN2.toFixed(2)}·sin β`,
                result: res.refractedDeg === null ? 'sin β > 1 → ПВО' : `β = ${res.refractedDeg.toFixed(2)}°`,
                accentClass: 'text-emerald-600',
              },
              {
                label: '2. Критический угол',
                symbolic: 'αкр = arcsin(n₂ / n₁)',
                substituted:
                  effectiveN1 > effectiveN2
                    ? `arcsin(${effectiveN2.toFixed(2)} / ${effectiveN1.toFixed(2)})`
                    : 'n₁ ≤ n₂',
                result: res.criticalAngleDeg === null ? 'нет ПВО' : `${res.criticalAngleDeg.toFixed(2)}°`,
                accentClass: 'text-sky-700',
              },
            ]}
          />
        ) : (
          <LabWorkPanel automaticSteps={[records.length>0,distinctAngles>=3,false]} automaticAnswerStep
            goal="Определить показатель преломления стекла n₂, измеряя углы падения и преломления (n₁ = 1.00)."
            steps={[
              'Установите первый угол падения α (например, 30°) и запишите углы падения и преломления.',
              'Повторите измерение при двух других углах (например, 45° и 60°).',
              'Вычислите n₂ = sin(α) / sin(β) и введите среднее значение.',
            ]}
            targetLabel="Показатель преломления стекла n₂"
            targetUnit=""
            referenceValue={records.length?records.reduce((sum,r)=>sum+r.nRatio,0)/records.length:0}
            tolerancePercent={2}
            disabledReason={distinctAngles < 3 ? `Для проверки нужны три разных угла (${distinctAngles}/3).` : undefined}
            hintText="Найдите sin(α) / sin(β) для трёх замеров и вычислите среднее (калькулятор в режиме градусов)."
          />
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Таблица замеров</h3>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={handleAddRecord}
                disabled={!!measurementIssue}
                title={measurementIssue ?? undefined}
                className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                В таблицу
              </button>
              {records.length > 0 && (
                <button
                  type="button"
                  aria-label="Очистить таблицу замеров"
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
          {measurementIssue && <p className="mb-2 text-xs text-slate-600">{measurementIssue}</p>}
          <div className="overflow-x-auto">
            <MeasurementTable labId="refraction" mode={mode} recordCount={records.length} contextLabel={mode==='labwork'?`Первая среда: n₁ = ${effectiveN1.toFixed(2)}; n₂ требуется определить`:`Первая среда n₁ = ${effectiveN1.toFixed(2)}; вторая среда n₂ = ${effectiveN2.toFixed(2)}`} className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="py-1 pr-2">α, °</th>
                  <th className="py-1 pr-2">β, °</th>
                  {mode === "free" && <th className="py-1 pr-2">sinα/sinβ</th>}
                  <th className="py-1 text-right">×</th>
                </tr>
              </thead>
              <tbody className="font-mono-tech divide-y divide-slate-100">
                {records.length === 0 && <tr><td colSpan={mode === "free" ? 4 : 3} className="py-4 text-center text-slate-500">Пока нет замеров для этих сред</td></tr>}
                {records.map((r) => (
                  <tr data-measurement-row="true" data-measurement-id={r.id} key={r.id}>
                    <td className="py-1 pr-2 text-red-600">{r.alphaDeg.toFixed(2)}</td>
                    <td className="py-1 pr-2 text-emerald-600">{r.betaDeg.toFixed(2)}</td>
                    {mode === "free" && <td className="py-1 pr-2 font-semibold text-sky-700">{r.nRatio.toFixed(2)}</td>}
                    <td className="py-1 text-right">
                      <button
                        type="button"
                        aria-label="Удалить замер"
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
