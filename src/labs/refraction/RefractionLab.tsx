import React, { useState } from 'react';
import { Activity, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { medium, computeRefraction } from '../../physics/refraction';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';
import { RefractionCanvas } from './RefractionCanvas';

interface RefractionRecord {
  id: number;
  alphaDeg: number;
  betaDeg: number;
  nRatio: number;
}

const REFRACTION_PRESETS: LabPreset[] = [
  {
    id: 'air-glass',
    label: 'Воздух → Стекло (45°)',
    description: 'n₁=1.0, n₂=1.5, α=45° → β ≈ 28.1°',
  },
  {id:'water', label:'Воздух → вода',description:'Сравните углы преломления в воде и стекле.'},
  {id:'glass-air', label:'Стекло → воздух',description:'Увеличьте угол до полного отражения.'},
  {
    id: 'tir',
    label: 'Полное отражение',
    description: 'Стекло → Воздух при α=50° > αкр (41.8°): полное внутреннее отражение',
  },
];

const HIDDEN_GLASS_N = 1.52;

export const RefractionLab: React.FC = () => {
  const [mode, setMode] = useState<LabMode>('free');
  const [n1, setN1] = useState<number>(1.0);
  const [n2, setN2] = useState<number>(1.5);
  const [incidentDeg, setIncidentDeg] = useState<number>(45);
  const [showAngles, setShowAngles] = useState<boolean>(true);
  const [records, setRecords] = useState<RefractionRecord[]>([]);

  const effectiveN1 = mode === 'labwork' ? 1.0 : n1;
  const effectiveN2 = mode === 'labwork' ? HIDDEN_GLASS_N : n2;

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
    } else if (presetId === 'water') {
      setN1(1); setN2(1.33); setIncidentDeg(45);
    } else if (presetId === 'glass-air') {
      setN1(1.5); setN2(1); setIncidentDeg(35);
    } else if (presetId === 'tir') {
      setN1(1.5);
      setN2(1.0);
      setIncidentDeg(50);
    }
  };

  const handleAddRecord = (): void => {
    if (res.refractedDeg === null || !incidentDeg) return;
    labAudio.playRecord();
    const sinA = Math.sin((res.incidentDeg * Math.PI) / 180);
    const sinB = Math.sin((res.refractedDeg * Math.PI) / 180);
    const ratio = sinA / sinB;
    setRecords((prev) => [
      {
        id: Date.now(),
        alphaDeg: res.incidentDeg,
        betaDeg: res.refractedDeg ?? 0,
        nRatio: ratio,
      },
      ...prev.slice(0, 9),
    ]);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            overlayLabel="Углы"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              setMode(m);
              if (m === 'labwork') setIncidentDeg(40);
            }}
            presets={REFRACTION_PRESETS}
            onApplyPreset={handleApplyPreset}
            showVectors={showAngles}
            onToggleVectors={() => {
              labAudio.playClick();
              setShowAngles((v) => !v);
            }}
            onReset={() => {
              labAudio.playClick();
              setN1(1.0);
              setN2(1.5);
              setIncidentDeg(45);
              setShowAngles(true);
            }}
          />

          <div className="bg-[#111c34]">
            <RefractionCanvas hiddenGlass={mode === 'labwork'}
              params={{ n1: effectiveN1, n2: effectiveN2, incidentDeg }}
              showAngles={showAngles}
              onChangeAngle={setIncidentDeg}
            />
          </div>

        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-600" />
            <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
              График закона Снеллиуса: sin(α) от sin(β)
            </h3>
          </div>
          <LiveChartCanvas
            mode="scatter-line"
            points={records.map((r) => ({
              x: Math.sin((r.betaDeg * Math.PI) / 180),
              y: Math.sin((r.alphaDeg * Math.PI) / 180),
            }))}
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
          <p className="mb-3 text-xs leading-relaxed text-slate-600">Отсчитывайте углы от пунктира. Чем больше показатель n, тем медленнее свет проходит через материал.</p>
          <div className="space-y-3 text-xs">
            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">Угол падения α (°)</span>
                <input
                  type="number"
                  min={0}
                  max={89}
                  step={0.1}
                  value={incidentDeg}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 0) setIncidentDeg(Math.min(v, 89));
                  }}
                  className="font-mono-tech w-20 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-right font-bold text-red-600"
                />
              </div>
              <input
                type="range"
                min={0}
                max={89}
                step={0.1}
                value={incidentDeg}
                onChange={(e) => setIncidentDeg(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-red-600"
              />
            </div>

            {mode === 'free' && (
              <>
                <button className="w-full cursor-pointer rounded-lg bg-indigo-50 p-2 font-bold text-indigo-700" onClick={()=>{setN1(n2);setN2(n1)}}>⇅ Поменять среды местами</button>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-semibold text-slate-700">Сверху · {medium(n1)} · n₁</span>
                    <span className="font-mono-tech font-bold text-sky-700">{n1.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={1.0}
                    max={2.4}
                    step={0.01}
                    value={n1}
                    onChange={(e) => setN1(Number(e.target.value))}
                    className="h-2 w-full cursor-pointer accent-sky-600"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-semibold text-slate-700">Снизу · {medium(n2)} · n₂</span>
                    <span className="font-mono-tech font-bold text-emerald-700">
                      {n2.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1.0}
                    max={2.4}
                    step={0.01}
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
                substituted: res.refractedDeg===null ? 'Угол падения выше критического' : `arcsin(${effectiveN1.toFixed(2)}·sin(${incidentDeg.toFixed(1)}°)/${effectiveN2.toFixed(2)})`,
                result: res.refractedDeg === null ? 'полное отражение' : `β = ${res.refractedDeg.toFixed(1)}°`,
                accentClass: 'text-emerald-600',
              },
              {
                label: '2. Критический угол',
                symbolic: 'αкр = arcsin(n₂ / n₁)',
                substituted:
                  effectiveN1 > effectiveN2
                    ? `arcsin(${effectiveN2.toFixed(2)} / ${effectiveN1.toFixed(2)})`
                    : 'n₁ ≤ n₂',
                result: res.criticalAngleDeg === null ? 'нет критического угла' : `${res.criticalAngleDeg.toFixed(1)}°`,
                accentClass: 'text-sky-700',
              },
            ]}
          />
        ) : (
          <LabWorkPanel
            goal="Определить показатель преломления стекла n₂, измеряя углы падения и преломления (n₁ = 1.00)."
            steps={[
              'Установите несколько углов падения α (например, 30°, 45°, 60°).',
              'Снимите углы β и добавьте замеры в таблицу.',
              'Вычислите n₂ = sin(α) / sin(β) и введите среднее значение.',
            ]}
            targetLabel="Показатель преломления стекла n₂"
            targetUnit=""
            referenceValue={HIDDEN_GLASS_N}
            tolerancePercent={5}
            hintText="Используйте sin(α) / sin(β) (углы в градусах!)."
          />
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Таблица замеров</h3>
            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={!incidentDeg || res.refractedDeg===null}
                onClick={handleAddRecord}
                className="disabled:opacity-40 inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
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
                  <th className="py-1 pr-2">α, °</th>
                  <th className="py-1 pr-2">β, °</th>
                  <th className="py-1 pr-2">sinα/sinβ</th>
                  <th className="py-1 text-right">×</th>
                </tr>
              </thead>
              <tbody className="font-mono-tech divide-y divide-slate-100">
                {records.map((r) => (
                  <tr key={r.id}>
                    <td className="py-1 pr-2 text-red-600">{r.alphaDeg.toFixed(1)}</td>
                    <td className="py-1 pr-2 text-emerald-600">{r.betaDeg.toFixed(1)}</td>
                    <td className="py-1 pr-2 font-semibold text-sky-700">{r.nRatio.toFixed(2)}</td>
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
