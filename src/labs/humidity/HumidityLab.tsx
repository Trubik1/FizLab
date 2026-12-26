import React, { useEffect, useRef, useState } from 'react';
import { Droplets } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computeHumidity } from '../../physics/humidity';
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
  const [mode, setMode] = useState<LabMode>('free');
  const [initialTempC, setInitialTempC] = useState<number>(25);
  const [initialRhPct, setInitialRhPct] = useState<number>(60);
  const [plateTempC, setPlateTempC] = useState<number>(10);
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [dryProbe, setDryProbe] = useState<number | null>(null);
  const [observedDew, setObservedDew] = useState<number | null>(null);
  const inLabWork = mode === 'labwork';

  const res = computeHumidity({ initialTempC, initialRhPct, plateTempC });
  const foundOnset = dryProbe !== null && res.hasCondensation && dryProbe - plateTempC > 0 && dryProbe - plateTempC <= 0.5;
  function startLabWork(): void {
    setInitialTempC(25);
    setInitialRhPct(60);
    setPlateTempC(25);
    setDryProbe(25);
    setObservedDew(null);
  }
  function changePlate(t: number): void {
    setPlateTempC(t);
    if (inLabWork && !computeHumidity({ initialTempC, initialRhPct, plateTempC: t }).hasCondensation) {
      setDryProbe(t);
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

    let width = container.clientWidth;
    let height = container.clientHeight;
    const resize = (): void => {
      const rect = container.getBoundingClientRect();
      width = Math.max(280, Math.floor(rect.width));
      height = Math.max(350, Math.floor(rect.height));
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

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);

      const boxW = Math.min(310, Math.round(width * 0.56));
      const boxH = 225;
      const boxX = Math.round(width * 0.42 - boxW / 2);
      const boxY = Math.round((height - boxH) / 2);

      // Glass Hygrometer Chamber
      ctx.fillStyle = `rgba(14, 165, 233, ${0.04 + (cur.res.effectiveRhAtPlatePct / 100) * 0.14})`;
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 14);
      ctx.fill();
      ctx.stroke();

      // Animated water vapor molecules
      const visibleCount = Math.max(2, Math.round(cur.res.absoluteHumidityGm3 / 52 * dotsRef.current.length));
      ctx.fillStyle = 'rgba(2, 132, 199, 0.55)';
      for (let i = 0; i < visibleCount; i++) {
        const d = dotsRef.current[i];
        ctx.beginPath();
        ctx.arc(boxX + 12 + d.x * (boxW - 24), boxY + 12 + d.y * (boxH - 60), 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cooled metallic mirror + Peltier cooler underneath
      const plateY = boxY + boxH - 36;
      ctx.fillStyle = cur.res.hasCondensation ? '#0284C7' : '#94A3B8';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(boxX + 24, plateY, boxW - 48, 16, 4);
      ctx.fill();
      ctx.stroke();

      // Cooler block label
      ctx.fillStyle = '#E0F2FE';
      ctx.strokeStyle = '#0369A1';
      ctx.beginPath();
      ctx.roundRect(boxX + 44, boxY + boxH + 6, boxW - 88, 24, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0369A1';
      ctx.font = '700 10.5px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${cur.plateTempC.toFixed(1)} °C`, boxX + boxW / 2, boxY + boxH + 22);

      // Dew droplets on mirror
      if (cur.res.hasCondensation) {
        ctx.fillStyle = '#38BDF8';
        ctx.strokeStyle = '#0284C7';
        ctx.lineWidth = 1;
        const dropCount = Math.min(24, Math.max(5, Math.round((cur.res.dewPointC - cur.plateTempC) * 3)));
        for (let i = 0; i < dropCount; i++) {
          const dx = boxX + 34 + ((i * 39) % (boxW - 68));
          const dy = plateY - 3 - (i % 2) * 3;
          ctx.beginPath();
          ctx.arc(dx, dy, 3.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      // Side-by-side Digital Hygrometer & Thermometer on the right
      const gaugeX = boxX + boxW + Math.min(82, Math.round((width - (boxX + boxW)) * 0.52));
      if (cur.showLabels && gaugeX + 38 < width) {
        // Hygrometer
        ctx.fillStyle = '#F8FAFC';
        ctx.strokeStyle = '#0284C7';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(gaugeX - 38, boxY + 20, 76, 54, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#64748B';
        ctx.font = '700 9.5px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('ГИГРОМЕТР', gaugeX, boxY + 36);
        ctx.fillStyle = '#0369A1';
        ctx.font = '700 14px ui-monospace, Consolas, monospace';
        ctx.fillText(`${cur.res.effectiveRhAtPlatePct.toFixed(0)}%`, gaugeX, boxY + 58);

        // Thermometer
        ctx.fillStyle = '#F8FAFC';
        ctx.strokeStyle = '#DC2626';
        ctx.beginPath();
        ctx.roundRect(gaugeX - 38, boxY + 94, 76, 54, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#64748B';
        ctx.font = '700 9.5px system-ui, sans-serif';
        ctx.fillText('ВОЗДУХ', gaugeX, boxY + 110);
        ctx.fillStyle = '#DC2626';
        ctx.font = '700 14px ui-monospace, Consolas, monospace';
        ctx.fillText(`${cur.initialTempC} °C`, gaugeX, boxY + 132);
      }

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
              setMode(m);
              if (m === 'labwork') startLabWork();
            }}
            presets={inLabWork ? [] : HUMIDITY_PRESETS}
            onApplyPreset={handleApplyPreset}
            showVectors={showLabels}
            onToggleVectors={() => setShowLabels((v) => !v)}
            onReset={() => inLabWork ? startLabWork() : handleApplyPreset('room-condense')}
          />

          <div className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-xs">
            <p className={res.hasCondensation ? 'font-semibold text-sky-800' : 'font-semibold text-slate-700'} aria-live="polite">
              {res.hasCondensation ? 'Достигнуто насыщение — начинается конденсация.' : 'Зеркало сухое, конденсата нет.'}
            </p>
            {!inLabWork && res.dewPointC < 0 && <p className="mt-1 text-slate-700">Расчётная точка росы ниже 0°C, вне диапазона охладителя. Иней эта модель не описывает.</p>}
          </div>
          <div ref={containerRef} className="min-h-[370px] flex-1 lg:min-h-[430px]">
            <canvas ref={canvasRef} className="block h-full w-full" role="img" aria-label="Камера влажности с охлаждаемым зеркалом и датчиками" />
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Точка росы Tросы</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {inLabWork ? (observedDew !== null ? `${observedDew.toFixed(1)} °C (замер)` : 'Не измерена') : `${res.dewPointC.toFixed(1)} °C`}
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
            </div>
          </div>
          {inLabWork && (
            <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-xs">
              <p className="text-slate-700">{observedDew !== null
                ? `Зафиксирован замер: ${observedDew.toFixed(1)} °C.`
                : 'Найдите соседние положения сухого и влажного зеркала (разность 0,5°C), затем запишите температуру.'}</p>
              <button type="button" disabled={!foundOnset}
                onClick={() => { setObservedDew(plateTempC); labAudio.playRecord(); }}
                className="w-full rounded-lg bg-sky-700 px-3 py-2 font-semibold text-white disabled:bg-slate-200 disabled:text-slate-500">
                Зафиксировать температуру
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
          <LabWorkPanel
            goal="Определить точку росы Tросы по появлению первых капель конденсата на охлаждаемой пластине."
            steps={[
              'Задайте T₀ = 25°C и RH = 60%.',
              'Понижайте температуру пластины шагами 0,5°C. Найдите два соседних положения: сухое зеркало и начало конденсации.',
              'Зафиксируйте температуру начала конденсации и введите результат.',
            ]}
            targetLabel="Точка росы Tросы"
            targetUnit="°C"
            referenceValue={res.dewPointC}
            absoluteTolerance={0.5}
            disabledReason={observedDew === null ? 'Сначала зафиксируйте температуру начала конденсации.' : undefined}
            hintText="Заметьте температуру, при которой статус меняется на «Достигнуто насыщение»."
          />
        )}
      </aside>
    </div>
  );
};
