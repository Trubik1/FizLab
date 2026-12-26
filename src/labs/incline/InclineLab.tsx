import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Mountain, Plus, Trash2, X } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computeIncline, stepIncline, type InclineState } from '../../physics/incline';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';

interface InclineRecord {
  id: number;
  massKg: number;
  normalN: number;
  frictionN: number;
  uniformUp: boolean;
  angleDeg: number;
  muKinetic: number;
  pullForceN: number;
  muStatic: number;
  sliding: boolean;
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
  const [motion, setMotion] = useState<InclineState>({ distanceM: 1.56, velocityMs: 0, atEnd: false });
  const physicalParams = useMemo(() => ({
    massKg,
    angleDeg,
    lengthM,
    muStatic,
    muKinetic,
    pullForceN,
  }), [massKg, angleDeg, lengthM, muStatic, muKinetic, pullForceN]);
  const metrics = computeIncline(physicalParams, motion.velocityMs);
  const uniformUp = !motion.atEnd && motion.velocityMs > 0.03 && Math.abs(metrics.accelerationMs2) < 0.02 && Math.abs(pullForceN - metrics.uniformPullN) < 0.03;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const motionRef = useRef<InclineState>(motion);
  const startMovingRef = useRef(false);
  const paramsRef = useRef({ physicalParams, showVectors, timeScale, isPaused });

  useEffect(() => {
    paramsRef.current = { physicalParams, showVectors, timeScale, isPaused };
  }, [physicalParams, showVectors, timeScale, isPaused]);

  const lastReset = useRef(`${resetSignal}|${angleDeg}`);
  useEffect(() => {
    const key = `${resetSignal}|${angleDeg}`;
    if (lastReset.current === key) return;
    lastReset.current = key;
    const starting = startMovingRef.current;
    startMovingRef.current = false;
    const next = { distanceM: paramsRef.current.physicalParams.pullForceN > 0 || starting ? 0.3 : 1.56, velocityMs: starting ? 0.5 : 0, atEnd: false };
    motionRef.current = next;
    setMotion(next);
  // The reset button and changing incline angle reset the experiment; changing pull force does not halt an already moving body.
  }, [resetSignal, angleDeg]);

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
    let lastTelemetry = 0;
    const render = (now: number): void => {
      const dt = Math.min((now - last) / 1000, 0.033);
      last = now;

      const cur = paramsRef.current;
      if (!cur.isPaused) motionRef.current = stepIncline(motionRef.current, cur.physicalParams, dt * cur.timeScale);
      const state = motionRef.current;
      const liveMetrics = computeIncline(cur.physicalParams, state.velocityMs);
      if (now - lastTelemetry > 75) {
        lastTelemetry = now;
        setMotion({ ...state });
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);

      const rad = cur.physicalParams.angleDeg * Math.PI / 180;
      const tan = Math.tan(rad);
      const runPx = Math.min(width - 100, (height - 116) / tan);
      const baseLeft = (width - runPx) / 2;
      const baseRight = baseLeft + runPx;
      const baseY = height - 42;
      const risePx = tan * runPx;
      const topX = baseRight;
      const topY = baseY - risePx;

      // Ramp triangle
      ctx.save();
      ctx.fillStyle = '#E2E8F0';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(baseLeft, baseY);
      ctx.lineTo(baseRight, baseY);
      ctx.lineTo(topX, topY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Block position along slope (0 = bottom-left, 1 = top-right)
      const bx = baseLeft + (topX - baseLeft) * (state.distanceM / cur.physicalParams.lengthM);
      const by = baseY + (topY - baseY) * (state.distanceM / cur.physicalParams.lengthM);
      const slopeAngle = Math.atan2(topY - baseY, topX - baseLeft);

      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(slopeAngle);
      ctx.fillStyle = '#0284C7';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-24, -34, 48, 34, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${cur.physicalParams.massKg.toFixed(1)} кг`, 0, -13);
      ctx.restore();

      if (cur.showVectors) {
        const cx = bx + Math.sin(slopeAngle) * 18;
        const cy = by - Math.cos(slopeAngle) * 18;
        const mg = cur.physicalParams.massKg * 9.81;
        const scale = 56 / Math.max(mg, cur.physicalParams.pullForceN, 1);
        const arrow = (dx: number, dy: number, color: string, label: string) => {
          if (Math.hypot(dx, dy) < 1) return;
          const x = cx + dx, y = cy + dy, angle = Math.atan2(dy, dx);
          ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(x, y);
          ctx.lineTo(x - 7 * Math.cos(angle - 0.5), y - 7 * Math.sin(angle - 0.5));
          ctx.lineTo(x - 7 * Math.cos(angle + 0.5), y - 7 * Math.sin(angle + 0.5));
          ctx.closePath(); ctx.fill();
          ctx.font = '700 10.5px system-ui, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(label, Math.max(4, Math.min(width-42, x + 5)), Math.max(40, Math.min(height - 12, y + 3)));
        };
        arrow(0, mg * scale, '#DC2626', 'mg');
        arrow(Math.sin(slopeAngle) * liveMetrics.normalN * scale, -Math.cos(slopeAngle) * liveMetrics.normalN * scale, '#059669', 'N');
        arrow(Math.cos(slopeAngle) * liveMetrics.actualFrictionN * scale, Math.sin(slopeAngle) * liveMetrics.actualFrictionN * scale, '#B45309', 'Fтр');
        arrow(Math.cos(slopeAngle) * cur.physicalParams.pullForceN * scale, Math.sin(slopeAngle) * cur.physicalParams.pullForceN * scale, '#0369A1', 'Fтяги');
      }
      ctx.fillStyle = '#334155';
      ctx.font = '700 11.5px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`θ = ${cur.physicalParams.angleDeg.toFixed(0)}° • порог срыва ${liveMetrics.criticalAngleDeg.toFixed(1)}°`, 16, 24);
      ctx.fillText(state.atEnd ? 'Конец пути — сбросьте опыт' : `v = ${state.velocityMs.toFixed(2)} м/с`, 16, 40);
      ctx.restore();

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
    setIsPaused(false);
    startMovingRef.current = false;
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
      setPullForceN(computeIncline({ massKg: 1, angleDeg: 30, lengthM, muStatic: 0.35, muKinetic: 0.25, pullForceN: 0 }).uniformPullN);
      startMovingRef.current = true;
    }
    setResetSignal((n) => n + 1);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            gradeLabel="9 класс • Динамика и КПД"
            title="11. Наклонная плоскость: трение и КПД"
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
            <canvas role="img" aria-label="Брусок на наклонной плоскости с углом наклона, силами и направлением движения" ref={canvasRef} className="block h-full w-full" />
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Реакция N</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {metrics.normalN.toFixed(2)} Н
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Трение Fтр {motion.atEnd ? "(модель)" : metrics.isSliding ? "(скольж.)" : "(покоя)"}</div>
              <div className="font-mono-tech text-sm font-bold text-red-600">
                {Math.abs(metrics.actualFrictionN).toFixed(2)} Н
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Ускорение a</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {motion.atEnd ? "—" : `${metrics.accelerationMs2.toFixed(2)} м/с²`}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">КПД равн. подъёма η</div>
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
              Трение скольжения Fтр от реакции опоры N
            </h3>
          </div>
          <LiveChartCanvas
            mode="scatter-line"
            points={records.filter(r => r.sliding && r.muKinetic === muKinetic).map((r) => ({ x: r.normalN, y: r.frictionN }))}
            slope={muKinetic}
            maxX={30}
            maxY={Math.max(15, ...records.map(r => Math.ceil(r.frictionN * 1.1)))}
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
              <input aria-label="Угол наклона плоскости, °"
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
              <input aria-label="Масса бруска, кг"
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
                <span>Трение покоя μs</span><span>{muStatic.toFixed(2)}</span>
              </div>
              <input aria-label="Коэффициент трения покоя" type="range" min={0.05} max={0.9} step={0.05} value={muStatic} onChange={e => {
                const v = Number(e.target.value); setMuStatic(v); if (muKinetic > v) setMuKinetic(v);
              }} className="h-2 w-full accent-slate-600" />
            </div>
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Трение скольжения μk</span>
                <span className="font-mono-tech text-red-600">{muKinetic.toFixed(2)}</span>
              </div>
              <input aria-label="Коэффициент трения скольжения"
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
                <span className="font-mono-tech text-emerald-700">{pullForceN.toFixed(2)} Н</span>
              </div>
              <input
                type="range"
                min={0}
                max={25}
                step={0.01}
                aria-label="Сила тяги вверх, Н"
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
              'Выберите «Равномерный подъём (30°)». Брусок уже движется вверх с начальной скоростью 0,5 м/с.',
              'Пока брусок равномерно движется вверх, зафиксируйте замер («В таблицу»). Рассчитайте Aп = mgh и Aз = Fтяги · L.',
              'Вычислите КПД η = (Aп / Aз) · 100% и проверьте результат.',
            ]}
            targetLabel="КПД наклонной плоскости η"
            targetUnit="%"
            referenceValue={metrics.efficiencyPct}
            disabledReason={records.some(r => r.uniformUp && r.angleDeg === angleDeg && r.massKg === massKg && r.muKinetic === muKinetic && r.muStatic === muStatic && r.pullForceN === pullForceN) ? undefined : 'Сначала запишите замер равномерного подъёма при этих параметрах.'}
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
                disabled={motion.atEnd}
                onClick={() => {
                  labAudio.playRecord();
                  setRecords((prev) => [
                    {
                      id: Date.now(),
                      massKg,
                      normalN: metrics.normalN,
                      frictionN: Math.abs(metrics.actualFrictionN),
                      uniformUp, angleDeg, muKinetic, muStatic, pullForceN, sliding: metrics.isSliding,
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
                   aria-label="Очистить таблицу" type="button"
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
                <th className="py-1">Fтр, Н</th><th className="py-1">Режим</th>
                <th className="py-1 text-right">×</th>
              </tr>
            </thead>
            <tbody className="font-mono-tech divide-y divide-slate-100">
              {records.map((r) => (
                <tr key={r.id}>
                  <td className="py-1">{r.massKg.toFixed(1)}</td>
                  <td className="py-1 text-emerald-600">{r.normalN.toFixed(2)}</td>
                  <td className="py-1 text-red-600">{r.frictionN.toFixed(2)}</td><td className="py-1">{r.uniformUp ? "Подъём" : r.sliding ? "Скольж." : "Покой"}</td>
                  <td className="py-1 text-right">
                    <button
                       aria-label="Удалить замер" type="button"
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
