import React, { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computeDiffraction } from '../../physics/diffraction';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';

const DIFF_PRESETS: LabPreset[] = [
  {
    id: 'red-650',
    label: 'Красный (650 нм, 500 штр/мм)',
    description: 'λ=650 нм, N=500 штр/мм, L=0.5 м → ±17.2 см для 1-го порядка',
  },
  {
    id: 'white',
    label: 'Белый свет (радуга)',
    description: 'Центральный белый максимум и симметричные радужные спектры',
  },
];

function nmToCss(nm: number): string {
  if (nm < 440) return '#6366F1';
  if (nm < 490) return '#38BDF8';
  if (nm < 565) return '#34D399';
  if (nm < 610) return '#FBBF24';
  return '#FB7185';
}

export const DiffractionLab: React.FC = () => {
  const [mode, setMode] = useState<LabMode>('free');
  const [wavelengthNm, setWavelengthNm] = useState<number>(650);
  const [linesPerMm, setLinesPerMm] = useState<number>(500);
  const [screenDistanceM, setScreenDistanceM] = useState<number>(0.5);
  const [isWhiteLight, setIsWhiteLight] = useState<boolean>(false);
  const [showRays, setShowRays] = useState<boolean>(true);

  const res = computeDiffraction({ wavelengthNm, linesPerMm, screenDistanceM });
  const firstOrder = res.orders.find((o) => o.order === 1);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const screenDrag = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = (): void => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(280, Math.floor(rect.width));
      const height = Math.max(350, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, width, height);

      const cy = Math.round(height * 0.48);
      const laserX = 24;
      const gratingX = Math.round(width * 0.28);
      // The bench is a schematic scale: moving the screen changes its actual
      // position, while the displayed ruler converts physical x to pixels.
      const pxPerCm = (width - 80 - gratingX) / 150;
      const screenX = gratingX + screenDistanceM * 100 * pxPerCm;

      // Optical bench base
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(16, height - 30, width - 32, 10);

      // Laser housing
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(laserX, cy - 14, 58, 28, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(isWhiteLight ? 'БЕЛЫЙ' : 'ЛАЗЕР', laserX + 29, cy + 4);

      // Collimated beam from laser to grating
      ctx.strokeStyle = isWhiteLight ? '#F8FAFC' : nmToCss(wavelengthNm);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(laserX + 58, cy);
      ctx.lineTo(gratingX, cy);
      ctx.stroke();

      // Slotted diffraction grating
      ctx.save();
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 3;
      for (let sy = cy - 76; sy <= cy + 76; sy += 14) {
        ctx.beginPath();
        ctx.moveTo(gratingX, sy);
        ctx.lineTo(gratingX, sy + 7);
        ctx.stroke();
      }
      ctx.restore();

      // Wave-front arcs emerging from grating
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.lineWidth = 1.2;
      for (let r = 22; r <= Math.min(90, screenX - gratingX); r += 22) {
        ctx.beginPath();
        ctx.arc(gratingX, cy, r, -Math.PI / 3, Math.PI / 3);
        ctx.stroke();
      }
      ctx.restore();

      // Screen & intensity panel on right
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2;
      ctx.fillRect(screenX - 4, 24, 16, height - 66);
      ctx.strokeRect(screenX - 4, 24, 16, height - 66);


      // Centimetre ruler along the screen; its spacing uses the same scale as
      // diffraction spot positions, so increasing L moves both screen and spots.
      ctx.strokeStyle = '#64748B';
      ctx.fillStyle = '#94A3B8';
      ctx.lineWidth = 1;
      for (let cm = -20; cm <= 20; cm += 5) {
        const ry = cy - cm * pxPerCm;
        if (ry < 30 || ry > height - 42) continue;
        ctx.beginPath(); ctx.moveTo(screenX + 13, ry); ctx.lineTo(screenX + 19, ry); ctx.stroke();
        if (cm !== 0) { ctx.font = '9px system-ui'; ctx.textAlign = 'left'; ctx.fillText(String(cm), screenX + 21, ry + 3); }
      }

      if (isWhiteLight) {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(screenX + 4, cy, 6, 0, Math.PI * 2);
        ctx.fill();

        const spectrum = [400, 460, 530, 590, 650];
        for (const m of [-1, 1]) {
          for (const lam of spectrum) {
            const d = computeDiffraction({ wavelengthNm: lam, linesPerMm, screenDistanceM });
            const ord = d.orders.find((o) => o.order === m);
            if (!ord) continue;
            const sy = cy - ord.positionCm * pxPerCm;
            if (sy < 28 || sy > height - 46) continue;
            ctx.fillStyle = nmToCss(lam);
            ctx.fillRect(screenX - 2, sy - 3, 12, 6);
            if (showRays) {
              ctx.strokeStyle = nmToCss(lam);
              ctx.globalAlpha = 0.42;
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.moveTo(gratingX, cy);
              ctx.lineTo(screenX, sy);
              ctx.stroke();
              ctx.globalAlpha = 1;
            }
          }
        }
      } else {
        const col = nmToCss(wavelengthNm);
        for (const ord of res.orders) {
          const sy = cy - ord.positionCm * pxPerCm;
          if (sy < 28 || sy > height - 46) continue;
          if (showRays) {
            ctx.strokeStyle = col;
            ctx.lineWidth = ord.order === 0 ? 2.8 : 1.7;
            ctx.beginPath();
            ctx.moveTo(gratingX, cy);
            ctx.lineTo(screenX, sy);
            ctx.stroke();
          }

          // Bright spot + intensity bar to the right of screen
          const intensity = ord.order === 0 ? 1 : 1 / (1 + Math.abs(ord.order) * 0.65);
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(screenX + 4, sy, ord.order === 0 ? 6 : 4.5, 0, Math.PI * 2);
          ctx.fill();

          const barW = Math.round(intensity * Math.min(54, width - screenX - 42));
          ctx.fillStyle = col;
          ctx.globalAlpha = 0.7;
          ctx.fillRect(screenX + 18, sy - 4, barW, 8);
          ctx.globalAlpha = 1;

          ctx.fillStyle = '#E2E8F0';
          ctx.font = '600 10px ui-monospace, Consolas, monospace';
          ctx.textAlign = 'left';
          ctx.fillText(`m=${ord.order}`, screenX + 22 + barW, sy + 3);
        }
      }

      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Решётка (${linesPerMm} штр/мм)`, gratingX, height - 8);
      ctx.fillText(`Экран · ${screenDistanceM.toFixed(2)} м`, screenX + 10, height - 8);
    };

    draw();
    const obs = new ResizeObserver(draw);
    obs.observe(container);
    return () => obs.disconnect();
  }, [wavelengthNm, linesPerMm, screenDistanceM, isWhiteLight, showRays, res]);

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    if (presetId === 'red-650') {
      setIsWhiteLight(false);
      setWavelengthNm(650);
      setLinesPerMm(500);
      setScreenDistanceM(0.5);
    } else if (presetId === 'white') {
      setIsWhiteLight(true);
      setLinesPerMm(500);
      setScreenDistanceM(0.5);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            overlayLabel="Лучи"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              setMode(m);
              if (m === 'labwork') setIsWhiteLight(false);
            }}
            presets={DIFF_PRESETS}
            onApplyPreset={handleApplyPreset}
            showVectors={showRays}
            onToggleVectors={() => setShowRays((v) => !v)}
            onReset={() => handleApplyPreset('red-650')}
          />

          <div ref={containerRef} className="min-h-[370px] flex-1 lg:min-h-[430px]">
            <canvas ref={canvasRef} className="block h-full w-full cursor-ew-resize touch-none"
              aria-label="Перетащите экран. Расстояние также можно задать ползунком."
              onPointerDown={event => {
                const box = event.currentTarget.getBoundingClientRect();
                const grating = Math.round(box.width * .28);
                const screen = grating + (box.width - 80 - grating) * screenDistanceM / 1.5;
                const offset = event.clientX - box.left - screen;
                if (Math.abs(offset) > 22) return;
                screenDrag.current = offset;
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={event => {
                if (screenDrag.current === null || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
                const box = event.currentTarget.getBoundingClientRect();
                const grating = Math.round(box.width * .28);
                const distance = (event.clientX - box.left - grating - screenDrag.current) * 1.5 / (box.width - 80 - grating);
                setScreenDistanceM(Math.max(.2, Math.min(1.5, Math.round(distance * 20) / 20)));
              }}
              onLostPointerCapture={() => { screenDrag.current = null; }}
            />
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Период d</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {res.periodUm.toFixed(2)} мкм
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Макс. порядок</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                m = {res.maxOrder}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">1-й максимум x₁</div>
              <div className="font-mono-tech text-sm font-bold text-red-600">
                {firstOrder ? `±${firstOrder.positionCm.toFixed(1)} см` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Угол θ₁</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {firstOrder ? `${firstOrder.thetaDeg.toFixed(1)}°` : '—'}
              </div>
            </div>
          </div>
        </section>
      </div>

      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Sparkles className="h-4 w-4 text-sky-600" />
              Параметры решётки
            </h3>
            <p className="text-sm text-slate-700">Перетащите экран вдоль скамьи мышью или пальцем.</p>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={isWhiteLight}
                onChange={(e) => setIsWhiteLight(e.target.checked)}
                className="accent-sky-600"
              />
              Белый свет
            </label>
          </div>

          <div className="space-y-3 text-xs">
            {!isWhiteLight && (
              <div>
                <div className="mb-1 flex justify-between font-semibold">
                  <span>Длина волны λ (нм)</span>
                  <span className="font-mono-tech text-red-600">{wavelengthNm} нм</span>
                </div>
                <input
                  type="range"
                  min={380}
                  max={760}
                  step={10}
                  value={wavelengthNm}
                  onChange={(e) => setWavelengthNm(Number(e.target.value))}
                  className="w-full accent-red-600"
                />
              </div>
            )}

            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <label htmlFor="grating-density">Штрихов на миллиметр</label>
                <span className="font-mono-tech text-sky-700">{linesPerMm} штр/мм · d={res.periodUm.toFixed(2)} мкм</span>
              </div>
              <input
                type="range"
                id="grating-density"
                min={100}
                max={1000}
                step={50}
                value={linesPerMm}
                onChange={(e) => setLinesPerMm(Number(e.target.value))}
                className="w-full accent-sky-600"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                {[100, 300, 600, 1000].map((density) => (
                  <button key={density} type="button" aria-pressed={linesPerMm === density}
                    onClick={() => setLinesPerMm(density)}
                    className="rounded-md border border-slate-300 px-2 py-1 aria-pressed:border-sky-700 aria-pressed:bg-sky-50 aria-pressed:text-sky-800">
                    {density} штр/мм
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Расстояние до экрана L (м)</span>
                <span className="font-mono-tech text-emerald-700">
                  {screenDistanceM.toFixed(2)} м
                </span>
              </div>
              <input
                type="range"
                min={0.2}
                max={1.5}
                step={0.05}
                value={screenDistanceM}
                onChange={(e) => setScreenDistanceM(Number(e.target.value))}
                className="w-full accent-emerald-600"
              />
            </div>
          </div>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Период решётки',
                symbolic: 'd = 10⁻³ / N',
                substituted: `10⁻³ / ${linesPerMm}`,
                result: `${res.periodUm.toFixed(2)} мкм`,
                accentClass: 'text-sky-700',
              },
              {
                label: '2. Условие максимума',
                symbolic: 'd · sin θ₁ = λ',
                substituted: firstOrder ? `${res.periodUm.toFixed(2)}·sin(${firstOrder.thetaDeg.toFixed(1)}°)` : 'нет',
                result: `${wavelengthNm} нм`,
                accentClass: 'text-emerald-600',
              },
            ]}
          />
        ) : (
          <LabWorkPanel
            goal="Определить длину волны света λ с помощью дифракционной решётки."
            steps={[
              'Задайте решётку N = 500 штр/мм (d = 2 мкм) и L = 0.50 м.',
              'Снимите положение 1-го максимума x₁ на экране.',
              'Вычислите λ = d·x₁ / √(L² + x₁²) (в нм) и проверьте ответ.',
            ]}
            targetLabel="Длина волны λ"
            targetUnit="нм"
            referenceValue={wavelengthNm}
            tolerancePercent={5}
            hintText="Умножьте d (2000 нм) на sin(θ₁) = x₁ / √(L² + x₁²)."
          />
        )}
      </aside>
    </div>
  );
};
