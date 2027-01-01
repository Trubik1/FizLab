import { InstrumentNumber } from '../classical/InstrumentNumber';
import type { DraftSchema } from '../../utils/savedLabStorage';
import { MeasurementTable } from '../../components/common/MeasurementTable';
import { useSavedLabState } from '../../utils/useSavedLabState';
import { gasLaws as draftSchemas } from '../../utils/generatedDraftSchemas';
import React, { useLayoutEffect, useState } from 'react';
import { Activity, Flame, Plus, Trash2, X } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computeGasState, gasProcessCurve, GAS_TEMPERATURE_RANGE, GAS_VOLUME_RANGE, gasSeriesKey, readGasSeriesKey, type GasProcess, R_GAS } from '../../physics/gasLaws';
import { gasMeasuredConstant, instrumentReading, MEASUREMENT_JOURNAL_LIMIT } from '../../physics/electrothermoMeasurements';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';
import { GasLawsCanvas } from './GasLawsCanvas';

interface GasRecord {
  id: number;
  pKpa: number;
  vL: number;
  tK: number;
  pvJ: number;
  series?: string;
}

// Older drafts only stored one series and cleared it on every change of
// fixed parameters. Preserve those rows by associating them with that
// saved context when a version with multiple series first opens the draft.
const recordSchema:DraftSchema={ array:{object:{...draftSchemas.records.array.object,series:'string'},optional:['series']} };
const sessionSchema:DraftSchema={
  object:{
    free:{object:{...draftSchemas.sessions.object.free.object,records:recordSchema}},
    labwork:{object:{...draftSchemas.sessions.object.labwork.object,records:recordSchema}},
  },optional:['free','labwork'],
};
const GAS_PRESETS: LabPreset[] = [
  {
    id: 'boyle',
    label: 'Изотерма (V: 1 → 0.5 л)',
    description: 'ν=0.04 моль, T=300 K: сжатие вдвое удваивает давление (99.8 → 199.5 кПа)',
  },
  {
    id: 'charles',
    label: 'Изобара (T: 300 → 450 K)',
    description: 'p=100 кПа, нагрев с 300 до 450 K увеличивает объём в 1.5 раза',
  },
];

export const GasLawsLab: React.FC = () => {
  const [mode, setMode] = useSavedLabState<LabMode>('gas-laws','mode','free',draftSchemas.mode);
  const [process, setProcess] = useSavedLabState<GasProcess>('gas-laws','process','isothermal',draftSchemas.process);
  const [moles, setMoles] = useSavedLabState<number>('gas-laws','moles',0.04,draftSchemas.moles);
  const [volumeL, setVolumeL] = useSavedLabState<number>('gas-laws','volumeL',1.0,draftSchemas.volumeL);
  const [temperatureK, setTemperatureK] = useSavedLabState<number>('gas-laws','temperatureK',300,draftSchemas.temperatureK);
  const [fixedPressureKpa, setFixedPressureKpa] = useSavedLabState<number>('gas-laws','fixedPressureKpa',100,draftSchemas.fixedPressureKpa);

  const [showVectors, setShowVectors] = useState<boolean>(true);
  const [timeScale, setTimeScale] = useState<number>(1);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [dragRevision,setDragRevision]=useState(0);
  const [allRecords, setAllRecords] = useSavedLabState<GasRecord[]>('gas-laws','records',[],recordSchema);
  const [sessions,setSessions]=useSavedLabState<Partial<Record<LabMode,{process:GasProcess;moles:number;volumeL:number;temperatureK:number;fixedPressureKpa:number;records:GasRecord[]}>>>('gas-laws','sessions',{},sessionSchema);

  const inLabWork = mode === 'labwork';
  const gasParams = {
    process,
    moles,
    volumeL,
    temperatureK,
    fixedPressureKpa,
  };
  const metrics = computeGasState(gasParams);
  const series = gasSeriesKey(gasParams);
  // Preserve stable row IDs while migrating old drafts and restoring sessions.
  useLayoutEffect(()=>{
    if(allRecords.some(r=>r.series===undefined)){
      setAllRecords(prev=>prev.map(r=>r.series===undefined?{...r,series}:r));
    }
  },[allRecords,series,setAllRecords]);
  const records=allRecords.filter(r=>r.series===series||r.series===undefined);
  const hiddenCount=allRecords.length-records.length;
  const savedSeries=new Map<string,number>();
  for(const row of allRecords)if(row.series&&row.series!==series&&readGasSeriesKey(row.series)){
    savedSeries.set(row.series,(savedSeries.get(row.series)??0)+1);
  }
  function openSeries(key:string){
    const selected=readGasSeriesKey(key);
    if(inLabWork||!selected)return;
    setProcess(selected.process);
    setMoles(selected.moles);
    if(selected.process==='isothermal')setTemperatureK(selected.fixed);
    else if(selected.process==='isobaric')setFixedPressureKpa(selected.fixed);
    else setVolumeL(selected.fixed);
  }

  const clearSeries=()=>setAllRecords(prev=>prev.filter(r=>r.series!==undefined&&r.series!==series));


  const contextLabel = process === 'isothermal'
    ? `Изотерма (T = const); ν = ${moles} моль; T = ${temperatureK} K`
    : process === 'isobaric'
      ? `Изобара (p = const); ν = ${moles} моль; p = ${fixedPressureKpa} кПа`
      : `Изохора (V = const); ν = ${moles} моль; V = ${volumeL} л`;
  const isobaric = process === 'isobaric';
  const volumeScaleL = isobaric ? Math.max(metrics.volumeL, moles * R_GAS * GAS_TEMPERATURE_RANGE.max / fixedPressureKpa) : GAS_VOLUME_RANGE.max;
  const maxX = Math.max(0.25, Math.ceil(Math.max(metrics.volumeL, ...records.map(r => r.vL)) * 2) / 2);
  const maxY = Math.max(20, Math.ceil(Math.max(metrics.pressureKpa, ...records.map(r => r.pKpa)) / 20) * 20);
  const targets = [0.5, 1, 1.5, 2];
  const matchedTargets = targets.filter(v => records.some(r => Math.abs(r.vL - v) < 0.001)).length;
  const measuredReference=gasMeasuredConstant(records);
  const validMeasurement=process==='isothermal'&&temperatureK===300&&moles===.04&&targets.some(v=>Math.abs(metrics.volumeL-v)<.001);
  const theoryPoints = inLabWork ? undefined : gasProcessCurve(gasParams);
  const blockedReason = inLabWork && (process!=='isothermal'||temperatureK!==300||moles!==.04) ? 'Восстановите условия работы кнопкой «Сбросить»: T = 300 K, ν = 0,04 моль.' : inLabWork && measuredReference===null
    ? `Снимите не менее трёх разных пар для V = 0,5; 1; 1,5; 2 л (${matchedTargets} из 3).`
    : undefined;

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    setDragRevision(v=>v+1);
    if (presetId === 'boyle') {
      setProcess('isothermal');
      setMoles(0.04);
      setTemperatureK(300);
      setVolumeL(0.5);
    } else if (presetId === 'charles') {
      setProcess('isobaric');
      setMoles(0.04);
      setFixedPressureKpa(100);
      setTemperatureK(450);
    }
  };

  const journalFull=allRecords.length>=MEASUREMENT_JOURNAL_LIMIT;
  const handleAddRecord = (): void => {
    if(journalFull||(inLabWork&&!validMeasurement))return;
    labAudio.playRecord();
    const pKpa=instrumentReading(metrics.pressureKpa,1);
    const vL=instrumentReading(metrics.volumeL,2);
    const tK=instrumentReading(metrics.temperatureK,0);
    setAllRecords(prev=>{
      // Re-recording an identical instrument reading must not invalidate an
      // actual-school reading already associated with its stable row ID.
      if(prev.length>=MEASUREMENT_JOURNAL_LIMIT||prev.some(r=>(r.series===series||r.series===undefined)&&r.pKpa===pKpa&&r.vL===vL&&r.tK===tK))return prev;
      return [{id:Math.max(Date.now(),...prev.map(r=>r.id+1)),series,pKpa,vL,tK,pvJ:pKpa*vL},...prev];
    });
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Cylinder Canvas + p(V) Chart */}
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            gradeLabel="10 класс • МКТ"
            title="10. Изопроцессы идеального газа (pV = νRT)"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              if (m === mode) return;
              setSessions(prev=>({...prev,[mode]:{process,moles,volumeL,temperatureK,fixedPressureKpa,records:allRecords}}));
              const next=sessions[m]??{process:'isothermal' as const,moles:.04,volumeL:1,temperatureK:300,fixedPressureKpa:100,records:[]};
              setMode(m);setProcess(next.process);setMoles(next.moles);setVolumeL(next.volumeL);setTemperatureK(next.temperatureK);setFixedPressureKpa(next.fixedPressureKpa);setAllRecords(next.records);
            }}
            presets={inLabWork ? [] : GAS_PRESETS}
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
              setDragRevision(v=>v+1);
              setProcess('isothermal');
              setFixedPressureKpa(100);
              clearSeries();
              setMoles(0.04);
              setVolumeL(1.0);
              setTemperatureK(300);
              setIsPaused(false);
            }}
          />

          <div className="min-h-[380px] flex-1 lg:min-h-[430px]">
            <GasLawsCanvas interactionKey={mode+':'+series+':'+dragRevision} metrics={metrics} timeScale={timeScale} isPaused={isPaused} showVectors={showVectors} volumeScaleL={volumeScaleL} onChangeVolume={process==='isothermal'?setVolumeL:undefined} />
          </div>
          {process==='isothermal'&&<p id="piston-drag-tip" className="border-t border-slate-100 px-3 py-1.5 text-xs text-slate-600">Потяните поршень за синюю метку или задайте объём её клавишами-стрелками: температура останется постоянной.</p>}

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Давление p</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {metrics.pressureKpa.toFixed(1)} кПа
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Объём V</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {metrics.volumeL.toFixed(2)} л
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Температура T</div>
              <div className="font-mono-tech text-sm font-bold text-red-600">
                {metrics.temperatureK.toFixed(0)} K
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Произведение p·V</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {inLabWork ? 'Вычислите' : `${metrics.pvProductJ.toFixed(1)} Дж`}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-600" />
            <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
              Диаграмма p(V) по вашим замерам
            </h3>
          </div>
          <p className="mb-2 text-xs text-slate-600">Красные точки — замеры одной серии. При изменении постоянной величины открывается другая серия; прежние замеры сохраняются.</p>
          <LiveChartCanvas
            mode="scatter-line"
            points={records.map((r) => ({ x: r.vL, y: r.pKpa }))}
            slope={0}
            maxX={inLabWork ? maxX : undefined}
            maxY={inLabWork ? maxY : undefined}
            theoryPoints={theoryPoints}
            xLabel="V, л"
            yLabel="p, кПа"
          />
        </section>
      </div>

      {/* Right: Controls, Formulas / LabWork, Table */}
      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center gap-2">
            <Flame className="h-4 w-4 text-sky-600" />
            <h3 className="text-sm font-bold text-slate-900">Выбор изопроцесса</h3>
          </div>

          <div className="mb-3 grid grid-cols-3 gap-1.5 text-[11px] font-semibold">
            {(
              [
                { id: 'isothermal', label: 'T = const' },
                { id: 'isobaric', label: 'p = const' },
                { id: 'isochoric', label: 'V = const' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={inLabWork && item.id !== 'isothermal'}
                onClick={() => {
                  labAudio.playClick();
                  setProcess(item.id);
                }}
                className={`rounded-lg border py-1.5 transition disabled:cursor-not-allowed disabled:opacity-40 ${
                  process === item.id
                    ? 'border-sky-600 bg-sky-50 text-sky-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <p className="mb-3 text-xs text-slate-600">
            {inLabWork ? 'В этой работе T = 300 K и ν = 0,04 моль зафиксированы. Меняйте объём и записывайте давление.'
              : process === 'isothermal' ? 'Изменяйте объём. T и ν задают постоянные параметры серии.'
                : isobaric ? 'Изменяйте температуру. p и ν задают постоянные параметры серии.'
                  : 'Изменяйте температуру. V и ν задают постоянные параметры серии.'}
          </p>
          <div className="space-y-3 text-xs">
            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">Количество ν (моль)</span>
                <span className="font-mono-tech font-bold text-slate-800">{moles.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.01}
                max={0.08}
                step={0.01}
                value={moles}
                aria-label="Количество вещества, моль"
                disabled={inLabWork}
                onChange={(e) => setMoles(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-sky-600"
              />
            </div>

            {process !== 'isobaric' && (
              <div>
                <div className="mb-1 flex justify-between">
                  <span className="font-semibold text-slate-700">Объём V (л)</span>
                  <InstrumentNumber value={volumeL} {...GAS_VOLUME_RANGE} label="Объём, литры (число)" onCommit={setVolumeL} />
                </div>
                <input
                  type="range"
                  min={GAS_VOLUME_RANGE.min}
                  max={GAS_VOLUME_RANGE.max}
                  step={GAS_VOLUME_RANGE.step}
                  value={volumeL}
                  aria-label="Объём, литры"
                  onChange={(e) => setVolumeL(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-emerald-600"
                />
              </div>
            )}

            {process === 'isobaric' && (
              <div>
                <div className="mb-1 flex justify-between">
                  <span className="font-semibold text-slate-700">Давление p (кПа)</span>
                  <span className="font-mono-tech font-bold text-sky-700">
                    {fixedPressureKpa} кПа
                  </span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={250}
                  step={10}
                  value={fixedPressureKpa}
                  aria-label="Давление, килопаскали"
                  onChange={(e) => setFixedPressureKpa(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-sky-600"
                />
              </div>
            )}

            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">Температура T (K)</span>
                <InstrumentNumber value={temperatureK} {...GAS_TEMPERATURE_RANGE} label="Температура, кельвины (число)" disabled={inLabWork} onCommit={setTemperatureK} />
              </div>
              <input
                type="range"
                min={GAS_TEMPERATURE_RANGE.min}
                max={GAS_TEMPERATURE_RANGE.max}
                step={GAS_TEMPERATURE_RANGE.step}
                aria-label="Температура, кельвины"
                disabled={inLabWork}
                value={temperatureK}
                onChange={(e) => setTemperatureK(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-red-600"
              />
            </div>
          </div>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Менделеев–Клапейрон',
                symbolic: 'p · V = ν · R · T',
                substituted: `${moles.toFixed(2)} · ${R_GAS.toFixed(2)} · ${temperatureK}`,
                result: `${(moles * R_GAS * temperatureK).toFixed(1)} Дж`,
                accentClass: 'text-sky-700',
              },
              {
                label: '2. Давление газа',
                symbolic: 'p = (ν · R · T) / V',
                substituted: `${(moles * R_GAS * temperatureK).toFixed(1)} / ${metrics.volumeL.toFixed(2)}`,
                result: `${metrics.pressureKpa.toFixed(1)} кПа`,
                accentClass: 'text-emerald-600',
              },
            ]}
          />
        ) : (
          <LabWorkPanel automaticSteps={[process==='isothermal'&&temperatureK===300&&moles===.04,measuredReference!==null,false]} automaticAnswerStep
            goal="Проверить закон Бойля–Мариотта: постоянство произведения p·V при изотермическом сжатии (T = const)."
            steps={[
              'Установите процесс T = const (300 K) и ν = 0.04 моль.',
              'Снимите 3–4 пары (V, p) для объёмов 0.5, 1.0, 1.5, 2.0 л в таблицу.',
              'Вычислите константу C = p · V (в кПа·л = Дж) и проверьте ответ.',
            ]}
            targetLabel="Константа изотермы p·V"
            targetUnit="Дж"
            referenceValue={measuredReference ?? 0}
            disabledReason={blockedReason}
            tolerancePercent={2}
            hintText="Умножьте давление в кПа на объём в литрах (1 кПа · 1 л = 1 Дж) для каждого замера. Найдите среднее значение."
          />
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Таблица замеров</h3>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={handleAddRecord}
                disabled={journalFull||(inLabWork&&!validMeasurement)}
                title={inLabWork&&!validMeasurement?'Установите объём 0,5; 1; 1,5 или 2 л.':undefined}
                className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:bg-slate-200 disabled:text-slate-600"
              >
                <Plus className="h-3.5 w-3.5" />
                В таблицу
              </button>
              {records.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    labAudio.playClick();
                    clearSeries();
                  }}
                  aria-label="Очистить текущую серию"
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {journalFull&&<p role="status" className="mb-2 text-xs text-slate-700">Журнал заполнен ({MEASUREMENT_JOURNAL_LIMIT} замеров). Удалите ненужную запись в текущей или другой серии измерений, чтобы добавить новую.</p>}
          {inLabWork&&!validMeasurement&&<p className="mb-2 text-xs text-slate-600">Для записи выберите объём 0,5; 1; 1,5 или 2 л.</p>}
          <div className="overflow-x-auto">
            {hiddenCount>0&&<div className="mb-2 space-y-1 text-xs text-slate-600">
              <p>В других сериях сохранено замеров: {hiddenCount}.</p>
              {!inLabWork&&savedSeries.size>0&&<select aria-label="Сохранённые серии" value="" onChange={e=>openSeries(e.target.value)}
                className="w-full rounded border border-slate-300 bg-white p-2 text-slate-800">
                <option value="">Открыть другую серию…</option>
                {[...savedSeries].map(([key,count])=>{
                  const saved=readGasSeriesKey(key)!;
                  const fixed=saved.process==='isothermal'?`T = ${saved.fixed} K`:saved.process==='isobaric'?`p = ${saved.fixed} кПа`:`V = ${saved.fixed} л`;
                  return <option key={key} value={key}>{fixed}; ν = {saved.moles} моль ({count})</option>;
                })}
              </select>}
            </div>}
            <MeasurementTable labId="gas-laws" mode={mode} recordCount={records.length} contextLabel={contextLabel} data-report-gas-process={process} className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="py-1 pr-2">V, л</th>
                  <th className="py-1 pr-2">p, кПа</th>
                  <th className="py-1 pr-2">T, K</th>
                  <th className="py-1 pr-2" title="По записанным отсчётам p и V">pV, Дж</th>
                  <th className="py-1 text-right">×</th>
                </tr>
              </thead>
              <tbody className="font-mono-tech divide-y divide-slate-100">
                {records.map((r) => (
                  <tr data-measurement-row="true" data-measurement-id={r.id} key={r.id}>
                    <td className="py-1 pr-2">{r.vL.toFixed(2)}</td>
                    <td className="py-1 pr-2 text-sky-700">{r.pKpa.toFixed(1)}</td>
                    <td className="py-1 pr-2 text-red-600">{r.tK.toFixed(0)}</td>
                    <td className="py-1 pr-2 font-semibold text-emerald-600">{inLabWork ? '—' : (r.pKpa*r.vL).toFixed(1)}</td>
                    <td className="py-1 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          labAudio.playClick();
                          setAllRecords((prev) => prev.filter((item) => item.id !== r.id));
                        }}
                        aria-label="Удалить замер"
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
