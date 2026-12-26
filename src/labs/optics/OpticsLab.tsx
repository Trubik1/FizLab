import React, { useState } from 'react';
import { Activity, Eye, Plus, Trash2, X } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computeOptics, type LensType, type OpticsParams } from '../../physics/optics';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';
import { OpticsCanvas } from './OpticsCanvas';

interface OpticsRecord {
  id: number;
  dCm: number;
  bCm: number;
  fCalcCm: number;
}

const OPTICS_PRESETS: LabPreset[] = [
  {
    id: 'projector',
    label: 'Проектор (F=20, d=30)',
    description: 'Действительное перевёрнутое увеличенное изображение b = 60 см, M = -2',
  },
  {
    id: 'magnifier',
    label: 'Лупа (F=20, d=15)',
    description: 'Мнимое прямое увеличенное изображение b = -60 см, M = +4',
  },
  {
    id: 'at-focus',
    label: 'На фокусе (d=F)',
    description: 'Параллельные лучи, конечного изображения нет',
  },
];

const HIDDEN_LAB_F_CM = 22;

export const OpticsLab: React.FC = () => {
  const [mode, setMode] = useState<LabMode>('free');
  const [lensType, setLensType] = useState<LensType>('converging');
  const [focalLengthAbsCm, setFocalLengthAbsCm] = useState<number>(20);
  const [objectDistanceCm, setObjectDistanceCm] = useState<number>(30);
  const [objectHeightCm, setObjectHeightCm] = useState<number>(5);
  const [screenDistanceCm, setScreenDistanceCm] = useState<number>(60);
  const [showRays, setShowRays] = useState<boolean>(true);
  const [records, setRecords] = useState<OpticsRecord[]>([]);

  const effectiveF = mode === 'labwork' ? HIDDEN_LAB_F_CM : focalLengthAbsCm;
  const params: OpticsParams = {
    lensType: mode === 'labwork' ? 'converging' : lensType,
    focalLengthAbsCm: effectiveF,
    objectDistanceCm,
    objectHeightCm,
    screenDistanceCm,
  };

  const res = computeOptics(params);

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    setMode('free');
    setLensType('converging');
    setFocalLengthAbsCm(20);
    if (presetId === 'projector') {
      setObjectDistanceCm(30);
      setScreenDistanceCm(60);
    } else if (presetId === 'magnifier') {
      setObjectDistanceCm(15);
      setScreenDistanceCm(60);
    } else if (presetId === 'at-focus') {
      setObjectDistanceCm(20);
      setScreenDistanceCm(60);
    }
  };

  const handleAddRecord = (): void => {
    if (res.imageDistanceCm === null) return;
    labAudio.playRecord();
    const bMeas = res.isReal ? screenDistanceCm : res.imageDistanceCm;
    const fCalc = (objectDistanceCm * bMeas) / (objectDistanceCm + bMeas);
    setRecords((prev) => [
      { id: Date.now(), dCm: objectDistanceCm, bCm: bMeas, fCalcCm: fCalc },
      ...prev.slice(0, 9),
    ]);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Canvas + Chart */}
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            overlayLabel="Ход лучей"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              setMode(m);
              if (m === 'labwork') {
                setLensType('converging');
                setObjectDistanceCm(36);
                setScreenDistanceCm(45);
              }
            }}
            presets={OPTICS_PRESETS}
            onApplyPreset={handleApplyPreset}
            showVectors={showRays}
            onToggleVectors={() => {
              labAudio.playClick();
              setShowRays((v) => !v);
            }}
            onReset={() => {
              labAudio.playClick();
              setLensType('converging');
              setFocalLengthAbsCm(20);
              setObjectDistanceCm(30);
              setObjectHeightCm(5);
              setScreenDistanceCm(60);
            }}
          />

          {showRays && (
            <ul aria-label="Условные обозначения схемы" className="flex flex-wrap gap-x-4 gap-y-1 border-b border-slate-200 bg-white px-4 py-2 text-xs font-medium">
              <li className="text-amber-800">Оранжевый — луч, падающий параллельно оси</li>
              <li className="text-sky-800">Синий — луч через центр линзы</li>
              <li className="text-emerald-800">Зелёный пунктир — продолжение лучей до мнимого изображения</li>
            </ul>
          )}

          <p className="border-b border-slate-200 bg-sky-50 px-4 py-3 text-sm text-slate-800">
            Стрелка слева — предмет. Линза посередине меняет направление света. Перетащите предмет ближе к линзе
            и сдвигайте экран справа, пока на нём не получится резкое изображение. Если лучи после линзы расходятся,
            их пунктирные продолжения показывают, где наблюдателю кажется, что находится изображение.
          </p>
          <div className="min-h-[380px] flex-1 lg:min-h-[430px]">
            <OpticsCanvas
              params={params}
              showRays={showRays}
              hideFocalMarkers={mode === 'labwork'}
              onChangeObjectDist={setObjectDistanceCm}
              onChangeScreenDist={setScreenDistanceCm}
            />
          </div>

          <p className="border-t border-slate-100 px-4 py-2 text-sm font-medium text-slate-800">
            Экран в {screenDistanceCm.toFixed(0)} см от линзы. {res.isFocusedOnScreen
              ? 'Изображение резкое.' : res.isReal ? 'Изображение на экране размыто.' : 'На экране резкого изображения нет.'}
          </p>
          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Расстояние b</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {res.imageDistanceCm === null ? '∞' : `${res.imageDistanceCm.toFixed(1)} см`}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Увеличение M</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {res.magnification === null ? '—' : `${res.magnification.toFixed(2)}×`}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Оптическая сила D</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {mode === 'labwork' ? 'Скрыто' : `${res.opticalPowerD.toFixed(2)} дптр`}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Тип изображения</div>
              <div className="text-xs font-bold text-slate-800">
                {res.isAtFocus
                  ? 'Нет (лучи ∥)'
                  : res.isReal
                    ? 'Действительное'
                    : 'Мнимое'}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-600" />
            <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
              Точки замеров: b(d) на оптической скамье
            </h3>
          </div>
          <LiveChartCanvas
            mode="scatter-line"
            points={records.map((r) => ({ x: r.dCm, y: Math.abs(r.bCm) }))}
            slope={1}
            maxX={120}
            maxY={120}
            xLabel="d, см"
            yLabel="b, см"
          />
        </section>
      </div>

      {/* Right: Controls, Formulas / LabWork, Table */}
      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Eye className="h-4 w-4 text-sky-600" />
              Параметры оптики
            </h3>
            {mode === 'free' && (
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    labAudio.playClick();
                    setLensType('converging');
                  }}
                  className={`rounded-md px-2 py-0.5 ${
                    lensType === 'converging' ? 'bg-sky-600 text-white' : 'text-slate-600'
                  }`}
                >
                  Собирающая
                </button>
                <button
                  type="button"
                  onClick={() => {
                    labAudio.playClick();
                    setLensType('diverging');
                  }}
                  className={`rounded-md px-2 py-0.5 ${
                    lensType === 'diverging' ? 'bg-sky-600 text-white' : 'text-slate-600'
                  }`}
                >
                  Рассеивающая
                </button>
              </div>
            )}
          </div>

          <div className="space-y-3 text-xs">
            {mode === 'free' && (
              <div>
                <div className="mb-1 flex justify-between">
                  <span className="font-semibold text-slate-700">Фокус |F| (см)</span>
                  <input
                    type="number"
                    min={10}
                    max={50}
                    value={focalLengthAbsCm}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v >= 10) setFocalLengthAbsCm(Math.min(v, 50));
                    }}
                    className="font-mono-tech w-20 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-right font-bold text-sky-700"
                  />
                </div>
                <input
                  type="range"
                  min={10}
                  max={50}
                  step={1}
                  value={focalLengthAbsCm}
                  onChange={(e) => setFocalLengthAbsCm(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-sky-600"
                />
              </div>
            )}

            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">Предмет d (см)</span>
                <input
                  type="number"
                  min={5}
                  max={150}
                  value={objectDistanceCm}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 5) setObjectDistanceCm(Math.min(v, 150));
                  }}
                  className="font-mono-tech w-20 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-right font-bold text-red-600"
                />
              </div>
              <input
                type="range"
                min={5}
                max={150}
                step={1}
                value={objectDistanceCm}
                onChange={(e) => setObjectDistanceCm(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-red-600"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">Экран (см)</span>
                <input
                  type="number"
                  min={10}
                  max={150}
                  value={screenDistanceCm}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 10) setScreenDistanceCm(Math.min(v, 150));
                  }}
                  className="font-mono-tech w-20 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-right font-bold text-emerald-700"
                />
              </div>
              <input
                type="range"
                min={10}
                max={150}
                step={1}
                value={screenDistanceCm}
                onChange={(e) => setScreenDistanceCm(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-emerald-600"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">Высота предмета h (см)</span>
                <span className="font-mono-tech font-bold text-slate-800">{objectHeightCm} см</span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                step={0.5}
                value={objectHeightCm}
                onChange={(e) => setObjectHeightCm(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-sky-600"
              />
            </div>
          </div>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Формула тонкой линзы',
                symbolic: 'b = (F · d) / (d − F)',
                substituted: `(${res.focalLengthCm} · ${objectDistanceCm}) / (${objectDistanceCm} − ${res.focalLengthCm})`,
                result: res.imageDistanceCm === null ? '∞' : `${res.imageDistanceCm.toFixed(1)} см`,
                accentClass: 'text-sky-700',
              },
              {
                label: '2. Увеличение и высота',
                symbolic: 'M = −b / d, h′ = M · h',
                substituted: res.magnification === null ? '—' : `${res.magnification.toFixed(2)} · ${objectHeightCm}`,
                result: res.imageHeightCm === null ? '—' : `${res.imageHeightCm.toFixed(1)} см`,
                accentClass: 'text-emerald-600',
              },
              {
                label: '3. Оптическая сила',
                symbolic: 'D = 1 / F(м)',
                substituted: `1 / ${(res.focalLengthCm / 100).toFixed(2)}`,
                result: `${res.opticalPowerD.toFixed(2)} дптр`,
                accentClass: 'text-slate-800',
              },
            ]}
          />
        ) : (
          <LabWorkPanel
            goal="Экспериментально определить фокусное расстояние F неизвестной собирающей линзы по резкому изображению на экране."
            steps={[
              'Установите предмет на расстоянии d > 25 см от линзы.',
              'Двигайте экран до получения чёткого изображения («Экран (резко!)»).',
              'Запишите d и b в таблицу и вычислите F = (d · b) / (d + b).',
            ]}
            targetLabel="Фокусное расстояние линзы F"
            targetUnit="см"
            referenceValue={HIDDEN_LAB_F_CM}
            tolerancePercent={6}
            hintText="Убедитесь, что экран находится в зоне резкого изображения, и примените F = d·b/(d+b)."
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
                  <th className="py-1 pr-2">d, см</th>
                  <th className="py-1 pr-2">b, см</th>
                  <th className="py-1 pr-2">F, см</th>
                  <th className="py-1 text-right">×</th>
                </tr>
              </thead>
              <tbody className="font-mono-tech divide-y divide-slate-100">
                {records.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-4 text-center font-sans text-slate-400">
                      Нажмите «В таблицу», чтобы зафиксировать замер
                    </td>
                  </tr>
                ) : (
                  records.map((r) => (
                    <tr key={r.id}>
                      <td className="py-1 pr-2">{r.dCm.toFixed(1)}</td>
                      <td className="py-1 pr-2 text-sky-700">{r.bCm.toFixed(1)}</td>
                      <td className="py-1 pr-2 font-semibold text-emerald-600">
                        {r.fCalcCm.toFixed(1)}
                      </td>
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
  );
};
