import { InstrumentNumber } from '../classical/InstrumentNumber';
import { MeasurementTable } from '../../components/common/MeasurementTable';
import { useSavedLabState } from '../../utils/useSavedLabState';
import { pendulum as draftSchemas } from '../../utils/generatedDraftSchemas';
import React, { useCallback, useRef, useState } from 'react';
import { emptyMeasurement, measuredPeriod, registerCrossing, startMeasurement, stopMeasurement, tickMeasurement, TARGET_CYCLES, type PendulumRecord, type PendulumMeasurement, type PendulumSetup, MAX_RELEASE_ANGLE_DEG, releaseAmplitudeDeg, knownPendulumAmplitude, validMeasurementSetup, samePendulumSetup, recordMatchesPendulumSetup, guidedPendulumReference } from '../../physics/pendulumMeasurement';
import { Activity, Play, Plus, RotateCcw, Square, Timer, Trash2, X } from 'lucide-react';
import { completeLabPeriod } from '../../physics/pendulumMeasurement';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import type { PendulumParams } from '../../physics/pendulum';
import { labAudio } from '../../utils/sound';
import type { DraftSchema } from '../../utils/savedLabStorage';
import type { LabMode, LabPreset } from '../types';
import { PendulumCanvas, type PendulumTelemetry } from './PendulumCanvas';

const PENDULUM_PRESETS: LabPreset[] = [
  {
    id: 'short',
    label: 'Короткий маятник (0.5 м)',
    description: 'Быстрые колебания при l = 0.50 м',
  },
  {
    id: 'long',
    label: 'Длинный маятник (1.4 м)',
    description: 'Медленные колебания при l = 1.40 м',
  },
  {
    id: 'mass-test',
    label: 'Удвоить массу (T не меняется!)',
    description: 'Доказательство независимости периода от массы груза',
  },
];

// New rows retain amplitude; older rows remain readable but their unknown angle
// is not guessed from a current control setting or an observed period.
const pendulumRecordsSchema:DraftSchema={array:{object:{
  id:'number',lengthM:'number',massGrams:'number',cycles:'number',elapsedS:'number',measuredPeriodS:'number',
  initialAngleDeg:{number:[0,MAX_RELEASE_ANGLE_DEG]}
},optional:['initialAngleDeg']}};

export const PendulumLab: React.FC = () => {
  const [mode, setMode] = useSavedLabState<LabMode>('pendulum','mode','free',draftSchemas.mode);
  const [lengthM, setLengthM] = useSavedLabState<number>('pendulum','lengthM',0.8,draftSchemas.lengthM);
  const [massGrams, setMassGrams] = useSavedLabState<number>('pendulum','massGrams',200,draftSchemas.massGrams);
  const [initialAngleDeg, setInitialAngleDeg] = useSavedLabState<number>('pendulum','initialAngleDeg',15,{number:[0,MAX_RELEASE_ANGLE_DEG]});
  const [showVectors, setShowVectors] = useState<boolean>(true);
  const [timeScale, setTimeScale] = useState<number>(1);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [resetSignal, setResetSignal] = useState<number>(0);
  const [chartView, setChartView] = useState<'angle' | 'energy'>('angle');

  const [measurement, setMeasurement] = useState(emptyMeasurement);
  const [recordedRun,setRecordedRun]=useState<PendulumMeasurement|null>(null);
  const alreadyRecorded=recordedRun===measurement;
  const [measurementSetup,setMeasurementSetup]=useState<PendulumSetup|null>(null);
  const setup={lengthM,massGrams,initialAngleDeg};
  const setupValid=validMeasurementSetup(setup,mode==='labwork');
  const matchingRun=measurementSetup!==null&&samePendulumSetup(measurementSetup,setup);
  // React retries this render before committing it. A storage event changing
  // the setup invalidates the run immediately, even when it came from another tab.
  if(measurementSetup&&!matchingRun){setMeasurement(emptyMeasurement());setMeasurementSetup(null);}
  const stopwatchRunning = measurement.phase === 'waiting' || measurement.phase === 'running';
  const stopwatchS = measurement.elapsedS;
  const cycleCount = measurement.cycles;
  const measuredT = !matchingRun||!setupValid?null:mode==='labwork'?completeLabPeriod(measurement):measuredPeriod(measurement);

  const params: PendulumParams = {
    lengthM,
    massKg: massGrams / 1000,
    damping: 0.004,
  };

  const [telemetry, setTelemetry] = useState<PendulumTelemetry>({
    metrics: {
      angleDeg: initialAngleDeg,
      periodTheoreticalS: 2 * Math.PI * Math.sqrt(lengthM / 9.81),
      frequencyHz: 1 / (2 * Math.PI * Math.sqrt(lengthM / 9.81)),
      potentialEnergyJ: 0,
      kineticEnergyJ: 0,
      totalEnergyJ: 0.05,
      maxSpeedMs: 0,
    },
    simTimeS: 0,
  });

  const [samples, setSamples] = useState<{ angle: number; time: number }[]>([]);
  const lastSampleTime = useRef(-1);
  const [freeRecords, setFreeRecords] = useSavedLabState<PendulumRecord[]>('pendulum','records',[],pendulumRecordsSchema);
  const [labRecords, setLabRecords] = useSavedLabState<PendulumRecord[]>('pendulum','labRecords',[],pendulumRecordsSchema);
  const journal = mode==='labwork'?labRecords:freeRecords;
  const setRecords = mode==='labwork'?setLabRecords:setFreeRecords;
  const records = journal.filter(r=>knownPendulumAmplitude(r)&&(mode!=='labwork'||recordMatchesPendulumSetup(r,setup)));
  const archive = journal.filter(r=>!knownPendulumAmplitude(r));
  const otherSeries = mode==='labwork'?journal.filter(r=>knownPendulumAmplitude(r)&&!recordMatchesPendulumSetup(r,setup)):[];
  const workPeriod=guidedPendulumReference(labRecords,setup);
  const clearCurrentRecords=()=>setRecords(prev=>prev.filter(r=>!knownPendulumAmplitude(r)||(mode==='labwork'&&!recordMatchesPendulumSetup(r,setup))));

  const resetMeasurement = useCallback(() => {
    setMeasurement(emptyMeasurement());
    setMeasurementSetup(null);
  }, []);

  const handleTelemetry = useCallback((data: PendulumTelemetry, angleSample: number) => {
    setTelemetry(data);
    const previousTime = lastSampleTime.current;
    if (data.simTimeS !== previousTime) {
      lastSampleTime.current = data.simTimeS;
      // Pausing must freeze the curve, not append an artificial horizontal line.
      setSamples((prev) => data.simTimeS < previousTime ? [{ angle: angleSample, time: data.simTimeS }] : [...prev.slice(-119), { angle: angleSample, time: data.simTimeS }]);
    }
    setMeasurement((current) => tickMeasurement(current, data.simTimeS));
  }, [setTelemetry, setSamples, setMeasurement]);

  const handleCycleComplete = useCallback((crossingS: number) => {
    setMeasurement((current) => registerCrossing(current, crossingS));
  }, []);

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    setIsPaused(false);
    resetMeasurement();
    setSamples([]);
    if (presetId === 'short') {
      setLengthM(0.5);
      setInitialAngleDeg(15);
      setResetSignal((n) => n + 1);
    } else if (presetId === 'long') {
      setLengthM(1.4);
      setInitialAngleDeg(15);
      setResetSignal((n) => n + 1);
    } else if (presetId === 'mass-test') {
      setMassGrams((m) => (m >= 600 ? 150 : m * 2));
    }
  };

  const handleAddRecord = (): void => {
    if (measuredT === null || !measurementSetup || alreadyRecorded) return;
    setRecordedRun(measurement);
    labAudio.playRecord();
    setRecords((prev) => [
      {
        id: Date.now(),
        ...measurementSetup,
        cycles: cycleCount,
        elapsedS: Number(measurement.completeElapsedS.toFixed(3)),
        measuredPeriodS: Number(measurement.completeElapsedS.toFixed(3))/cycleCount,
      },
      ...prev.filter(r=>knownPendulumAmplitude(r)).slice(0, 49),
      ...prev.filter(r=>!knownPendulumAmplitude(r)),
    ]);
  };

  const m = telemetry.metrics;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Canvas + Charts */}
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            gradeLabel="9 класс • Колебания"
            title="3. Колебания нитяного (математического) маятника"
            mode={mode}
            onChangeMode={(newMode) => {
              labAudio.playClick();
              if(newMode===mode)return;
              setMode(newMode);resetMeasurement();
            }}
            presets={PENDULUM_PRESETS}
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
              resetMeasurement();
              if(mode==='labwork')clearCurrentRecords();
              setSamples([]);
              setResetSignal((n) => n + 1);
            }}
          />

          <p id="pendulum-drag-help" className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-xs text-slate-600">Потяните груз или задайте угол ползунком. На клавиатуре Enter на грузе отпускает его с заданного угла.</p>
          <div className="min-h-[380px] flex-1 lg:min-h-[430px]">
            <PendulumCanvas
              params={params}
              initialAngleDeg={initialAngleDeg}
              timeScale={timeScale}
              isPaused={isPaused}
              showVectors={showVectors}
              resetSignal={resetSignal}
              onTelemetry={handleTelemetry}
              onCycleComplete={handleCycleComplete}
              onDisturbance={resetMeasurement}
              onReleaseAmplitude={angleRad=>{setInitialAngleDeg(releaseAmplitudeDeg(angleRad));resetMeasurement();setSamples([]);}}
            />
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Угол α(t)</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {m.angleDeg.toFixed(1)}°
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Период малых углов T₀</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {m.periodTheoreticalS.toFixed(2)} с
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Частота малых углов ν₀</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {m.frequencyHz.toFixed(2)} Гц
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Колебаний N</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">{cycleCount}</div>
            </div>
          </div>
        </section>

        {/* Live Angle Waveform / Energy Conservation Bars */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-sky-600" />
              <h3 className="text-xs font-bold tracking-wide text-slate-800">
                {chartView === 'angle'
                  ? 'График угла отклонения α(t), °'
                  : 'Превращение энергии Eп ↔ Eк'}
              </h3>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setChartView('angle')}
                className={`rounded-md px-2.5 py-0.5 ${
                  chartView === 'angle' ? 'bg-sky-600 text-white' : 'text-slate-600'
                }`}
              >
                Угол α(t)
              </button>
              <button
                type="button"
                onClick={() => setChartView('energy')}
                className={`rounded-md px-2.5 py-0.5 ${
                  chartView === 'energy' ? 'bg-sky-600 text-white' : 'text-slate-600'
                }`}
              >
                Энергия Eп ↔ Eк
              </button>
            </div>
          </div>

          {chartView === 'angle' ? (
            <LiveChartCanvas
              mode="waveform"
              samples={samples.map(p => p.angle)}
              {...{ times: samples.map(p => p.time), xLabel: "Модельное время, с" }}
              referenceLine={0}
              minVal={-Math.max(20, initialAngleDeg + 5, ...samples.map(p => Math.abs(p.angle)))}
              maxVal={Math.max(20, initialAngleDeg + 5, ...samples.map(p => Math.abs(p.angle)))}
              unitLabel="°"
            />
          ) : (
            <LiveChartCanvas
              mode="energy-bars"
              potentialJ={m.potentialEnergyJ}
              kineticJ={m.kineticEnergyJ}
              totalJ={m.totalEnergyJ}
            />
          )}
        </section>
      </div>

      {/* Right: Stopwatch, Controls, Formulas/LabWork, Table */}
      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        {/* Built-in Interactive Stopwatch */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Timer className="h-4 w-4 text-sky-600" />
              <h3 className="text-sm font-bold text-slate-900">Секундомер и счётчик N</h3>
            </div>
            <span className="font-mono-tech rounded bg-sky-50 px-2 py-0.5 text-xs font-bold text-sky-700 tabular-nums">
              N = {cycleCount}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5">
            <div className="font-mono-tech text-xl font-bold text-slate-900 tabular-nums">
              {stopwatchS.toFixed(2)} <span className="text-xs font-normal text-slate-500">с</span>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  labAudio.playClick();
                  if(stopwatchRunning){setMeasurement(stopMeasurement);return;}
                  if(!setupValid)return;
                  // Re-release from the selected (or dragged) amplitude so a
                  // measurement cannot silently start from a much damped swing.
                  setMeasurementSetup(setup);setMeasurement(startMeasurement());
                  setResetSignal(n=>n+1);setSamples([]);setIsPaused(false);
                }}
                disabled={!stopwatchRunning&&!setupValid}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition disabled:opacity-50 disabled:cursor-not-allowed ${
                  stopwatchRunning
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {stopwatchRunning ? (
                  <>
                    <Square className="h-3 w-3" /> Стоп
                  </>
                ) : (
                  <>
                    <Play className="h-3 w-3" /> Старт
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  labAudio.playClick();
                  resetMeasurement();
                }}
                title="Обнулить секундомер"
                aria-label="Обнулить секундомер"
                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-600">Старт заново отпускает груз с выбранной начальной амплитудой {initialAngleDeg.toFixed(1)}°; так каждый замер воспроизводим. {mode==='labwork'?'Для проверки формулы малых углов допустимо 3–15°.':'Большие углы удобно исследовать отдельно.'}</p>
          {!setupValid&&<p role="status" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">{mode==='labwork'?'Установите начальную амплитуду 3–15° для проверки формулы малых углов. Большие углы доступны в свободном опыте.':'Установите начальную амплитуду не менее 3° для секундомера.'}</p>}
          {measuredT !== null && (
            <p className="mt-2 rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-800">
              {mode==='labwork' ? `Замер завершён: ${cycleCount} колебаний за ${measurement.completeElapsedS.toFixed(3)} с. Найдите период t/N.` : <>Измерено T = {measuredT.toFixed(3)} с; T₀ = {m.periodTheoreticalS.toFixed(3)} с.
              Отклонение от приближения малых углов: {((measuredT / m.periodTheoreticalS - 1) * 100).toFixed(2)}%.
              При больших углах период возрастает — это свойство маятника, а не ошибка секундомера.</>}
            </p>
          )}
          <p className="mt-2 text-xs leading-relaxed text-slate-700" role="status">
            {measurement.phase === 'waiting' ? 'Ожидаем прохождения положения равновесия для начала замера. Если груз неподвижен, отклоните его и запустите секундомер снова.'
              : measurement.phase === 'running' ? `Замер: ${cycleCount} из ${TARGET_CYCLES} полных колебаний.`
              : measuredT !== null ? (mode==='labwork'?'Запишите время десяти полных колебаний в таблицу.':`Замер завершён: T = ${measuredT.toFixed(2)} с. Внесите его в таблицу.`)
              : mode==='labwork' && measurement.phase==='stopped' ? 'Замер остановлен раньше 10 колебаний. Начните новый замер.'
              : mode==='labwork' ? 'Запустите секундомер и дождитесь всех десяти колебаний.' : 'Запустите секундомер: он автоматически измерит 10 полных колебаний. Можно остановить раньше.'}
          </p>
        </div>

        {/* Parameters */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-sm font-bold text-slate-900">Параметры маятника</h3>

          <div className="space-y-3 text-xs">
            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">Длина нити l (м)</span>
                <InstrumentNumber label="Длина нити, м" min={.15} max={2.5} step={.01} value={lengthM}
                  onCommit={v=>{setLengthM(v);resetMeasurement();setSamples([]);}} />
              </div>
              <input aria-label="Длина нити, м"
                type="range"
                min={0.15}
                max={2.5}
                step={0.01}
                value={lengthM}
                onChange={(e) => { setLengthM(Number(e.target.value)); resetMeasurement(); setSamples([]); }}
                className="h-2 w-full cursor-pointer accent-sky-600"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">Масса груза m (г)</span>
                <InstrumentNumber label="Масса груза, г" min={20} max={2000} step={1} value={massGrams}
                  onCommit={v=>{setMassGrams(v);resetMeasurement();}} className="font-mono-tech w-24 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-right font-bold text-emerald-700" />
              </div>
              <input aria-label="Масса груза, г"
                type="range"
                min={20}
                max={2000}
                step={1}
                value={massGrams}
                onChange={(e) => { setMassGrams(Number(e.target.value)); resetMeasurement(); }}
                className="h-2 w-full cursor-pointer accent-emerald-600"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-semibold text-slate-700">Начальная амплитуда α₀ (°)</span>
                <span className="font-mono-tech font-bold text-sky-700">{initialAngleDeg.toFixed(1)}°</span>
              </div>
              <input aria-label="Начальный угол, °"
                type="range"
                min={0}
                max={MAX_RELEASE_ANGLE_DEG}
                step={0.1}
                value={initialAngleDeg}
                onChange={(e) => {
                  setInitialAngleDeg(Number(e.target.value));
                  resetMeasurement();
                  setSamples([]);
                  setResetSignal((n) => n + 1);
                }}
                className="h-2 w-full cursor-pointer accent-sky-600"
              />
            </div>
          </div>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Приближение периода при малых углах',
                symbolic: 'T = 2π · √(l / g)',
                substituted: `2π · √(${lengthM.toFixed(2)} / 9.81)`,
                result: `${m.periodTheoreticalS.toFixed(2)} с`,
                accentClass: 'text-emerald-600',
              },
              {
                label: '2. Частота колебаний',
                symbolic: 'ν = 1 / T',
                substituted: `1 / ${m.periodTheoreticalS.toFixed(2)}`,
                result: `${m.frequencyHz.toFixed(2)} Гц`,
                accentClass: 'text-sky-700',
              },
            ]}
          />
        ) : (
          <LabWorkPanel automaticSteps={[setupValid,workPeriod!==null,false]} automaticAnswerStep
            goal="Измерить период колебаний нитяного маятника с помощью секундомера и сравнить его с приближением малых углов T₀ = 2π√(l/g)."
            steps={[
              'Установите начальную амплитуду 3–15°: только при малых углах сравниваем период с формулой T₀.',
              'Нажмите «Старт», дождитесь автоматического замера N = 10 полных колебаний и добавьте его в таблицу.',
              'Вычислите период T = t / N и проверьте результат. Сравните с T₀ = 2π√(l/g) в выводе отчёта.',
            ]}
            targetLabel="Период колебаний маятника T"
            targetUnit="с"
            referenceValue={workPeriod ?? 0}
            disabledReason={!setupValid?'Проверка формулы требует начальной амплитуды 3–15°.':workPeriod===null?'Измерьте 10 полных колебаний при текущей амплитуде и добавьте их в таблицу.':undefined}
            tolerancePercent={1}
            hintText="Разделите измеренное время t на число полных колебаний N и округлите до сотых секунды. Формула 2π√(l/g) — приближение для малых углов."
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
                disabled={measuredT === null || alreadyRecorded}
                title={alreadyRecorded ? "Этот запуск уже записан. Новый отсчёт — кнопка «Старт»." : undefined}
                className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                В таблицу
              </button>
              {records.length > 0 && (
                <button
                   aria-label="Очистить таблицу" type="button"
                  onClick={() => {
                    labAudio.playClick();
                    clearCurrentRecords();
                  }}
                  title="Очистить всё"
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {alreadyRecorded&&<p className="mb-2 text-xs text-slate-600">Этот запуск уже записан. Для нового замера нажмите «Старт».</p>}
          <div className="overflow-x-auto">
            <MeasurementTable labId="pendulum" mode={mode} recordCount={records.length} contextLabel={mode==='labwork'?`Начальная амплитуда ${initialAngleDeg.toFixed(1)}°; проверка приближения малых углов (3–15°)`:'Начальная амплитуда записана в каждой строке; приближение малых углов применимо при 3–15°'} className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="py-1 pr-2">l, м</th>
                  <th className="py-1 pr-2">m, г</th>
                  <th className="py-1 pr-2">N</th>
                  <th className="py-1 pr-2">t, с</th>
                  <th className="py-1 pr-2">T, с</th>
                  <th className="py-1 pr-2">α₀, °</th>
                  <th className="py-1 text-right">×</th>
                </tr>
              </thead>
              <tbody className="font-mono-tech divide-y divide-slate-100">
                {records.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-4 text-center font-sans text-slate-400">
                      Сначала выполните замер секундомером, затем добавьте результат
                    </td>
                  </tr>
                ) : (
                  records.map((r) => (
                    <tr data-measurement-row="true" data-measurement-id={r.id} key={r.id}>
                      <td className="py-1 pr-2">{r.lengthM.toFixed(2)}</td>
                      <td className="py-1 pr-2">{r.massGrams}</td>
                      <td className="py-1 pr-2">{r.cycles}</td>
                      <td className="py-1 pr-2">{r.elapsedS.toFixed(3)}</td>
                      <td className="py-1 pr-2 font-semibold text-emerald-600">
                        {mode==='labwork'?'—':r.measuredPeriodS.toFixed(3)}
                      </td>
                      <td className="py-1 pr-2">{r.initialAngleDeg!.toFixed(1)}</td>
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
          {otherSeries.length>0&&<details className="mt-3 rounded-lg border border-slate-200 p-2 text-xs">
            <summary className="cursor-pointer font-semibold">Другие серии ({otherSeries.length})</summary>
            <p className="my-2 text-slate-600">Эти замеры получены при других настройках и не входят в текущую работу. Верните соответствующие параметры для сравнения.</p>
            <div className="overflow-x-auto"><MeasurementTable labId="pendulum-other-series" mode="labwork" recordCount={otherSeries.length} omitLastColumn={false} includeInReport={false} contextLabel="Другие серии, не текущая работа" className="w-full text-left text-xs tabular-nums">
              <thead><tr className="border-b border-slate-200"><th>l, м</th><th>m, г</th><th>N</th><th>t, с</th><th>α₀, °</th></tr></thead>
              <tbody>{otherSeries.map((r)=><tr data-measurement-row="true" data-measurement-id={r.id} key={r.id}><td>{r.lengthM.toFixed(2)}</td><td>{r.massGrams}</td><td>{r.cycles}</td><td>{r.elapsedS.toFixed(3)}</td><td>{r.initialAngleDeg!.toFixed(1)}</td></tr>)}</tbody>
            </MeasurementTable></div>
          </details>}
          {archive.length>0&&<details className="mt-3 rounded-lg border border-slate-200 p-2 text-xs">
            <summary className="cursor-pointer font-semibold">Архив прежней версии ({archive.length})</summary>
            <p className="my-2 text-slate-600">Раньше начальная амплитуда не записывалась. Эти замеры сохранены, но не используются для проверки формулы или в текущем отчёте.</p>
            <div className="overflow-x-auto"><MeasurementTable labId="pendulum-legacy" mode={mode} recordCount={archive.length} omitLastColumn={false} includeInReport={false} dataKind="legacy" contextLabel="Начальная амплитуда не записана, архив прежней версии" className="w-full text-left text-xs tabular-nums">
              <thead><tr className="border-b border-slate-200"><th>l, м</th><th>m, г</th><th>N</th><th>t, с</th><th>T, с</th><th>α₀, °</th></tr></thead>
              <tbody>{archive.map((r)=><tr data-measurement-row="true" data-measurement-id={r.id} key={r.id}><td>{r.lengthM.toFixed(2)}</td><td>{r.massGrams}</td><td>{r.cycles}</td><td>{r.elapsedS.toFixed(3)}</td><td>{r.measuredPeriodS.toFixed(3)}</td><td>Не записана</td></tr>)}</tbody>
            </MeasurementTable></div>
          </details>}
        </div>
      </aside>
    </div>
  );
};
