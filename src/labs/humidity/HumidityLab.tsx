import { useSavedLabState } from '../../utils/useSavedLabState';
import { humidity as draftSchemas } from '../../utils/generatedDraftSchemas';
import { HumidityRig3D,thermoBackground } from '../thermoVisual';
import React, { useEffect, useRef, useState } from 'react';
import { Droplets } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computeHumidity } from '../../physics/humidity';
import { dewCrossing, type DewBracket } from '../../physics/electrothermoMeasurements';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';

const HUMIDITY_PRESETS: LabPreset[] = [
  {
    id: 'room-condense',
    label: 'Роса при 10°C (25°C, 60%)',
    description: 'Точка росы ≈ 16.7°C: при охлаждении до 10°C на пластине появляется конденсат',
  },
  {
    id: 'humid',
    label: 'Влажный день (30°C, 80%)',
    description: 'Точка росы ≈ 26.2°C — конденсация начинается уже при лёгком охлаждении',
  },
];

interface VaporDot {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

function createVaporDots(): VaporDot[] {
  let seed = 16739;
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return Array.from({ length: 36 }, () => {
    const a = random() * Math.PI * 2;
    return { x: random() * 0.88 + 0.06, y: random() * 0.78 + 0.06, vx: Math.cos(a), vy: Math.sin(a) };
  });
}

export const HumidityLab: React.FC = () => {
  const [mode, setMode] = useSavedLabState<LabMode>('humidity','mode','free',draftSchemas.mode);
  const [initialTempC, setInitialTempC] = useSavedLabState<number>('humidity','initialTempC',25,draftSchemas.initialTempC);
  const [initialRhPct, setInitialRhPct] = useSavedLabState<number>('humidity','initialRhPct',60,draftSchemas.initialRhPct);
  const [plateTempC, setPlateTempC] = useSavedLabState<number>('humidity','plateTempC',25,draftSchemas.plateTempC);
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [bracket, setBracket] = useSavedLabState<DewBracket | null>('humidity','bracket',null,draftSchemas.bracket);
  const [observedDew, setObservedDew] = useSavedLabState<DewBracket | null>('humidity','observedDew',null,draftSchemas.observedDew);
  const [sessions,setSessions]=useSavedLabState<Partial<Record<LabMode,{initialTempC:number;initialRhPct:number;plateTempC:number;bracket:DewBracket|null;observedDew:DewBracket|null}>>>('humidity','sessions',{},draftSchemas.sessions);
  const inLabWork = mode === 'labwork';

  const res = computeHumidity({ initialTempC, initialRhPct, plateTempC });
  const foundOnset = bracket!==null && bracket.wetC===plateTempC && res.hasCondensation;
  function startLabWork(): void {
    setInitialTempC(25);
    setInitialRhPct(60);
    setPlateTempC(25);
    setBracket(null);
    setObservedDew(null);
  }
  function changePlate(t: number): void {
    setPlateTempC(t);
    if (inLabWork) {
      const wasWet=res.hasCondensation;
      const isWet=computeHumidity({ initialTempC, initialRhPct, plateTempC: t }).hasCondensation;
      setBracket(dewCrossing(plateTempC,t,wasWet,isWet));
    }
  }

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dotsRef = useRef<VaporDot[]>(createVaporDots());
  const stateRef = useRef({ initialTempC, initialRhPct, plateTempC, showLabels, res });

  useEffect(() => {
    stateRef.current = { initialTempC, initialRhPct, plateTempC, showLabels, res };
  }, [initialTempC, initialRhPct, plateTempC, showLabels, res]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rig=new HumidityRig3D();
    let width = container.clientWidth;
    let height = container.clientHeight;
    const resize = (): void => {
      const rect = container.getBoundingClientRect();
      if(rect.width<1||rect.height<1)return;
      width = Math.floor(rect.width);
      height = Math.floor(rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const obs = new ResizeObserver(resize);
    obs.observe(container);

    let animId = 0;
    let last = performance.now();

    const render = (now: number): void => {
      const dt = Math.min((now - last) / 1000, 0.033);
      last = now;
      const cur = stateRef.current;

      for (const d of dotsRef.current) {
        d.x += d.vx * dt * 0.35;
        d.y += d.vy * dt * 0.35;
        if (d.x < 0.04 || d.x > 0.96) { d.x = Math.max(0.04, Math.min(0.96, d.x)); d.vx *= -1; }
        if (d.y < 0.04 || d.y > 0.88) { d.y = Math.max(0.04, Math.min(0.88, d.y)); d.vy *= -1; }
      }

      thermoBackground(ctx,width,height);
      const n=Math.max(2,Math.round(cur.res.absoluteHumidityGm3/52*dotsRef.current.length));
      rig.render(ctx,width,height,{temperature:cur.initialTempC,plateTemperature:cur.plateTempC,relativeHumidity:cur.res.effectiveRhAtPlatePct,condensation:cur.res.hasCondensation,dewExcess:cur.res.dewPointC-cur.plateTempC,particles:dotsRef.current.slice(0,n).map((dot,i)=>({x:dot.x*2-1,y:dot.y,z:Math.sin(i*2.39996323)*.86})),showLabels:cur.showLabels});
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      obs.disconnect();
    };
  }, []);

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    if (presetId === 'room-condense') {
      setInitialTempC(25);
      setInitialRhPct(60);
      setPlateTempC(10);
    } else if (presetId === 'humid') {
      setInitialTempC(30);
      setInitialRhPct(80);
      setPlateTempC(24);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            gradeLabel="10 класс • МКТ и фазовые переходы"
            title="11. Влажность воздуха и точка росы"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              if (m === mode) return;
              setSessions(prev=>({...prev,[mode]:{initialTempC,initialRhPct,plateTempC,bracket,observedDew}}));
              const next=sessions[m];setMode(m);
              if(next){setInitialTempC(next.initialTempC);setInitialRhPct(next.initialRhPct);setPlateTempC(next.plateTempC);setBracket(next.bracket);setObservedDew(next.observedDew);}
              else if(m==='labwork')startLabWork();
            }}
            presets={inLabWork ? [] : HUMIDITY_PRESETS}
            onApplyPreset={handleApplyPreset}
            showVectors={showLabels}
            onToggleVectors={() => setShowLabels((v) => !v)}
            onReset={startLabWork}
          />

          <div className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-xs">
            <p className={res.hasCondensation ? 'font-semibold text-sky-800' : 'font-semibold text-slate-700'} aria-live="polite">
              {res.hasCondensation ? 'Достигнуто насыщение — начинается конденсация.' : 'Зеркало сухое, конденсата нет.'}
            </p>
            {!inLabWork && res.dewPointC < 0 && <p className="mt-1 text-slate-700">Расчётная точка росы ниже 0°C, вне диапазона охладителя. Иней эта модель не описывает.</p>}
          </div>
          <p className="border-b border-slate-100 px-4 py-2 text-[11px] text-slate-600">Зеркало охлаждается элементом Пельтье. RH на приборе — влажность воздуха у зеркала.</p>
          <div ref={containerRef} className="min-h-[370px] flex-1 lg:min-h-[430px]">
            <canvas ref={canvasRef} className="block h-full w-full" role="img" aria-label="Камера влажности с охлаждаемым зеркалом и датчиками" />
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Точка росы Tросы</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {inLabWork ? (observedDew !== null ? `${observedDew.wetC.toFixed(1)} °C (замер)` : 'Не измерена') : `${res.dewPointC.toFixed(1)} °C`}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">pᵥ у зеркала</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {res.vaporPressureKpa.toFixed(2)} кПа
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">ρᵥ воздуха</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {res.absoluteHumidityGm3.toFixed(1)} г/м³
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">RH у пластины</div>
              <div className="font-mono-tech text-sm font-bold text-red-600">
                {res.effectiveRhAtPlatePct.toFixed(0)}%
              </div>
            </div>
          </div>
        </section>
      </div>

      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Droplets className="h-4 w-4 text-sky-600" />
            Параметры воздуха и охлаждения
          </h3>
          {inLabWork && <p className="mb-2 text-xs text-slate-600">Воздух в работе зафиксирован: 25°C, RH = 60%. Охлаждайте зеркало шагами 0,5°C.</p>}
          <div className="space-y-3 text-xs">
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Температура воздуха T₀ (°C)</span>
                <span className="font-mono-tech text-red-600">{initialTempC} °C</span>
              </div>
              <input
                type="range"
                min={5}
                max={40}
                step={1}
                aria-label="Температура воздуха, градусы Цельсия"
                disabled={inLabWork}
                value={initialTempC}
                onChange={(e) => {
                  const t = Number(e.target.value);
                  setInitialTempC(t);
                  if (plateTempC > t) setPlateTempC(t);
                }}
                className="w-full accent-red-600"
              />
            </div>
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Относительная влажность RH (%)</span>
                <span className="font-mono-tech text-sky-700">{initialRhPct}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                step={5}
                aria-label="Относительная влажность, проценты"
                disabled={inLabWork}
                value={initialRhPct}
                onChange={(e) => setInitialRhPct(Number(e.target.value))}
                className="w-full accent-sky-600"
              />
            </div>
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Охлаждение пластины (°C)</span>
                <span className="font-mono-tech text-emerald-700">{plateTempC} °C</span>
              </div>
              <input
                type="range"
                min={0}
                max={initialTempC}
                step={0.5}
                aria-label="Температура зеркала, градусы Цельсия"
                value={plateTempC}
                onChange={(e) => changePlate(Number(e.target.value))}
                className="w-full accent-emerald-600"
              />
              {inLabWork&&<div className="mt-1 grid grid-cols-2 gap-2">
                <button type="button" disabled={plateTempC<=0} onClick={()=>changePlate(Math.max(0,plateTempC-.5))} className="min-h-10 rounded-lg border border-slate-300 text-slate-700 disabled:opacity-50">−0,5 °C</button>
                <button type="button" disabled={plateTempC>=initialTempC} onClick={()=>changePlate(Math.min(initialTempC,plateTempC+.5))} className="min-h-10 rounded-lg border border-slate-300 text-slate-700 disabled:opacity-50">+0,5 °C</button>
              </div>}
            </div>
          </div>
          {inLabWork && (
            <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-xs">
              <p className="text-slate-700">{observedDew !== null
                ? `Зафиксирована пара: сухое зеркало ${observedDew.dryC.toFixed(1)} °C, первые капли ${observedDew.wetC.toFixed(1)} °C. Реальная граница между этими показаниями.`
                : 'Найдите соседние положения: сначала сухое зеркало, затем охладите ровно на 0,5°C до первых капель и запишите оба показания.'}</p>
              <button type="button" disabled={!foundOnset}
                onClick={() => { if(bracket){setObservedDew(bracket); labAudio.playRecord();} }}
                className="w-full rounded-lg bg-sky-700 px-3 py-2 font-semibold text-white disabled:bg-slate-200 disabled:text-slate-500">
                Зафиксировать пару температур
              </button>
            </div>
          )}
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Относительная влажность у зеркала',
                symbolic: 'RH = (pᵥ / pнас) · 100%',
                substituted: `(${res.vaporPressureKpa.toFixed(2)} / ${res.satPressureAtPlateKpa.toFixed(2)}) · 100%`,
                result: `${res.effectiveRhAtPlatePct.toFixed(0)}%`,
                accentClass: 'text-sky-700',
              },
              {
                label: '2. Давление пара в воздухе',
                symbolic: 'pᵥ воздуха = RH₀ · pнас(T₀) / 100%',
                substituted: `${initialRhPct}% от pнас(${initialTempC}°C)`,
                result: `${res.airVaporPressureKpa.toFixed(2)} кПа`,
                accentClass: 'text-sky-700',
              },
              {
                label: '3. Точка росы',
                symbolic: 'pнас(Tросы) = pᵥ воздуха',
                substituted: `pнас(${res.dewPointC.toFixed(1)} °C)`,
                result: `${res.airVaporPressureKpa.toFixed(2)} кПа`,
                accentClass: 'text-emerald-600',
              },
            ]}
          />
        ) : (
          <LabWorkPanel automaticSteps={[initialTempC===25&&initialRhPct===60,foundOnset||observedDew!==null,observedDew!==null,false]} automaticAnswerStep
            goal="Определить точку росы Tросы по появлению первых капель конденсата на охлаждаемой пластине."
            steps={[
              'Начните с сухого зеркала. T₀ = 25°C и RH = 60% уже установлены.',
              'Понижайте температуру пластины шагами 0,5°C. Найдите два соседних положения: сухое зеркало и начало конденсации.',
              'Зафиксируйте найденную пару температур отдельной кнопкой.',
              'Введите измеренную температуру влажного зеркала; это оценка точки росы с шагом прибора 0,5°C.',
            ]}
            targetLabel="Точка росы Tросы"
            targetUnit="°C"
            referenceValue={observedDew?.wetC ?? 0}
            absoluteTolerance={0.25}
            disabledReason={observedDew === null ? 'Сначала зафиксируйте температуру начала конденсации.' : undefined}
            hintText="Заметьте температуру, при которой статус меняется на «Достигнуто насыщение»."
          />
        )}
      </aside>
    </div>
  );
};
