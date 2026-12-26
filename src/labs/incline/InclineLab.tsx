import React, { useEffect, useRef, useState } from 'react';
import { Activity, Mountain, Plus, Trash2, X } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computeIncline } from '../../physics/incline';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';

interface InclineRecord {
  id: number;
  massKg: number;
  normalN: number;
  frictionN: number;
}

const INCLINE_PRESETS: LabPreset[] = [
  {
    id: 'slip',
    label: 'Срыв на пороге (29°)',
    description: 'μs=0.5, μk=0.25, угол 29° > θкр=26.6°: брусок начинает скользить вниз',
  },
  {
    id: 'climb',
    label: 'Равномерный подъём (30°)',
    description: 'm=1 кг, θ=30°, μk=0.25 → Fтяги ≈ 7.03 Н, КПД ≈ 69.8%',
  },
];

export const InclineLab: React.FC = () => {
  const [mode, setMode] = useState<LabMode>('free');
  const [massKg, setMassKg] = useState<number>(1.0);
  const [angleDeg, setAngleDeg] = useState<number>(30);
  const [muStatic, setMuStatic] = useState<number>(0.35);
  const [muKinetic, setMuKinetic] = useState<number>(0.25);
  const [pullForceN, setPullForceN] = useState<number>(0);
  const [showVectors, setShowVectors] = useState<boolean>(true);
  const [timeScale, setTimeScale] = useState<number>(1);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [resetSignal, setResetSignal] = useState<number>(0);
  const [records, setRecords] = useState<InclineRecord[]>([]);

  const lengthM = 2.0;
  const metrics = computeIncline({
    massKg,
    angleDeg,
    lengthM,
    muStatic,
    muKinetic,
    pullForceN,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragging = useRef(false);
  const blockCenter = useRef({ x: 0, y: 0 });
  const posRef = useRef<number>(0.45);
  const velRef = useRef<number>(0);
  const paramsRef = useRef({ angleDeg, metrics, showVectors, timeScale, isPaused, pullForceN });

  useEffect(() => {
    paramsRef.current = { angleDeg, metrics, showVectors, timeScale, isPaused, pullForceN };
  }, [angleDeg, metrics, showVectors, timeScale, isPaused, pullForceN]);

  useEffect(() => {
    posRef.current = pullForceN > 0 ? 0.15 : 0.78;
    velRef.current = 0;
  }, [resetSignal, angleDeg, pullForceN]);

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
      height = Math.max(340, Math.floor(rect.height));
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

      const cur = paramsRef.current;
      if (!cur.isPaused && !dragging.current) {
        const sDt = dt * cur.timeScale;
        if (cur.metrics.isSliding) {
          velRef.current += cur.metrics.accelerationMs2 * 0.25 * sDt;
          posRef.current += velRef.current * sDt;
          if (posRef.current < 0.06) {
            posRef.current = 0.06;
            velRef.current = 0;
          } else if (posRef.current > 0.92) {
            posRef.current = 0.92;
            velRef.current = 0;
          }
        }
      }

      ctx.fillStyle = '#12161e';
      ctx.fillRect(0, 0, width, height);

      const baseLeft = 60;
      const baseRight = width - 60;
      const baseY = height - 42;
      const runPx = baseRight - baseLeft;
      const rad = (cur.angleDeg * Math.PI) / 180;
      const risePx = Math.min(height - 96, Math.tan(rad) * runPx);
      const topX = baseRight;
      const topY = baseY - risePx;

      // Ramp triangle
      ctx.save();
      ctx.fillStyle = '#394554';
      ctx.strokeStyle = '#b9c5d7';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(baseLeft, baseY);
      ctx.lineTo(baseRight, baseY);
      ctx.lineTo(topX, topY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Block position along slope (0 = bottom-left, 1 = top-right)
      const bx = baseLeft + (topX - baseLeft) * posRef.current;
      const by = baseY + (topY - baseY) * posRef.current;
      const slopeAngle = Math.atan2(topY - baseY, topX - baseLeft);

      ctx.save();
      blockCenter.current = { x: bx + Math.sin(slopeAngle) * 17, y: by - Math.cos(slopeAngle) * 17 };
      ctx.translate(bx, by);
      ctx.rotate(slopeAngle);
      ctx.fillStyle = '#61bbff';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-24, -34, 48, 34, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${massKg.toFixed(1)}кг`, 0, -13);
      ctx.restore();

      if (cur.showVectors) {
        const { x: cx, y: cy } = blockCenter.current;
        // mg down
        ctx.strokeStyle = '#ff7277';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx, cy + 56);
        ctx.lineTo(cx - 4, cy + 48);
        ctx.moveTo(cx, cy + 56);
        ctx.lineTo(cx + 4, cy + 48);
        ctx.stroke();
        ctx.fillStyle = '#ff7277';
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.fillText('mg', cx + 8, cy + 52);

        // Normal N perpendicular
        const nx = Math.sin(slopeAngle) * 44;
        const ny = -Math.cos(slopeAngle) * 44;
        ctx.strokeStyle = '#54d8af';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + nx, cy + ny);
        for (const side of [-1, 1]) {
          ctx.moveTo(cx + nx, cy + ny);
          ctx.lineTo(cx + nx * .8 + side * ny * .09, cy + ny * .8 - side * nx * .09);
        }
        ctx.stroke();
        ctx.fillStyle = '#54d8af';
        ctx.fillText('N', cx + nx + 6, cy + ny);
        const drive = cur.pullForceN - cur.metrics.gravityParallelN;
        const direction = -Math.sign(velRef.current || drive);
        const friction = cur.metrics.isSliding ? cur.metrics.kineticFrictionN : Math.min(Math.abs(drive), cur.metrics.maxStaticFrictionN);
        if (friction > 0) {
          const angle = slopeAngle + (direction < 0 ? Math.PI : 0);
          const x = cx + Math.cos(angle) * 50;
          const y = cy + Math.sin(angle) * 50;
          ctx.strokeStyle = '#d99aff';
          ctx.fillStyle = '#d99aff';
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(x, y);
          ctx.lineTo(x - 8 * Math.cos(angle - .45), y - 8 * Math.sin(angle - .45));
          ctx.moveTo(x, y);
          ctx.lineTo(x - 8 * Math.cos(angle + .45), y - 8 * Math.sin(angle + .45));
          ctx.stroke();
          ctx.fillText('Трение', x + (direction > 0 ? 4 : -35), y - 6);
        }
      }

      ctx.fillStyle = '#b9c5d7';
      ctx.font = '700 11.5px system-ui, sans-serif';
      ctx.fillText(`θ = ${cur.angleDeg.toFixed(0)}° (порог срыва: ${cur.metrics.criticalAngleDeg.toFixed(1)}°)`, 16, 24);
      ctx.fillText('Перетащите брусок по склону и отпустите', 16, 44);
      ctx.restore();

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      obs.disconnect();
    };
  }, [massKg]);

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    setIsPaused(false);
    if (presetId === 'slip') {
      setMassKg(1.0);
      setMuStatic(0.5);
      setMuKinetic(0.25);
      setAngleDeg(29);
      setPullForceN(0);
    } else if (presetId === 'climb') {
      setMassKg(1.0);
      setMuStatic(0.35);
      setMuKinetic(0.25);
      setAngleDeg(30);
      setPullForceN(7.03);
    }
    setResetSignal((n) => n + 1);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            overlayLabel="Силы"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              setMode(m);
            }}
            presets={INCLINE_PRESETS}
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
              setResetSignal((n) => n + 1);
            }}
          />

          <div ref={containerRef} className="min-h-[360px] flex-1 lg:min-h-[410px]">
            <canvas ref={canvasRef} className="block h-full w-full touch-none cursor-grab active:cursor-grabbing"
              aria-label="Перетащите брусок вдоль склона и отпустите."
              onPointerDown={event => {
                const box = event.currentTarget.getBoundingClientRect();
                if (Math.hypot(event.clientX - box.left - blockCenter.current.x, event.clientY - box.top - blockCenter.current.y) > 36) return;
                dragging.current = true;
                velRef.current = 0;
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={event => {
                if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                const box = event.currentTarget.getBoundingClientRect();
                const run = box.width - 120;
                const rise = Math.min(box.height - 96, Math.tan(angleDeg * Math.PI / 180) * run);
                const x = event.clientX - box.left - 60;
                const y = box.height - 42 - (event.clientY - box.top);
                posRef.current = Math.max(.06, Math.min(.92, (x * run + y * rise) / (run * run + rise * rise)));
              }}
              onLostPointerCapture={() => { dragging.current = false; }}
            />
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Реакция N</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {metrics.normalN.toFixed(2)} Н
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Трение Fтр</div>
              <div className="font-mono-tech text-sm font-bold text-red-600">
                {metrics.kineticFrictionN.toFixed(2)} Н
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Ускорение a</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {metrics.accelerationMs2.toFixed(2)} м/с²
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">КПД подъёма η</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {metrics.efficiencyPct.toFixed(1)}%
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-600" />
            <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
              Зависимость силы трения Fтр от реакции опоры N
            </h3>
          </div>
          <LiveChartCanvas
            mode="scatter-line"
            points={records.map((r) => ({ x: r.normalN, y: r.frictionN }))}
            slope={muKinetic}
            maxX={30}
            maxY={15}
            xLabel="N, Н"
            yLabel="Fтр, Н"
          />
        </section>
      </div>

      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Mountain className="h-4 w-4 text-sky-600" />
            Параметры плоскости
          </h3>
          <div className="space-y-2.5 text-xs">
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Угол наклона θ (°)</span>
                <span className="font-mono-tech text-sky-700">{angleDeg}°</span>
              </div>
              <input
                type="range"
                min={5}
                max={60}
                step={1}
                value={angleDeg}
                onChange={(e) => setAngleDeg(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-sky-600"
              />
            </div>
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Масса m (кг)</span>
                <span className="font-mono-tech text-slate-800">{massKg.toFixed(1)} кг</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={3.0}
                step={0.2}
                value={massKg}
                onChange={(e) => setMassKg(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-sky-600"
              />
            </div>
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Трение скольжения μk</span>
                <span className="font-mono-tech text-red-600">{muKinetic.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.05}
                max={0.7}
                step={0.05}
                value={muKinetic}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setMuKinetic(v);
                  if (muStatic < v) setMuStatic(v);
                }}
                className="h-2 w-full cursor-pointer accent-red-600"
              />
            </div>
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Сила тяги вверх (Н)</span>
                <span className="font-mono-tech text-emerald-700">{pullForceN.toFixed(1)} Н</span>
              </div>
              <input
                type="range"
                min={0}
                max={25}
                step={0.5}
                value={pullForceN}
                onChange={(e) => setPullForceN(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-emerald-600"
              />
            </div>
          </div>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Сила трения скольжения',
                symbolic: 'Fтр = μk · mg cos θ',
                substituted: `${muKinetic.toFixed(2)} · ${metrics.normalN.toFixed(2)}`,
                result: `${metrics.kineticFrictionN.toFixed(2)} Н`,
                accentClass: 'text-red-600',
              },
              {
                label: '2. КПД при равномерном подъёме',
                symbolic: 'η = (mgh) / (F·L) · 100%',
                substituted: `(${massKg}·9.81·${metrics.heightM.toFixed(2)}) / (${metrics.uniformPullN.toFixed(2)}·2)`,
                result: `${metrics.efficiencyPct.toFixed(1)}%`,
                accentClass: 'text-emerald-600',
              },
            ]}
          />
        ) : (
          <LabWorkPanel
            goal="Определить КПД наклонной плоскости η при равномерном подъёме груза."
            steps={[
              'Установите угол θ = 30°, m = 1.0 кг, μk = 0.25.',
              'Рассчитайте полезную работу Aп = mgh и затраченную Aз = Fтяги · L.',
              'Вычислите КПД η = (Aп / Aз) · 100% и проверьте результат.',
            ]}
            targetLabel="КПД наклонной плоскости η"
            targetUnit="%"
            referenceValue={metrics.efficiencyPct}
            tolerancePercent={5}
            hintText="Воспользуйтесь формулой η = sin(θ) / (sin(θ) + μk·cos(θ)) · 100%."
          />
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Таблица замеров</h3>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  labAudio.playRecord();
                  setRecords((prev) => [
                    {
                      id: Date.now(),
                      massKg,
                      normalN: metrics.normalN,
                      frictionN: metrics.kineticFrictionN,
                    },
                    ...prev.slice(0, 9),
                  ]);
                }}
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
          <table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                <th className="py-1">m, кг</th>
                <th className="py-1">N, Н</th>
                <th className="py-1">Fтр, Н</th>
                <th className="py-1 text-right">×</th>
              </tr>
            </thead>
            <tbody className="font-mono-tech divide-y divide-slate-100">
              {records.map((r) => (
                <tr key={r.id}>
                  <td className="py-1">{r.massKg.toFixed(1)}</td>
                  <td className="py-1 text-emerald-600">{r.normalN.toFixed(2)}</td>
                  <td className="py-1 text-red-600">{r.frictionN.toFixed(2)}</td>
                  <td className="py-1 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        labAudio.playClick();
                        setRecords((prev) => prev.filter((i) => i.id !== r.id));
                      }}
                      className="rounded p-1 text-slate-400 hover:text-red-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </aside>
    </div>
  );
};
