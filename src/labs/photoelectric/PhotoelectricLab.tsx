import { MeasurementTable } from '../../components/common/MeasurementTable';
import { useSavedLabState } from '../../utils/useSavedLabState';
import { photoelectric as draftSchemas } from '../../utils/generatedDraftSchemas';
import React, { useState } from 'react';
import { Activity, Plus, Sun, Trash2, X } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computePhotoelectric, observedStoppingVoltage } from '../../physics/photoelectric';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';
import { PhotoelectricCanvas } from './PhotoelectricCanvas';

import { migratePhotoRecords, photoSeriesSchema, photoSeriesKey, readPhotoSeriesKey, recordPhotoMeasurement, PHOTO_RECORD_LIMIT, type PhotoRecord, type PhotoSeriesRecord } from './observations';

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
  const [mode, setMode] = useSavedLabState<LabMode>('photoelectric','mode','free',draftSchemas.mode);
  const [freeWavelengthNm, setWavelengthNm] = useSavedLabState<number>('photoelectric','wavelengthNm',400,draftSchemas.wavelengthNm);
  const [wavelengthDraft, setWavelengthDraft] = useState<string | null>(null);
  const [workFunctionEv, setWorkFunctionEv] = useSavedLabState<number>('photoelectric','workFunctionEv',2.3,draftSchemas.workFunctionEv);
  const [freeIntensityPct, setIntensityPct] = useSavedLabState<number>('photoelectric','intensityPct',70,draftSchemas.intensityPct);
  const [voltageV, setVoltageV] = useSavedLabState<number>('photoelectric','voltageV',1.5,draftSchemas.voltageV);

  const [showVectors, setShowVectors] = useState<boolean>(true);
  const [timeScale, setTimeScale] = useState<number>(1);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [legacyRecords] = useSavedLabState<PhotoRecord[]>('photoelectric','records',[],draftSchemas.records);

  // These are prescribed apparatus settings for the guided task. They
  // cannot depend on separately restored/free-mode fields.
  const wavelengthNm=mode==='labwork'?360:freeWavelengthNm;
  const intensityPct=mode==='labwork'?80:freeIntensityPct;
  const effectiveWork = mode === 'labwork' ? HIDDEN_WORK_EV : workFunctionEv;
  const params = {
    wavelengthNm,
    workFunctionEv: effectiveWork,
    intensityPct,
    voltageV,
  };
  const res = computePhotoelectric(params);
  // A current-voltage characteristic is measured at fixed light and cathode settings.
  const measurementContext = photoSeriesKey(mode,wavelengthNm,effectiveWork,intensityPct);
  const [recordContext] = useSavedLabState('photoelectric','recordContext','',draftSchemas.recordContext);
  const [records,setRecords]=useSavedLabState<PhotoSeriesRecord[]>('photoelectric','seriesRecords',()=>migratePhotoRecords(mode,recordContext,legacyRecords),photoSeriesSchema);
  const activeRecords = records.filter(row=>row.series===measurementContext);
  const measuredStop=observedStoppingVoltage(activeRecords);
  const freeSeries=[...new Set(records.map(row=>row.series))].filter(key=>key.startsWith('free|')&&readPhotoSeriesKey(key)!==null);
  const capacityReached=records.length>=PHOTO_RECORD_LIMIT&&!activeRecords.some(row=>row.voltageV===voltageV);
  const clearCurrentSeries=()=>setRecords(prev=>prev.filter(row=>row.series!==measurementContext));

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    setMode('free');
    setWavelengthDraft(null);
    setWorkFunctionEv(2.3);
    setVoltageV(1.5);
    setIntensityPct(80);
    if (presetId === 'red-no') setWavelengthNm(650);
    else if (presetId === 'violet-yes') setWavelengthNm(400);
  };

  const handleAddRecord = (): void => {
    if(capacityReached)return;
    labAudio.playRecord();
    setRecords(prev=>recordPhotoMeasurement(prev,measurementContext,{lambdaNm:wavelengthNm,voltageV,currentMa:Number(res.currentMa.toFixed(2))}));
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            gradeLabel="11 класс • Квантовая физика"
            title="10. Внешний фотоэффект (уравнение Эйнштейна)"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              // Persist legacy migration under its original mode before switching.
              setRecords(prev=>[...prev]);
              setMode(m);
              setWavelengthDraft(null);
              if (m === 'labwork') setVoltageV(0);
            }}
            presets={mode==='free'?PHOTO_PRESETS:[]}
            onApplyPreset={handleApplyPreset}
            vectorLabel="Подписи"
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
              if(mode==='free'){
                setWavelengthNm(400);
                setWorkFunctionEv(2.3);
                setIntensityPct(70);
              }
              setVoltageV(mode==='labwork'?0:1.5);
              clearCurrentSeries();
              setWavelengthDraft(null);
            }}
          />

          <div className="min-h-[380px] flex-1 lg:min-h-[430px]">
            <PhotoelectricCanvas
              params={params}
              result={res}
              timeScale={timeScale}
              isPaused={isPaused}
              showLabels={showVectors}
            />
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Энергия фотона Eγ</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {res.photonEnergyEv.toFixed(2)} эВ
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Kmax электронов</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {mode === 'labwork' || !res.hasEmission ? '—' : `${res.maxKineticEv.toFixed(2)} эВ`}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Запирающее Uст</div>
              <div className="font-mono-tech text-sm font-bold text-red-600">
                {mode === 'labwork' || !res.hasEmission ? '—' : `${res.stoppingVoltageV.toFixed(2)} В`}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Фототок I</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {res.currentMa.toFixed(2)} мА
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-600" />
            <h3 className="text-xs font-bold tracking-wide text-slate-900">
              Вольт-амперная характеристика I(U) · модельная
            </h3>
          </div>
          <LiveChartCanvas
            mode="scatter-line" latestPoint={activeRecords[0] ? {x:activeRecords[0].voltageV,y:activeRecords[0].currentMa} : undefined}
            points={activeRecords.map((r) => ({ x: r.voltageV, y: r.currentMa })).sort((a,b) => a.x - b.x)}
            minX={-6}
            maxX={6}
            maxY={12}
            xLabel="U, В"
            yLabel="I, мА"
            connectPoints
          />
        </section>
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
                <input aria-label="Длина волны — число, нм" disabled={mode==='labwork'}
                  type="number"
                  min={200}
                  max={750}
                  step={1}
                  value={wavelengthDraft ?? wavelengthNm}
                  onChange={(e) => {
                    setWavelengthDraft(e.target.value);
                    const v = e.target.valueAsNumber;
                    if (Number.isInteger(v) && v >= 200 && v <= 750) setWavelengthNm(v);
                  }}
                  onBlur={() => {
                    if (wavelengthDraft?.trim() && Number.isFinite(Number(wavelengthDraft))) {
                      setWavelengthNm(Math.max(200, Math.min(750, Math.round(Number(wavelengthDraft)))));
                    }
                    setWavelengthDraft(null);
                  }}
                  onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                  className="font-mono-tech w-20 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-right font-bold text-sky-700"
                />
              </div>
              <input aria-label="Длина волны, нм" disabled={mode==='labwork'}
                type="range"
                min={200}
                max={750}
                step={1}
                value={wavelengthNm}
                onChange={(e) => {setWavelengthDraft(null);setWavelengthNm(Number(e.target.value));}}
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
                <input aria-label="Работа выхода, эВ"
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
              <input aria-label="Интенсивность света, %" disabled={mode==='labwork'}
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
              <input aria-label="Напряжение, В"
                type="range"
                min={-6.0}
                max={6.0}
                step={0.1}
                value={voltageV}
                onChange={(e) => setVoltageV(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-emerald-600"
              />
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
                label: '2. Уравнение Эйнштейна',
                symbolic: 'Kmax = Eγ − A при Eγ ≥ A',
                substituted: intensityPct === 0 ? 'Источник выключен' : res.photonEnergyEv < effectiveWork ? 'Eγ < A — электроны не выбиваются' : `${res.photonEnergyEv.toFixed(3)} − ${effectiveWork.toFixed(2)}`,
                result: res.hasEmission ? `${res.maxKineticEv.toFixed(2)} эВ` : '—',
                accentClass: 'text-emerald-600',
              },
            ]}
          />
        ) : (
          <LabWorkPanel automaticSteps={[activeRecords.length>0,measuredStop!==null,false]} automaticAnswerStep
            goal="Определить работу выхода A неизвестного катода, находя запирающее напряжение Uст."
            steps={[
              'При λ=360 нм и включённом источнике уменьшайте U от нуля. Записывайте U и I в таблицу около границы тока.',
              'Найдите два соседних значения U с шагом 0,1 В: при одном ток ещё есть, при другом впервые равен 0.00 мА. Оцените |Uст| между ними.',
              'Вычислите энергию фотона Eγ = 1239.8 / λ (в эВ), затем A = Eγ − e·|Uст|. Проверьте результат.',
            ]}
            targetLabel="Работа выхода катода A"
            targetUnit="эВ"
            referenceValue={measuredStop===null?0:res.photonEnergyEv-measuredStop}
            absoluteTolerance={.07}
            disabledReason={measuredStop===null ? "Сначала запишите два соседних замера по обе стороны границы запирания (шаг 0,1 В)." : undefined}
            hintText="Найдите середину двух соседних напряжений в таблице: это |Uст|. Тогда A = Eγ − |Uст| в эВ."
          />
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Таблица замеров</h3>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={handleAddRecord}
                disabled={capacityReached}
                className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                В таблицу
              </button>
              {activeRecords.length > 0 && (
                <button
                  aria-label="Очистить таблицу"
                  type="button"
                  onClick={() => {
                    labAudio.playClick();
                    clearCurrentSeries();
                  }}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
          <p className="mb-2 text-xs text-slate-600">Замеры относятся к текущим λ, материалу катода и интенсивности. При изменении условий прежние серии сохраняются.</p>
          {mode==='free'&&freeSeries.length>0&&<label className="mb-3 flex flex-col gap-1 text-xs font-semibold text-slate-700">
            Ранее записанные серии
            <select aria-label="Ранее записанные серии фотоэффекта" value={freeSeries.includes(measurementContext)?measurementContext:''} onChange={event=>{
              const selected=readPhotoSeriesKey(event.target.value);
              if(!selected)return;
              setWavelengthDraft(null);setWavelengthNm(selected.wavelengthNm);setWorkFunctionEv(selected.workFunctionEv);setIntensityPct(selected.intensityPct);
            }} className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-normal">
              {!freeSeries.includes(measurementContext)&&<option value="">Новая серия</option>}
              {freeSeries.map(key=>{const p=readPhotoSeriesKey(key)!;return <option value={key} key={key}>λ={p.wavelengthNm} нм · A={p.workFunctionEv.toFixed(2)} эВ · {p.intensityPct}%</option>;})}
            </select>
          </label>}
          {capacityReached&&<p className="mb-2 text-xs text-amber-800">Журнал заполнен. Скачайте нужную серию в CSV и удалите лишние записи, чтобы продолжить.</p>}
          <div className="overflow-x-auto">
            <MeasurementTable labId="photoelectric" mode={mode} recordCount={activeRecords.length} contextLabel={mode==='free'?`Интенсивность: ${intensityPct}%; работа выхода катода A = ${effectiveWork.toFixed(2)} эВ`:`Интенсивность: ${intensityPct}%; работа выхода катода неизвестна`} className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="py-1 pr-2">λ, нм</th>
                  <th className="py-1 pr-2">U, В</th>
                  <th className="py-1 pr-2">I, мА</th>
                  <th className="py-1 text-right">×</th>
                </tr>
              </thead>
              <tbody className="font-mono-tech divide-y divide-slate-100">
                {activeRecords.map((r) => (
                  <tr data-measurement-row="true" data-measurement-id={r.id} key={r.id}>
                    <td className="py-1 pr-2">{r.lambdaNm}</td>
                    <td className="py-1 pr-2 text-sky-700">{r.voltageV.toFixed(2)}</td>
                    <td className="py-1 pr-2 font-semibold text-red-600">{r.currentMa.toFixed(2)}</td>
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
                ))}
              </tbody>
            </MeasurementTable>
          </div>
        </div>
      </aside>
    </div>
  );
};
