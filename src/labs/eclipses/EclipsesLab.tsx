import React, { useEffect, useRef, useState } from 'react';
import { Moon } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computeEclipse } from '../../physics/eclipses';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';

const ECLIPSE_PRESETS: LabPreset[] = [
  {
    id: 'total',
    label: 'Полное затмение',
    description: 'Новолуние, θL=0.28° > θS=0.266°, смещение δ=0°',
  },
  {
    id: 'annular',
    label: 'Кольцеобразное',
    description: 'Луна дальше от Земли (θL=0.24° < θS=0.266°): видно огненное кольцо',
  },
  {
    id: 'full-moon',
    label: 'Полнолуние (180°)',
    description: 'Освещённость диска Луны 100%',
  },
];

export const EclipsesLab: React.FC = () => {
  const [mode, setMode] = useState<LabMode>('free');
  const [phaseDeg, setPhaseDeg] = useState<number>(0);
  const [moonRadiusDeg, setMoonRadiusDeg] = useState<number>(0.28);
  const [sunRadiusDeg] = useState<number>(0.266);
  const [offsetDeg, setOffsetDeg] = useState<number>(0);
  const [showLabels, setShowLabels] = useState<boolean>(true);

  const res = computeEclipse({ phaseDeg, moonRadiusDeg, sunRadiusDeg, offsetDeg });

  const containerRef = useRef<HTMLDivElement | null>(null);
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
      const height = Math.max(340, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      ctx.fillStyle = '#0B1324';
      ctx.fillRect(0, 0, width, height);

      const leftCx = Math.round(width * 0.32);
      const rightCx = Math.round(width * 0.72);
      const cy = Math.round(height * 0.52);

      // Left: Lunar Phase view (0° = New Moon dark, 180° = Full Moon bright)
      const rMoonView = 52;
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(leftCx, cy, rMoonView, 0, Math.PI * 2);
      ctx.fill();

      const f = res.illuminatedFraction;
      if (f >= 0.98) {
        ctx.fillStyle = '#E2E8F0';
        ctx.beginPath();
        ctx.arc(leftCx, cy, rMoonView, 0, Math.PI * 2);
        ctx.fill();
      } else if (f > 0.02) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(leftCx, cy, rMoonView, 0, Math.PI * 2);
        ctx.clip();

        // Lit half-circle (right for waxing 0..180, left for waning 180..360)
        ctx.fillStyle = '#E2E8F0';
        ctx.beginPath();
        if (phaseDeg <= 180) {
          ctx.arc(leftCx, cy, rMoonView, -Math.PI / 2, Math.PI / 2);
        } else {
          ctx.arc(leftCx, cy, rMoonView, Math.PI / 2, (3 * Math.PI) / 2);
        }
        ctx.closePath();
        ctx.fill();

        // Terminator ellipse: bright if gibbous (f > 0.5), dark if crescent (f < 0.5)
        const rx = Math.abs(Math.cos((phaseDeg * Math.PI) / 180)) * rMoonView;
        ctx.fillStyle = f >= 0.5 ? '#E2E8F0' : '#1E293B';
        ctx.beginPath();
        ctx.ellipse(leftCx, cy, rx, rMoonView, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.fillStyle = '#94A3B8';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Фаза Луны (${phaseDeg}° • ${(res.illuminatedFraction * 100).toFixed(0)}%)`, leftCx, cy + rMoonView + 24);

      // Right: Solar Eclipse Observer View
      const pxPerDeg = 180;
      const sunR = sunRadiusDeg * pxPerDeg;
      const moonR = moonRadiusDeg * pxPerDeg;

      ctx.fillStyle = '#FBBF24';
      ctx.beginPath();
      ctx.arc(rightCx, cy, sunR, 0, Math.PI * 2);
      ctx.fill();

      if (phaseDeg <= 15 || phaseDeg >= 345) {
        ctx.fillStyle = '#0B1324';
        ctx.beginPath();
        ctx.arc(rightCx + offsetDeg * pxPerDeg, cy, moonR, 0, Math.PI * 2);
        ctx.fill();
      }

      if (showLabels) {
        ctx.fillStyle = '#F8FAFC';
        ctx.fillText(res.eclipseLabel, rightCx, cy + Math.max(sunR, moonR) + 28);
      }
    };

    draw();
    const obs = new ResizeObserver(draw);
    obs.observe(container);
    return () => obs.disconnect();
  }, [phaseDeg, moonRadiusDeg, sunRadiusDeg, offsetDeg, showLabels, res]);

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    if (presetId === 'total') {
      setPhaseDeg(0);
      setMoonRadiusDeg(0.28);
      setOffsetDeg(0);
    } else if (presetId === 'annular') {
      setPhaseDeg(0);
      setMoonRadiusDeg(0.24);
      setOffsetDeg(0);
    } else if (presetId === 'full-moon') {
      setPhaseDeg(180);
      setOffsetDeg(0.4);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            gradeLabel="11 класс • Астрономия"
            title="17. Фазы Луны и солнечные затмения"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              setMode(m);
            }}
            presets={ECLIPSE_PRESETS}
            onApplyPreset={handleApplyPreset}
            showVectors={showLabels}
            onToggleVectors={() => setShowLabels((v) => !v)}
            onReset={() => handleApplyPreset('total')}
          />

          <div ref={containerRef} className="min-h-[370px] flex-1 lg:min-h-[430px]">
            <canvas ref={canvasRef} className="block h-full w-full" />
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Освещённость</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {(res.illuminatedFraction * 100).toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Радиус Луны θL</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {moonRadiusDeg.toFixed(3)}°
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Порог контакта</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {res.contactThresholdDeg.toFixed(3)}°
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Тип затмения</div>
              <div className="text-xs font-bold text-slate-800">{res.eclipseLabel}</div>
            </div>
          </div>
        </section>
      </div>

      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Moon className="h-4 w-4 text-sky-600" />
            Геометрия Луны и Солнца
          </h3>
          <div className="space-y-3 text-xs">
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Угол фазы (°)</span>
                <span className="font-mono-tech text-sky-700">{phaseDeg}°</span>
              </div>
              <input
                type="range"
                min={0}
                max={360}
                step={5}
                value={phaseDeg}
                onChange={(e) => setPhaseDeg(Number(e.target.value))}
                className="w-full accent-sky-600"
              />
            </div>
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Угловой радиус Луны θL (°)</span>
                <span className="font-mono-tech text-slate-800">{moonRadiusDeg.toFixed(3)}°</span>
              </div>
              <input
                type="range"
                min={0.23}
                max={0.29}
                step={0.005}
                value={moonRadiusDeg}
                onChange={(e) => setMoonRadiusDeg(Number(e.target.value))}
                className="w-full accent-sky-600"
              />
            </div>
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Смещение центров δ (°)</span>
                <span className="font-mono-tech text-emerald-700">{offsetDeg.toFixed(2)}°</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.6}
                step={0.02}
                value={offsetDeg}
                onChange={(e) => setOffsetDeg(Number(e.target.value))}
                className="w-full accent-emerald-600"
              />
            </div>
          </div>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Освещённая доля диска',
                symbolic: 'F = (1 − cos φ) / 2',
                substituted: `(1 − cos(${phaseDeg}°)) / 2`,
                result: `${(res.illuminatedFraction * 100).toFixed(1)}%`,
                accentClass: 'text-sky-700',
              },
              {
                label: '2. Порог касания дисков',
                symbolic: 'δконт = θL + θS',
                substituted: `${moonRadiusDeg.toFixed(3)} + ${sunRadiusDeg.toFixed(3)}`,
                result: `${res.contactThresholdDeg.toFixed(3)}°`,
                accentClass: 'text-emerald-600',
              },
            ]}
          />
        ) : (
          <LabWorkPanel
            goal="Определить порог углового смещения δконт, при котором начинается частичное солнечное затмение."
            steps={[
              'Установите фазу новолуния (0°) и θL = 0.28°, θS = 0.266°.',
              'Увеличивайте смещение δ до момента исчезновения контакта дисков.',
              'Вычислите сумму угловых радиусов θL + θS и проверьте ответ.',
            ]}
            targetLabel="Порог контакта δконт"
            targetUnit="°"
            referenceValue={res.contactThresholdDeg}
            tolerancePercent={4}
            hintText="Сложите видимые угловые радиусы Луны и Солнца."
          />
        )}
      </aside>
    </div>
  );
};
