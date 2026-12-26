import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, RotateCw } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { evaluateGenerator, type GeneratorInstant } from '../../physics/generator';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';

const GEN_PRESETS: LabPreset[] = [
  {
    id: 'nominal',
    label: 'Генератор 2 Гц (ℰ₀≈2.51 В)',
    description: 'N=100, B=0.2 Тл, S=100 см², f=2 Гц, R=10 Ом',
  },
  {
    id: 'reverse',
    label: 'Реверс вращения',
    description: 'Меняет знак ω: полярность ЭДС индукции инвертируется',
  },
];

export const GeneratorLab: React.FC = () => {
  const [mode, setMode] = useState<LabMode>('free');
  const [turns, setTurns] = useState<number>(100);
  const [magneticFieldT, setMagneticFieldT] = useState<number>(0.2);
  const [areaCm2, setAreaCm2] = useState<number>(100);
  const [frequencyHz, setFrequencyHz] = useState<number>(2.0);
  const [resistanceOhm, setResistanceOhm] = useState<number>(10);
  const [direction, setDirection] = useState<1 | -1>(1);

  const [showVectors, setShowVectors] = useState<boolean>(true);
  const [timeScale, setTimeScale] = useState<number>(0.5);
  const [isPaused, setIsPaused] = useState<boolean>(false);

  const [instant, setInstant] = useState<GeneratorInstant>(() =>
    evaluateGenerator(
      { turns, magneticFieldT, areaCm2, frequencyHz, resistanceOhm, direction },
      0
    )
  );
  const [emfSamples, setEmfSamples] = useState<number[]>([]);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timeRef = useRef<number>(0);
  const paramsRef = useRef({
    turns,
    magneticFieldT,
    areaCm2,
    frequencyHz,
    resistanceOhm,
    direction,
    showVectors,
    timeScale,
    isPaused,
  });

  useEffect(() => {
    paramsRef.current = {
      turns,
      magneticFieldT,
      areaCm2,
      frequencyHz,
      resistanceOhm,
      direction,
      showVectors,
      timeScale,
      isPaused,
    };
  }, [turns, magneticFieldT, areaCm2, frequencyHz, resistanceOhm, direction, showVectors, timeScale, isPaused]);

  const updateTel = useCallback((inst: GeneratorInstant) => {
    setInstant(inst);
    setEmfSamples((prev) => [...prev.slice(-119), inst.emfV]);
  }, []);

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
      height = Math.max(320, Math.floor(rect.height));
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
    let lastTel = 0;

    const render = (now: number): void => {
      const realDt = Math.min((now - last) / 1000, 0.033);
      last = now;
      const cur = paramsRef.current;

      if (!cur.isPaused) {
        timeRef.current += realDt * cur.timeScale;
      }

      const inst = evaluateGenerator(cur, timeRef.current);
      if (now - lastTel > 45) {
        lastTel = now;
        updateTel(inst);
      }

      ctx.fillStyle = '#12161e';
      ctx.fillRect(0, 0, width, height);

      const cx = Math.round(width * 0.5);
      const cy = Math.round(height * 0.5);

      // Magnet poles N (left) & S (right)
      ctx.fillStyle = '#3f252c';
      ctx.strokeStyle = '#ff7277';
      ctx.lineWidth = 2;
      ctx.fillRect(28, cy - 85, 64, 170);
      ctx.strokeRect(28, cy - 85, 64, 170);
      ctx.fillStyle = '#ff7277';
      ctx.font = '700 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('N', 60, cy + 8);

      ctx.fillStyle = '#213a54';
      ctx.strokeStyle = '#61bbff';
      ctx.fillRect(width - 92, cy - 85, 64, 170);
      ctx.strokeRect(width - 92, cy - 85, 64, 170);
      ctx.fillStyle = '#61bbff';
      ctx.fillText('S', width - 60, cy + 8);

      // Magnetic field lines B
      if (cur.showVectors) {
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
        ctx.setLineDash([5, 4]);
        for (let dy = -55; dy <= 55; dy += 27.5) {
          ctx.beginPath();
          ctx.moveTo(96, cy + dy);
          ctx.lineTo(width - 96, cy + dy);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }

      ctx.save();
      ctx.fillStyle = '#b4c2d6';
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('северный', 60, cy + 30);
      ctx.fillText('южный', width - 60, cy + 30);
      ctx.fillText('магнитное поле →', cx, cy - 105);
      ctx.fillText('вращающаяся рамка', cx, cy + 83);
      ctx.restore();

      // Rotating wire frame (3D foreshortening via cos(angle))
      const projW = Math.cos(inst.angleRad) * 85;
      ctx.strokeStyle = '#ffaf54';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx - projW, cy - 60);
      ctx.lineTo(cx + projW, cy - 60);
      ctx.lineTo(cx + projW, cy + 60);
      ctx.lineTo(cx - projW, cy + 60);
      ctx.closePath();
      ctx.stroke();

      // Wires connect the rotating coil to the lamp in the schematic.
      ctx.save();
      ctx.strokeStyle = '#a1aec1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy + 61);
      ctx.lineTo(cx - 35, cy + 92);
      ctx.lineTo(cx - 35, height - 36);
      ctx.lineTo(cx - 15, height - 36);
      ctx.moveTo(cx + 12, cy + 61);
      ctx.lineTo(cx + 35, cy + 92);
      ctx.lineTo(cx + 35, height - 36);
      ctx.lineTo(cx + 15, height - 36);
      ctx.stroke();
      ctx.restore();

      // Lamp brightness indicator at bottom
      const glow = Math.min(1, Math.abs(inst.currentA) / Math.max(0.1, inst.peakCurrentA || 1));
      ctx.fillStyle = `rgba(245, 158, 11, ${0.15 + glow * 0.85})`;
      ctx.strokeStyle = '#ffaf54';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, height - 36, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#b9c5d7';
      ctx.font = '700 11.5px ui-monospace, Consolas, monospace';
      ctx.fillText(`ℰ(t) = ${inst.emfV.toFixed(2)} В • I(t) = ${inst.currentA.toFixed(2)} А`, cx, 26);

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      obs.disconnect();
    };
  }, [updateTel]);

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    setIsPaused(false);
    if (presetId === 'nominal') {
      setTurns(100);
      setMagneticFieldT(0.2);
      setAreaCm2(100);
      setFrequencyHz(2.0);
      setResistanceOhm(10);
      setDirection(1);
    } else if (presetId === 'reverse') {
      setDirection((d) => (d === 1 ? -1 : 1));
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
            presets={GEN_PRESETS}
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
              handleApplyPreset('nominal');
              timeRef.current = 0;
              setEmfSamples([]);
              setTimeScale(1);
            }}
          />

          <div className="border-b border-slate-200 bg-sky-50 px-4 py-3 text-sm leading-relaxed text-slate-800">
            Рамка из провода вращается между полюсами магнита. Изменение магнитного потока создаёт
            напряжение, а подключённая лампа показывает величину тока. Измените скорость вращения и наблюдайте график.
          </div>
          <div ref={containerRef} className="min-h-[360px] flex-1 lg:min-h-[410px]">
            <canvas ref={canvasRef} aria-label="Вращающаяся проволочная рамка между полюсами магнита подключена к лампе" className="block h-full w-full" />
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Амплитуда ℰ₀</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {instant.peakEmfV.toFixed(2)} В
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Ток Iд (RMS)</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {instant.rmsCurrentA.toFixed(2)} А
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Поток Φ(t)</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {instant.fluxMwb.toFixed(2)} мВб
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Период T</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {instant.periodS > 0 ? `${instant.periodS.toFixed(2)} с` : '∞'}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-600" />
            <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
              Осциллограмма ЭДС индукции ℰ(t), В
            </h3>
          </div>
          <LiveChartCanvas
            mode="waveform"
            samples={emfSamples}
            referenceLine={0}
            minVal={-Math.max(3, Math.ceil(instant.peakEmfV + 0.5))}
            maxVal={Math.max(3, Math.ceil(instant.peakEmfV + 0.5))}
            unitLabel="В"
          />
        </section>
      </div>

      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <RotateCw className="h-4 w-4 text-sky-600" />
            Параметры генератора
          </h3>
          <div className="space-y-2.5 text-xs">
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Частота вращения f (Гц)</span>
                <span className="font-mono-tech text-sky-700">{frequencyHz.toFixed(1)} Гц</span>
              </div>
              <input
                type="range"
                min={0}
                max={5}
                step={0.5}
                value={frequencyHz}
                onChange={(e) => setFrequencyHz(Number(e.target.value))}
                className="w-full accent-sky-600"
              />
            </div>
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Число витков N</span>
                <span className="font-mono-tech text-slate-800">{turns}</span>
              </div>
              <input
                type="range"
                min={10}
                max={200}
                step={10}
                value={turns}
                onChange={(e) => setTurns(Number(e.target.value))}
                className="w-full accent-sky-600"
              />
            </div>
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Магнитная индукция B (Тл)</span>
                <span className="font-mono-tech text-emerald-700">
                  {magneticFieldT.toFixed(2)} Тл
                </span>
              </div>
              <input
                type="range"
                min={0.05}
                max={0.5}
                step={0.05}
                value={magneticFieldT}
                onChange={(e) => setMagneticFieldT(Number(e.target.value))}
                className="w-full accent-emerald-600"
              />
            </div>
          </div>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Амплитуда ЭДС',
                symbolic: 'ℰ₀ = N · B · S · 2πf',
                substituted: `${turns} · ${magneticFieldT} · ${(areaCm2 * 1e-4).toFixed(3)} · ${(2 * Math.PI * frequencyHz).toFixed(2)}`,
                result: `${instant.peakEmfV.toFixed(2)} В`,
                accentClass: 'text-sky-700',
              },
              {
                label: '2. Действующий ток',
                symbolic: 'Iд = (ℰ₀ / R) / √2',
                substituted: `${instant.peakCurrentA.toFixed(2)} / 1.414`,
                result: `${instant.rmsCurrentA.toFixed(2)} А`,
                accentClass: 'text-emerald-600',
              },
            ]}
          />
        ) : (
          <LabWorkPanel
            goal="Проверить, что при неизменных N, B и S удвоение частоты вращения удваивает амплитуду ЭДС."
            steps={[
              'Задайте N = 100, B = 0.20 Тл, S = 100 см².',
              'При f = 1 Гц запишите ℰ₀, затем измените только частоту на 2 Гц и снова запишите ℰ₀.',
              'Сравните отношение амплитуд с отношением частот: ℰ₀(2 Гц) / ℰ₀(1 Гц) ≈ 2.',
              'Для проверки расчёта используйте ℰ₀ = N·B·S·2πf; площадь подставляйте в м².',
            ]}
            targetLabel="Амплитуда ЭДС ℰ₀"
            targetUnit="В"
            referenceValue={instant.peakEmfV}
            tolerancePercent={5}
            hintText="При N=100, B=0,20 Тл и S=100 см² амплитуды должны быть примерно 1,26 В при 1 Гц и 2,51 В при 2 Гц."
          />
        )}
      </aside>
    </div>
  );
};
