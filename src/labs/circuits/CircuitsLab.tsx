import { MeasurementTable } from '../../components/common/MeasurementTable';
import { useSavedLabState } from '../../utils/useSavedLabState';
import { circuits as draftSchemas } from '../../utils/generatedDraftSchemas';
import React, { useState } from 'react';
import { Activity, AlertTriangle, Plus, Trash2, X, Zap } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { type CircuitParams, computeCircuit } from '../../physics/circuits';
import { circuitMeasuredSeries, instrumentReading } from '../../physics/electrothermoMeasurements';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';
import { CircuitsCanvas } from './CircuitsCanvas';
import { ViewSwitch } from '../electrical/ViewSwitch';

interface CircuitRecord {
  id: number;
  sourceKey: string;
  isClosed: boolean;
  rOhm: number;
  currentA: number;
  voltageV: number;
  powerW: number;
}

const CIRCUITS_PRESETS: LabPreset[] = [
  {
    id: 'normal',
    label: 'Нормальная нагрузка',
    description: 'ℰ=6 В, r=1 Ом, R=5 Ом → I=1 А, U=5 В, η=83.3%',
  },
  {
    id: 'short',
    label: 'Виртуальное КЗ (R=0)',
    description: 'Короткое замыкание: Iкз = ℰ/r = 6 А, U = 0, вся мощность выделяется внутри источника',
  },
];

const HIDDEN_EMF_V = 9.0;
const HIDDEN_R_OHM = 1.5;
interface NumberRangeProps { label: string; unit: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; }
const NumberRange: React.FC<NumberRangeProps> = ({label, unit, value, min, max, step, onChange}) => {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && draft.trim() && Number.isFinite(Number(draft))) {
      const clamped = Math.max(min, Math.min(max, Number(draft)));
      const quantized = Math.max(min, Math.min(max, min + Math.round((clamped-min)/step)*step));
      onChange(Number(quantized.toFixed(2)));
    }
    setDraft(null);
  };
  return <div>
    <label className="mb-1 flex items-center justify-between gap-2 font-semibold">
      <span>{label} ({unit})</span>
      <input aria-label={label+' — число, '+unit} type="number" min={min} max={max} step={step}
        value={draft ?? value} onChange={e=>{
          setDraft(e.target.value);
          const v = Number(e.target.value);
          if (e.target.value.trim() && Number.isFinite(v) && v >= min && v <= max && e.target.validity.stepMismatch === false) onChange(v);
        }} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}
        className="font-mono-tech w-20 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-right font-bold text-sky-700"/>
    </label>
    <input aria-label={label+', '+unit} type="range" min={min} max={max} step={step} value={value} onChange={e=>{setDraft(null);onChange(Number(e.target.value));}} className="h-2 w-full cursor-pointer accent-sky-600" />
  </div>;
};

export const CircuitsLab: React.FC = () => {
  const [mode, setMode] = useSavedLabState<LabMode>('circuits','mode','free',draftSchemas.mode);
  const [spatial,setSpatial]=useState(true);
  const [emfV, setEmfV] = useSavedLabState<number>('circuits','emfV',6.0,draftSchemas.emfV);
  const [internalR, setInternalR] = useSavedLabState<number>('circuits','internalR',1.0,draftSchemas.internalR);
  const [loadR, setLoadR] = useSavedLabState<number>('circuits','loadR',5.0,draftSchemas.loadR);
  const [isClosed, setIsClosed] = useSavedLabState<boolean>('circuits','isClosed',true,draftSchemas.isClosed);
  const [showVectors, setShowVectors] = useState<boolean>(true);
  const [allRecords, setRecords] = useSavedLabState<CircuitRecord[]>('circuits','allRecords',[],draftSchemas.allRecords);
  const [labLoadR, setLabLoadR] = useSavedLabState('circuits','labLoadR',4.5,draftSchemas.labLoadR);
  const [labClosed, setLabClosed] = useSavedLabState('circuits','labClosed',true,draftSchemas.labClosed);
  const setCurrentR = mode === 'labwork' ? setLabLoadR : setLoadR;
  const setCurrentClosed = mode === 'labwork' ? setLabClosed : setIsClosed;
  const activeR = mode === 'labwork' ? labLoadR : loadR;
  const activeClosed = mode === 'labwork' ? labClosed : isClosed;

  const params: CircuitParams = {
    emfV: mode === 'labwork' ? HIDDEN_EMF_V : emfV,
    internalResistanceOhm: mode === 'labwork' ? HIDDEN_R_OHM : internalR,
    loadResistanceOhm: activeR,
    isClosed: activeClosed,
  };

  const metrics = computeCircuit(params);
  const seriesKey = mode + ':' + params.emfV + ':' + params.internalResistanceOhm;
  const records = allRecords.filter(r=>r.sourceKey===seriesKey);
  const clearSeries = () => setRecords(prev=>prev.filter(r=>r.sourceKey!==seriesKey));
  const series=circuitMeasuredSeries(records);
  const disabledReason = series.reference!==null ? undefined : 'Запишите ЭДС при разомкнутом ключе и три замера с токами, различающимися хотя бы на 0,10 А (сейчас '+Math.min(series.distinct,3)+'/3). Попробуйте R = 3, 10 и 25 Ом.';

  const handleApplyPreset = (presetId: string): void => {
    if (mode==='labwork') return;
    setIsClosed(true);
    setEmfV(6.0);
    setInternalR(1.0);
    if (presetId === 'normal') {
      labAudio.playClick();
      setLoadR(5.0);
    } else if (presetId === 'short') {
      labAudio.playSnap();
      setLoadR(0);
    }
  };

  const handleAddRecord = (): void => {
    labAudio.playRecord();
    setRecords((prev) => [
      {
        id: Math.max(Date.now(),...prev.map(r=>r.id+1)),
        sourceKey: seriesKey,
        isClosed: activeClosed,
        rOhm: activeR,
        currentA: instrumentReading(metrics.currentA,3),
        voltageV: instrumentReading(metrics.terminalVoltageV,3),
        powerW: metrics.loadPowerW,
      },
      ...prev.filter(r=>r.sourceKey!==seriesKey),
      ...prev.filter(r=>r.sourceKey===seriesKey).filter(r=>r.rOhm!==activeR || r.isClosed!==activeClosed).slice(0, 29),
    ]);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Canvas + U(I) Chart */}
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            gradeLabel="10 класс • Постоянный ток"
            title="7. Закон Ома для полной цепи"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              setMode(m);
            }}
            presets={mode==='free' ? CIRCUITS_PRESETS : []}
            vectorLabel="Точки тока"
            onApplyPreset={handleApplyPreset}
            showVectors={showVectors}
            onToggleVectors={() => {
              labAudio.playClick();
              setShowVectors((v) => !v);
            }}
            onReset={() => {
              labAudio.playClick();
              clearSeries();
              setCurrentR(mode==='labwork'?4.5:5);
              setCurrentClosed(true);
              if(mode==='free') { setEmfV(6); setInternalR(1); }
              setShowVectors(true);
            }}
          />

          {metrics.isShortCircuit && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-800">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-red-600" />
                Виртуальное короткое замыкание (R = 0): ток Iкз = {metrics.shortCircuitCurrentA.toFixed(1)} А, вся мощность выделяется внутри источника!
              </div>
              <button
                type="button"
                onClick={() => {
                  labAudio.playClick();
                  setCurrentR(5.0);
                }}
                className="rounded-lg bg-red-600 px-2.5 py-1 text-white hover:bg-red-700"
              >
                Восстановить нагрузку
              </button>
            </div>
          )}

          <ViewSwitch spatial={spatial} onChange={setSpatial} hint="Ключ можно переключить на стенде или в панели."/>
          <div className="h-[340px] lg:h-[430px]">
            <CircuitsCanvas
              spatial={spatial}
              params={params}
              metrics={metrics}
              showVectors={showVectors}
              hideSourceLabels={mode === 'labwork'}
              onToggleSwitch={() => setCurrentClosed((c) => !c)}
            />
          </div>

          <p className="px-3 py-1.5 text-center text-xs text-slate-600">Нажмите на ключ на схеме или в панели параметров. V подключён к клеммам источника.</p>
          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Ток в цепи I</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {metrics.currentA.toFixed(3)} А
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Напряжение на клеммах U</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {metrics.terminalVoltageV.toFixed(3)} В
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Мощность Pнаг</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {mode==='labwork'?'—':metrics.loadPowerW.toFixed(2)+' Вт'}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">КПД η</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {mode==='labwork' || metrics.efficiencyPct === null ? '—' : `${metrics.efficiencyPct.toFixed(1)}%`}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-600" />
            <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
              Вольт-амперная характеристика источника U(I)
            </h3>
          </div>
          <p className="mb-2 text-xs text-slate-600">{mode==='labwork'?'Точки — измерения скрытого источника.':'Пунктир — U = ℰ − rI, точки — измерения текущего источника. При смене ℰ или r выбирается другая серия.'}</p>
          <LiveChartCanvas
            mode="scatter-line"
            points={records.map((r) => ({ x: r.currentA, y: r.voltageV }))}
            slope={-params.internalResistanceOhm}
            intercept={params.emfV}
            showTheory={mode==='free'}
            maxX={mode==='free'?metrics.shortCircuitCurrentA:Math.max(1,...records.map(r=>r.currentA))*1.08}
            maxY={mode==='free'?params.emfV:Math.max(1,...records.map(r=>r.voltageV))*1.08}
            xLabel="I, А"
            yLabel="U, В"
          />
        </section>
      </div>

      {/* Right: Controls, Formulas / LabWork, Table */}
      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Zap className="h-4 w-4 text-sky-600" />
              Параметры цепи
            </h3>
            <button
              type="button"
              onClick={() => {
                labAudio.playClick();
                setCurrentClosed((c) => !c);
              }}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                activeClosed
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                  : 'bg-red-50 text-red-700 ring-1 ring-red-200'
              }`}
            >
              {activeClosed ? 'Ключ замкнут' : 'Ключ разомкнут'}
            </button>
          </div>

          <div className="space-y-3 text-xs">
            {mode==='free' && <>
              <NumberRange label="ЭДС источника ℰ" unit="В" value={emfV} min={1} max={12} step={.5} onChange={setEmfV}/>
              <NumberRange label="Внутреннее сопротивление r" unit="Ом" value={internalR} min={.1} max={5} step={.1} onChange={setInternalR}/>
            </>}
            {mode==='labwork' && <p className="text-xs text-slate-600">Амперметр и вольтметр: шаг показаний 0,001. Избегайте почти одинаковых токов.</p>}
            <NumberRange label="Нагрузка реостата R" unit="Ом" value={activeR} min={0} max={100} step={.5} onChange={setCurrentR}/>
          </div>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Закон Ома для полной цепи',
                symbolic: 'I = ℰ / (R + r)',
                substituted: activeClosed ? `${params.emfV} / (${activeR} + ${params.internalResistanceOhm})` : 'цепь разомкнута',
                result: `${metrics.currentA.toFixed(3)} А`,
                accentClass: 'text-sky-700',
              },
              {
                label: '2. Напряжение на клеммах',
                symbolic: 'U = ℰ − I · r',
                substituted: `${params.emfV} − ${metrics.currentA.toFixed(3)} · ${params.internalResistanceOhm}`,
                result: `${metrics.terminalVoltageV.toFixed(3)} В`,
                accentClass: 'text-emerald-600',
              },
              {
                label: '3. Баланс мощностей',
                symbolic: 'ℰI = Pнаг + Pвнутр',
                substituted: `${metrics.loadPowerW.toFixed(2)} + ${metrics.internalPowerW.toFixed(2)}`,
                result: `${metrics.totalPowerW.toFixed(2)} Вт`,
                accentClass: 'text-slate-800',
              },
            ]}
          />
        ) : (
          <LabWorkPanel automaticSteps={[series.openMeasured,series.reference!==null,false]} automaticAnswerStep
            goal="Определить ЭДС (ℰ) и внутреннее сопротивление (r) источника тока по показаниям амперметра и вольтметра."
            steps={[
              'Разомкните ключ и снимите ЭДС источника ℰ по вольтметру.',
              'Замкните ключ и запишите не менее трёх пар (I, U), различающихся по току минимум на 0,10 А (например R = 3, 10, 25 Ом). Измеряйте при R > 0.',
              'Для каждой пары найдите r = (ℰ − U) / I. Вычислите среднее значение r и проверьте ответ.',
            ]}
            disabledReason={disabledReason}
            targetLabel="Среднее внутреннее сопротивление r"
            targetUnit="Ом"
            referenceValue={series.reference ?? 0}
            tolerancePercent={3}
            hintText="Снимите U₀ при разомкнутом ключе (= ℰ), затем при замкнутом ключе вычислите r = (ℰ − U)/I."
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

          <div className="overflow-x-auto">
            <MeasurementTable labId="circuits" mode={mode} recordCount={records.length} contextLabel={mode==='free' ? `Источник: ℰ = ${params.emfV} В; r = ${params.internalResistanceOhm} Ом. Вольтметр на клеммах источника.` : 'Неизвестный источник: U измерено на клеммах, I — в цепи.'} className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="py-1 pr-2">Ключ</th>
                  <th className="py-1 pr-2">R, Ом</th>
                  <th className="py-1 pr-2">I, А</th>
                  <th className="py-1 pr-2">U, В</th>
                  <th className="py-1 pr-2">P нагрузки, Вт</th>
                  <th className="py-1 text-right">×</th>
                </tr>
              </thead>
              <tbody className="font-mono-tech divide-y divide-slate-100">
                {records.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-4 text-center font-sans text-slate-400">
                      Нажмите «В таблицу», чтобы зафиксировать замер
                    </td>
                  </tr>
                ) : (
                  records.map((r) => (
                    <tr data-measurement-row="true" data-measurement-id={r.id} key={r.id}>
                      <td className="py-1 pr-2">{r.isClosed ? 'Замкн.' : 'Разомкн.'}</td>
                      <td className="py-1 pr-2">{r.rOhm.toFixed(1)}</td>
                      <td className="py-1 pr-2 font-semibold text-sky-700">
                        {r.currentA.toFixed(3)}
                      </td>
                      <td className="py-1 pr-2 text-emerald-600">{r.voltageV.toFixed(3)}</td>
                      <td className="py-1 pr-2">{r.powerW.toFixed(2)}</td>
                      <td className="py-1 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            labAudio.playClick();
                            setRecords((prev) => prev.filter((item) => item.id !== r.id));
                          }}
                          aria-label={"Удалить измерение R="+r.rOhm+" Ом"}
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
