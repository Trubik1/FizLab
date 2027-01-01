import { MeasurementTable } from '../../components/common/MeasurementTable';
import { useSavedLabState } from '../../utils/useSavedLabState';
import { optics as draftSchemas } from '../../utils/generatedDraftSchemas';
import React, { useState } from 'react';
import { Activity, Eye, Plus, Trash2, X } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computeOptics, benchFocus, screenProjection, focalSpreadCm, meanMeasuredFocus, focusFromDistances, type LensType, type OpticsParams } from '../../physics/optics';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';
import { OpticsCanvas } from './OpticsCanvas';
import { OpticsBench3D } from './OpticsBench3D';

interface OpticsRecord {
  id: number;
  dCm: number;
  bCm: number;
  fCalcCm: number;
  lensF: number;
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
  const [mode, setMode] = useSavedLabState<LabMode>('optics','mode','free',draftSchemas.mode);
  const [lensType, setLensType] = useSavedLabState<LensType>('optics','lensType','converging',draftSchemas.lensType);
  const [focalLengthAbsCm, setFocalLengthAbsCm] = useSavedLabState<number>('optics','focalLengthAbsCm',20,draftSchemas.focalLengthAbsCm);
  const [objectDistanceCm, setObjectDistanceCm] = useSavedLabState<number>('optics','objectDistanceCm',30,draftSchemas.objectDistanceCm);
  const [objectHeightCm, setObjectHeightCm] = useSavedLabState<number>('optics','objectHeightCm',5,draftSchemas.objectHeightCm);
  const [screenDistanceCm, setScreenDistanceCm] = useSavedLabState<number>('optics','screenDistanceCm',60,draftSchemas.screenDistanceCm);
  const [showRays, setShowRays] = useState<boolean>(true);
  const [view, setView] = useState<'3d' | 'diagram'>('3d');
  const [flipped, setFlipped] = useState(false);
  // A new setup owns a new canvas. Removing the old canvas releases its
  // pointer capture, so movement from the previous setup cannot change d or b.
  const [setupRevision,setSetupRevision]=useState(0);
  const benchKey=`${mode}:${flipped}:${setupRevision}`;
  const [recordsByMode, setRecordsByMode] = useSavedLabState<Record<LabMode, OpticsRecord[]>>('optics','recordsByMode',{ free: [], labwork: [] },draftSchemas.recordsByMode);
  const effectiveF = mode === 'labwork' ? HIDDEN_LAB_F_CM : focalLengthAbsCm;
  const params: OpticsParams = {
    lensType: mode === 'labwork' ? 'converging' : lensType,
    focalLengthAbsCm: effectiveF,
    objectDistanceCm,
    objectHeightCm,
    screenDistanceCm,
  };

  const res = computeOptics(params);

  const records = recordsByMode[mode].filter((r) => r.lensF === res.focalLengthCm);
  const setRecords = (update: OpticsRecord[] | ((prev: OpticsRecord[]) => OpticsRecord[])) =>
    setRecordsByMode((prev) => ({
      ...prev,
      [mode]: [
        ...prev[mode].filter((r) => r.lensF !== res.focalLengthCm),
        ...(typeof update === 'function' ? update(prev[mode].filter(r=>r.lensF===res.focalLengthCm)) : update),
      ],
    }));

  const handleApplyPreset = (presetId: string): void => {
    setSetupRevision(n=>n+1);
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

  const focus=benchFocus(res);
  const projection=screenProjection(params,res);
  const measurementIssue = focus==='infinity' ? 'При d = F лучи параллельны. Отодвиньте предмет от линзы, чтобы получить изображение на экране.'
    : focus==='virtual' && mode==='labwork' ? 'Мнимое изображение нельзя получить на экране. Отодвиньте предмет от линзы.'
    : focus==='past-end' ? 'Даже в конце скамьи (150 см) резкости не будет. Отодвиньте предмет от линзы, затем снова настройте экран.'
    : focus==='before-start' ? 'Резкое изображение лежит до начала хода экрана (10 см). Приблизьте предмет к линзе.'
    : focus==='adjust' ? 'Перед записью совместите экран с плоскостью резкого изображения.'
    : null;
  const validDistinct = new Set(records.map((r) => r.dCm)).size;
  const meanFocus=meanMeasuredFocus(records);
  const spread=focalSpreadCm(records);
  const handleAddRecord = (): void => {
    if (measurementIssue || res.imageDistanceCm === null) return;
    labAudio.playRecord();
    const bMeas = Number((res.isReal ? screenDistanceCm : res.imageDistanceCm).toFixed(1));
    const dMeas=Number(objectDistanceCm.toFixed(1));
    const fCalc = focusFromDistances(dMeas,bMeas);
    setRecords((prev) => [
      { id: Date.now(), dCm: dMeas, bCm: bMeas, fCalcCm: fCalc, lensF: res.focalLengthCm },
      ...(mode==='labwork'?prev.filter(r=>r.dCm!==dMeas):prev).slice(0, 9),
    ]);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Canvas + Chart */}
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            gradeLabel="11 класс • Геометрическая оптика"
            title="13. Тонкие линзы (построение и формула линзы)"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              setMode(m);
              if (m === 'labwork' && mode !== m) {
                setObjectDistanceCm(36);
                setScreenDistanceCm(45);
              }
            }}
            presets={mode === 'free' ? OPTICS_PRESETS : []}
            onApplyPreset={handleApplyPreset}
            showVectors={showRays}
            vectorLabel="Ход лучей"
            onToggleVectors={() => {
              labAudio.playClick();
              setShowRays((v) => !v);
            }}
            onReset={() => {
              setSetupRevision(n=>n+1);
              labAudio.playClick();
              setRecords([]);
              setObjectHeightCm(5);
              setShowRays(true);
              if (mode === 'labwork') {
                setObjectDistanceCm(36);
                setScreenDistanceCm(45);
              } else {
                setLensType('converging');
                setFocalLengthAbsCm(20);
                setObjectDistanceCm(30);
                setScreenDistanceCm(60);
              }
            }}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
            <div role="group" aria-label="Вид оптической скамьи" className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-semibold">
              <button type="button" aria-pressed={view === '3d'} onClick={() => setView('3d')} className={`rounded-md px-3 py-1.5 ${view === '3d' ? 'bg-slate-800 text-white' : 'text-slate-700'}`}>3D-стенд</button>
              <button type="button" aria-pressed={view === 'diagram'} onClick={() => setView('diagram')} className={`rounded-md px-3 py-1.5 ${view === 'diagram' ? 'bg-slate-800 text-white' : 'text-slate-700'}`}>Схема лучей</button>
            </div>
            {view === '3d' && <button type="button" onClick={() => setFlipped(v => !v)} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700">Сменить ракурс</button>}
          </div>
          <div className="min-h-[340px] flex-1 lg:min-h-[430px]">
            {view === '3d' ? <OpticsBench3D key={benchKey} params={params} showRays={showRays} hideFocalMarkers={mode === 'labwork'} flipped={flipped} onChangeObjectDist={setObjectDistanceCm} onChangeScreenDist={setScreenDistanceCm} />
              : <OpticsCanvas key={benchKey} params={params} showRays={showRays} hideFocalMarkers={mode === 'labwork'} onChangeObjectDist={setObjectDistanceCm} onChangeScreenDist={setScreenDistanceCm} />}
          </div>
          <p className="border-t border-slate-100 px-3 py-1.5 text-xs text-slate-600">{view === '3d' ? 'Пространственный вид установки; форма стекла иллюстрирует тип тонкой линзы. Для точного построения выберите схему лучей.' : 'Боковая схема: рейка показывает координаты относительно линзы (0 см); отдельный масштаб высот сохраняется при перемещениях.'} Предмет и экран перемещаются по скамье или ползунками. Пунктир — геометрическое продолжение луча.</p>
          {focus==='sharp'&&projection?.clipped&&<p role="status" className="border-t border-amber-100 bg-amber-50 px-3 py-2 text-xs text-amber-900">Изображение резкое, но не помещается на экран. Уменьшите высоту предмета, если нужно увидеть его полностью; расстояние b при этом не изменится.</p>}
          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Расстояние b</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {mode === 'labwork' ? (res.isFocusedOnScreen ? `${screenDistanceCm.toFixed(1)} см` : 'Не измерено') : res.imageDistanceCm === null ? '∞' : `${res.imageDistanceCm.toFixed(1)} см`}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Увеличение M</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {mode === 'labwork' ? '—' : res.magnification === null ? '—' : `${res.magnification.toFixed(2)}×`}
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
          <p className="mb-2 text-xs text-slate-500">Знак b: положительный для действительного, отрицательный для мнимого изображения. Только точки, записанные для выбранной линзы.</p>
          <LiveChartCanvas
            mode="scatter-line"
            points={records.map((r) => ({ x: r.dCm, y: r.bCm }))}
            showTheory={false}
            minY={Math.min(0, ...records.map((r) => r.bCm))}
            maxX={Math.max(150, ...records.map((r) => r.dCm))}
            maxY={Math.max(150, ...records.map((r) => r.bCm))}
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
                    aria-label="Фокус |F| (см)"
min={10}
                    max={50}
                    step={0.1}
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
                  aria-label="Фокус |F| (см)"
min={10}
                  max={50}
                  step={0.1}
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
                  aria-label="Предмет d (см)"
min={5}
                  max={150}
                  step={0.1}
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
                aria-label="Предмет d (см)"
min={5}
                max={150}
                step={0.1}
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
                  aria-label="Экран (см)"
min={10}
                  max={150}
                  step={0.1}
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
                aria-label="Экран (см)"
min={10}
                max={150}
                step={0.1}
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
                aria-label="Высота предмета h (см)"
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
                substituted: `1 / ${Number((res.focalLengthCm / 100).toFixed(3))}`,
                result: `${res.opticalPowerD.toFixed(2)} дптр`,
                accentClass: 'text-slate-800',
              },
            ]}
          />
        ) : (
          <LabWorkPanel automaticSteps={[objectDistanceCm>25||records.length>0,records.length>0,validDistinct>=3,false]} automaticAnswerStep
            goal="Экспериментально определить фокусное расстояние F неизвестной собирающей линзы по резкому изображению на экране."
            steps={[
              'Установите предмет на расстоянии d > 25 см от линзы.',
              'Двигайте экран до получения чёткого изображения («Экран (резко!)»). Запишите первый замер.',
              'Повторите замер для трёх разных d.',
              'Для каждого вычислите F = (d · b) / (d + b), найдите среднее и проверьте ответ.',
            ]}
            targetLabel="Фокусное расстояние линзы F"
            targetUnit="см"
            referenceValue={meanFocus??0}
            absoluteTolerance={.15}
            disabledReason={validDistinct < 3 ? `Для проверки нужны три измерения с разными d (${validDistinct}/3).` : undefined}
            hintText="Используйте отсчёты d и b из своей таблицы, найдите F каждого опыта и затем среднее. Проверяется расчёт по вашим показаниям."
          />
        )}

        {mode==='labwork'&&meanFocus!==null&&<div className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700"><strong>Качество наведения:</strong> допустимая зона резкости экрана составляет ±2,5 см или ±4% от расстояния изображения (большее из двух). {Math.abs(meanFocus-HIDDEN_LAB_F_CM)>HIDDEN_LAB_F_CM*.06?'Измерения приняты, но наведение у края зоны резкости может создать систематическое отклонение. Уточните экран.':'Средний результат согласуется с точностью модели.'} {spread!==null&&<> Разброс значений F (наибольшее минус наименьшее) — {spread.toFixed(2).replace('.',',')} см. Он показывает повторяемость, но не учитывает систематические ошибки.</>} Расчёт по своей таблице проверяется отдельно.</div>}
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
            <MeasurementTable labId="optics" mode={mode} recordCount={records.length} className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="py-1 pr-2">d, см</th>
                  <th className="py-1 pr-2">b, см</th>
                  {mode === "free" && <th className="py-1 pr-2">F, см</th>}
                  <th className="py-1 text-right">×</th>
                </tr>
              </thead>
              <tbody className="font-mono-tech divide-y divide-slate-100">
                {records.length === 0 ? (
                  <tr>
                    <td colSpan={mode === "free" ? 4 : 3} className="py-4 text-center font-sans text-slate-400">
                      Нажмите «В таблицу», чтобы зафиксировать замер
                    </td>
                  </tr>
                ) : (
                  records.map((r) => (
                    <tr data-measurement-row="true" data-measurement-id={r.id} key={r.id}>
                      <td className="py-1 pr-2">{r.dCm.toFixed(1)}</td>
                      <td className="py-1 pr-2 text-sky-700">{r.bCm.toFixed(1)}</td>
                      {mode === "free" && <td className="py-1 pr-2 font-semibold text-emerald-600">
                        {r.fCalcCm.toFixed(1)}
                      </td>}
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
