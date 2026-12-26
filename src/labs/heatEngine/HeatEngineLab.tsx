import React, { useEffect, useRef, useState } from 'react';
import { Activity, Flame } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computeHeatEngine } from '../../physics/heatEngine';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';

const ENGINE_PRESETS: LabPreset[] = [
  {
    id: 'cycle',
    label: 'Цикл 100↔200 кПа, 1↔2 л',
    description: 'Qподв = 650 Дж, |Qотв| = 550 Дж, A = 100 Дж, КПД ≈ 15.38%',
  },
  {
    id: 'zero-work',
    label: 'Нет перепада (pmax=pmin)',
    description: 'Площадь цикла и полезная работа исчезают (A = 0 Дж)',
  },
];

export const HeatEngineLab: React.FC = () => {
  const [mode, setMode] = useState<LabMode>('free');
  const [moles] = useState<number>(0.04);
  const [pMinKpa, setPMinKpa] = useState<number>(100);
  const [pMaxKpa, setPMaxKpa] = useState<number>(200);
  const [vMinL, setVMinL] = useState<number>(1.0);
  const [vMaxL, setVMaxL] = useState<number>(2.0);
  const [showVectors, setShowVectors] = useState<boolean>(true);
  const [timeScale, setTimeScale] = useState<number>(1);
  const [isPaused, setIsPaused] = useState<boolean>(false);

  const metrics = computeHeatEngine({ moles, pMinKpa, pMaxKpa, vMinL, vMaxL });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef<number>(0);
  const stateRef = useRef({ pMinKpa, pMaxKpa, vMinL, vMaxL, timeScale, isPaused, showVectors });

  useEffect(() => {
    stateRef.current = { pMinKpa, pMaxKpa, vMinL, vMaxL, timeScale, isPaused, showVectors };
  }, [pMinKpa, pMaxKpa, vMinL, vMaxL, timeScale, isPaused, showVectors]);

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
      height = width < 470 ? 590 : 390;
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
      const realDt = Math.min((now - last) / 1000, 0.033);
      last = now;
      const cur = stateRef.current;

      if (!cur.isPaused) {
        phaseRef.current = (phaseRef.current + realDt * 0.28 * cur.timeScale) % 1;
      }

      ctx.fillStyle = '#12161e';
      ctx.fillRect(0, 0, width, height);

      // Subtle grid
      const gridStep = 24;
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += gridStep) {
        ctx.strokeStyle = 'rgba(148,163,184,0.12)';
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += gridStep) {
        ctx.strokeStyle = 'rgba(148,163,184,0.12)';
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      const t = phaseRef.current * 4;
      let curV = cur.vMinL;
      let curP = cur.pMinKpa;
      let stageLabel = '1→2: Изохорный нагрев';
      if (t < 1) {
        curV = cur.vMinL;
        curP = cur.pMinKpa + (cur.pMaxKpa - cur.pMinKpa) * t;
        stageLabel = '1→2: Изохорный нагрев';
      } else if (t < 2) {
        curV = cur.vMinL + (cur.vMaxL - cur.vMinL) * (t - 1);
        curP = cur.pMaxKpa;
        stageLabel = '2→3: Изобарное расширение';
      } else if (t < 3) {
        curV = cur.vMaxL;
        curP = cur.pMaxKpa - (cur.pMaxKpa - cur.pMinKpa) * (t - 2);
        stageLabel = '3→4: Изохорное охлаждение';
      } else {
        curV = cur.vMaxL - (cur.vMaxL - cur.vMinL) * (t - 3);
        curP = cur.pMinKpa;
        stageLabel = '4→1: Изобарное сжатие';
      }

      const isHeating = t < 2;

      // Left: Animated Heat Engine (Cylinder + Piston + Connecting Rod + Flywheel + Heater/Cooler)
      const stacked = width < 470;
      const cylX = stacked ? Math.round(width / 2 - 48) : 48;
      const cylW = 96;
      const cylBot = stacked ? 227 : height - 66;
      const maxH = 148;
      const gasH = Math.max(24, (curV / 3.0) * maxH);
      const pisY = cylBot - gasH;

      // Heater flame or Cooler block underneath cylinder
      if (isHeating) {
        ctx.fillStyle = '#F97316';
        for (let i = 0; i < 3; i++) {
          const fx = cylX + 22 + i * 26;
          ctx.beginPath();
          ctx.moveTo(fx - 8, cylBot + 24);
          ctx.quadraticCurveTo(fx, cylBot + 2, fx + 8, cylBot + 24);
          ctx.fill();
        }
      } else {
        ctx.fillStyle = '#E0F2FE';
        ctx.strokeStyle = '#61bbff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(cylX + 8, cylBot + 8, cylW - 16, 16, 4);
        ctx.fill();
        ctx.stroke();
      }

      // Gas chamber
      ctx.fillStyle = isHeating ? 'rgba(239, 68, 68, 0.16)' : 'rgba(14, 165, 233, 0.16)';
      ctx.fillRect(cylX, pisY, cylW, gasH);
      ctx.fillStyle = '#b4c2d6';
      ctx.fillRect(cylX, pisY - 12, cylW, 12);
      ctx.strokeStyle = '#b9c5d7';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(cylX, cylBot - maxH - 12, cylW, maxH + 12);

      // The ideal cycle holds its piston fixed during both isochoric stages.
      ctx.strokeStyle = '#a1aec1';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(cylX + cylW / 2, pisY - 12);
      ctx.lineTo(cylX + cylW / 2, pisY - 45);
      ctx.stroke();

      ctx.fillStyle = '#b9c5d7';
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Поршень', cylX + cylW / 2, pisY - 52);
      ctx.fillText('Газ', cylX + cylW / 2, cylBot - 12);
      ctx.fillStyle = isHeating ? '#ffbd67' : '#83ccff';
      ctx.fillText(isHeating ? 'Нагреватель' : 'Холодильник', cylX + cylW / 2, cylBot + 44);

      // Right: p-V Indicator Diagram
      const pvLeft = stacked ? 42 : Math.max(195, Math.round(width * .42));
      const pvRight = width - 32;
      const pvTop = stacked ? 293 : 52;
      const pvBot = height - 48;
      const pvW = pvRight - pvLeft;
      const pvH = pvBot - pvTop;

      const vToX = (v: number): number => pvLeft + (v / 3.0) * pvW;
      const pToY = (p: number): number => pvBot - (p / 260) * pvH;

      ctx.font = '500 10px system-ui, sans-serif';
      ctx.fillStyle = '#b4c2d6';
      ctx.textAlign = 'right';
      for (const pressure of [50, 100, 150, 200, 250]) {
        ctx.fillText(String(pressure), pvLeft - 5, pToY(pressure) + 3);
      }
      ctx.textAlign = 'center';
      for (const volume of [1, 2, 3]) {
        ctx.fillText(String(volume), vToX(volume), pvBot + 14);
      }

      const x1 = vToX(cur.vMinL);
      const x2 = vToX(cur.vMaxL);
      const y1 = pToY(cur.pMinKpa);
      const y2 = pToY(cur.pMaxKpa);

      ctx.fillStyle = 'rgba(14, 165, 233, 0.16)';
      ctx.strokeStyle = '#61bbff';
      ctx.lineWidth = 2.4;
      ctx.fillRect(x1, y2, x2 - x1, y1 - y2);
      ctx.strokeRect(x1, y2, x2 - x1, y1 - y2);

      // Corner numbers 1, 2, 3, 4
      ctx.fillStyle = '#ebeff7';
      ctx.font = '700 10.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      if (x2 - x1 > 28 && y1 - y2 > 18) {
        ctx.fillText('1', x1 - 10, y1 + 4);
        ctx.fillText('2', x1 - 10, y2 + 4);
        ctx.fillText('3', x2 + 10, y2 + 4);
        ctx.fillText('4', x2 + 10, y1 + 4);
      } else if (cur.pMinKpa === cur.pMaxKpa || cur.vMinL === cur.vMaxL) {
        ctx.fillText('Работа за цикл: 0 Дж', (pvLeft + pvRight) / 2, pvBot - 15);
      }

      // Work label inside cycle
      if (x2 - x1 > 40 && y1 - y2 > 30) {
        ctx.fillStyle = '#83ccff';
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.fillText('A (работа)', (x1 + x2) / 2, (y1 + y2) / 2 + 4);
      }

      // Axes
      ctx.strokeStyle = '#b4c2d6';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(pvLeft, pvTop);
      ctx.lineTo(pvLeft, pvBot);
      ctx.lineTo(pvRight, pvBot);
      ctx.stroke();

      ctx.fillStyle = '#b9c5d7';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('p, кПа', pvLeft + 6, pvTop + 8);
      ctx.textAlign = 'right';
      ctx.fillText('V, л', pvRight, pvBot + 31);

      // Moving state dot
      ctx.fillStyle = '#ff7277';
      ctx.beginPath();
      ctx.arc(vToX(curV), pToY(curP), 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#b9c5d7';
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Газ · ${curP.toFixed(0)} кПа · ${curV.toFixed(2)} л`, (pvLeft + pvRight) / 2, pvTop - 9);

      if (cur.showVectors) {
        ctx.fillStyle = isHeating ? '#ff7277' : '#61bbff';
        ctx.font = '700 11.5px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(stageLabel, 16, 22);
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
    phaseRef.current = 0;
    if (presetId === 'cycle') {
      setPMinKpa(100);
      setPMaxKpa(200);
      setVMinL(1.0);
      setVMaxL(2.0);
    } else if (presetId === 'zero-work') {
      setPMinKpa(150);
      setPMaxKpa(150);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              setMode(m);
            }}
            presets={ENGINE_PRESETS}
            onApplyPreset={handleApplyPreset}
            showVectors={showVectors}
            onToggleVectors={() => setShowVectors((v) => !v)}
            isPaused={isPaused}
            onTogglePause={() => setIsPaused((p) => !p)}
            timeScale={timeScale}
            onChangeTimeScale={(s) => setTimeScale(s)}
            onReset={() => {
              handleApplyPreset('cycle');
              setIsPaused(false);
              setTimeScale(1);
            }}
          />

          <div className="border-b border-slate-200 bg-sky-50 p-4 text-sm leading-relaxed">
            <p>Нагретый газ расширяется и выталкивает поршень. После охлаждения для сжатия требуется меньше работы. Разница равна площади внутри контура на графике.</p>
            <p className="mt-2">Выберите этап, чтобы остановиться на нём. Красная точка показывает давление и объём газа.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {['Нагрев', 'Расширение', 'Охлаждение', 'Сжатие'].map((stage, i) => (
                <button key={stage} type="button" className="rounded-lg border border-sky-300 bg-white px-3 py-1.5 font-semibold"
                  onClick={() => {
                    phaseRef.current = (i + .5) / 4;
                    setIsPaused(true);
                  }}>
                  {i + 1}. {stage}
                </button>
              ))}
            </div>
          </div>
          <div ref={containerRef}>
            <canvas ref={canvasRef} aria-label="Поршень и текущая точка на диаграмме давления и объёма" className="block w-full" />
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Работа цикла A</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {metrics.workCycleJ.toFixed(0)} Дж
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Получено Qподв</div>
              <div className="font-mono-tech text-sm font-bold text-red-600">
                {metrics.qInJ.toFixed(0)} Дж
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Отдано |Qотв|</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {metrics.qOutJ.toFixed(0)} Дж
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">КПД η</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {metrics.efficiencyPct.toFixed(2)}%
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-600" />
            <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
              Энергетический баланс: A и |Qотв| из Qподв
            </h3>
          </div>
          <LiveChartCanvas
            mode="energy-bars"
            potentialJ={metrics.workCycleJ}
            kineticJ={metrics.qOutJ}
            totalJ={Math.max(1, metrics.qInJ)}
            labels={['A (работа)', '|Qотв| (отдано)', 'Qподв (получено)']}
            unit="Дж"
          />
        </section>
      </div>

      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Flame className="h-4 w-4 text-sky-600" />
            Границы p–V цикла
          </h3>
          <div className="space-y-2.5 text-xs">
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <label htmlFor="engine-pressure">Максимальное давление</label>
                <span className="font-mono-tech text-red-600">
                  {pMinKpa} → {pMaxKpa} кПа
                </span>
              </div>
              <input
                type="range"
                id="engine-pressure"
                min={pMinKpa}
                max={240}
                step={10}
                value={pMaxKpa}
                onChange={(e) => setPMaxKpa(Math.max(pMinKpa, Number(e.target.value)))}
                className="w-full accent-red-600"
              />
            </div>
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <label htmlFor="engine-volume">Максимальный объём</label>
                <span className="font-mono-tech text-sky-700">
                  {vMinL.toFixed(1)} → {vMaxL.toFixed(1)} л
                </span>
              </div>
              <input
                type="range"
                id="engine-volume"
                min={vMinL}
                max={2.8}
                step={0.2}
                value={vMaxL}
                onChange={(e) => setVMaxL(Math.max(vMinL, Number(e.target.value)))}
                className="w-full accent-sky-600"
              />
            </div>
          </div>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Полезная работа цикла',
                symbolic: 'A = (pₘₐₓ − pₘᵢₙ)(Vₘₐₓ − Vₘᵢₙ)',
                substituted: `(${pMaxKpa} − ${pMinKpa})·(${vMaxL.toFixed(1)} − ${vMinL.toFixed(1)})`,
                result: `${metrics.workCycleJ.toFixed(0)} Дж`,
                accentClass: 'text-sky-700',
              },
              {
                label: '2. КПД тепловой машины',
                symbolic: 'η = (A / Qподв) · 100%',
                substituted: `(${metrics.workCycleJ.toFixed(0)} / ${metrics.qInJ.toFixed(0)}) · 100%`,
                result: `${metrics.efficiencyPct.toFixed(2)}%`,
                accentClass: 'text-emerald-600',
              },
            ]}
          />
        ) : (
          <LabWorkPanel
            goal="Вычислить работу цикла A и КПД η тепловой машины по площади p–V диаграммы."
            steps={[
              'Установите цикл 100↔200 кПа и 1.0↔2.0 л.',
              'Найдите работу A = Δp · ΔV и теплоту Qподв.',
              'Вычислите КПД η = (A / Qподв) · 100% и проверьте ответ.',
            ]}
            targetLabel="КПД цикла η"
            targetUnit="%"
            referenceValue={metrics.efficiencyPct}
            tolerancePercent={5}
            hintText="Разделите работу A на подведённую теплоту Qподв и умножьте на 100%."
          />
        )}
      </aside>
    </div>
  );
};
