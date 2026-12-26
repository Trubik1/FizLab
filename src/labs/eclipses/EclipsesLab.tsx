import React, { useEffect, useRef, useState } from 'react';
import { Moon } from 'lucide-react';
import { drawCorona, drawDisk, makeMoon, makeSky, makeSun } from '../astronomy/skyVisuals';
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

    const moonTexture=makeMoon(), sunTexture=makeSun();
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

      ctx.drawImage(makeSky(width,height),0,0,width,height);
      const leftCx=Math.round(width*.25),rightCx=Math.round(width*.75),cy=Math.round(height*.50);
      const rMoonView=Math.min(width*.165,height*.23,104);
      // Realistic lunar surface within the exact geometric phase mask.
      ctx.textAlign='center';ctx.font='700 12px system-ui,sans-serif';ctx.fillStyle='#d7e7f1';
      ctx.fillText('Фаза Луны',leftCx,28,width/2-20);
      ctx.fillText('Вид на Солнце',rightCx,28,width/2-20);
      ctx.strokeStyle='rgba(128,174,194,.28)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(width/2,13);ctx.lineTo(width/2,height-13);ctx.stroke();
      drawDisk(ctx,moonTexture,leftCx,cy,rMoonView,.19);
      const f=res.illuminatedFraction;
      const rx=Math.max(0.001,Math.abs(1-2*f))*rMoonView;
      if(f>=.999999)drawDisk(ctx,moonTexture,leftCx,cy,rMoonView);
      else if(f>.000001){
        ctx.save();ctx.beginPath();
        if(phaseDeg<=180)ctx.arc(leftCx,cy,rMoonView,-Math.PI/2,Math.PI/2);
        else ctx.arc(leftCx,cy,rMoonView,Math.PI/2,Math.PI*1.5);
        ctx.closePath();ctx.clip();drawDisk(ctx,moonTexture,leftCx,cy,rMoonView);ctx.restore();
        ctx.save();ctx.beginPath();ctx.ellipse(leftCx,cy,rx,rMoonView,0,0,Math.PI*2);ctx.clip();
        drawDisk(ctx,moonTexture,leftCx,cy,rMoonView,f>=.5?1:.19);ctx.restore();
      }
      ctx.strokeStyle='rgba(161,189,203,.22)';ctx.lineWidth=.6;
      ctx.beginPath();ctx.arc(leftCx,cy,rMoonView,0,Math.PI*2);ctx.stroke();

      if (showLabels) {
        ctx.fillStyle = '#CBD5E1';
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`φ = ${phaseDeg.toFixed(2)}°`, leftCx, Math.min(height-40,cy+rMoonView+24));
        ctx.fillText(`Освещено ${(res.illuminatedFraction * 100).toFixed(2)}%`, leftCx, Math.min(height-24,cy+rMoonView+40),width/2-16);
      }

      // Magnified sky view, clipped to its own panel. Only the solar disk
      // and an actually nearby lunar silhouette are drawn here.
      const pxPerDeg = Math.min(height * .98, width / 4 / .68);
      const sunR = sunRadiusDeg * pxPerDeg;
      const moonR = moonRadiusDeg * pxPerDeg;
      ctx.save();
      ctx.beginPath();
      ctx.rect(width / 2 + 4, 52, width / 2 - 8, Math.max(0, height - 100));
      ctx.clip();
      if(res.eclipseType==='total')drawCorona(ctx,rightCx,cy,sunR);
      else {
        const glow=ctx.createRadialGradient(rightCx,cy,sunR*.96,rightCx,cy,sunR*1.32);
        glow.addColorStop(0,'rgba(244,190,90,.24)');glow.addColorStop(1,'rgba(244,190,90,0)');
        ctx.fillStyle=glow;ctx.beginPath();ctx.arc(rightCx,cy,sunR*1.32,0,Math.PI*2);ctx.fill();
      }
      drawDisk(ctx,sunTexture,rightCx,cy,sunR);
      if (res.centerSeparationDeg < 1.2) {
        const moonX = rightCx + res.longitudeOffsetDeg * pxPerDeg;
        const moonY = cy - offsetDeg * pxPerDeg;
        ctx.fillStyle = '#07121e';
        ctx.strokeStyle = 'rgba(162,185,200,.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();

      if (showLabels) {
        ctx.fillStyle = '#F8FAFC';
        ctx.textAlign = 'center';
        ctx.font = '700 11px system-ui, sans-serif';
        const labels = res.eclipseType === 'none' ? ['Затмения нет'] :
          res.eclipseType === 'total' ? ['Полное', 'солнечное затмение'] :
          res.eclipseType === 'partial' ? ['Частичное', 'солнечное затмение'] :
          ['Кольцеобразное', 'затмение'];
        for (let i = 0; i < labels.length; i++) ctx.fillText(labels[i], rightCx, Math.min(height-39,cy+Math.max(sunR,moonR)+32) + i*15, width / 2 - 20);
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
            vectorLabel="Подписи"
            showVectors={showLabels}
            onToggleVectors={() => setShowLabels((v) => !v)}
            onReset={() => handleApplyPreset('total')}
          />

          <div ref={containerRef} className="min-h-[370px] flex-1 lg:min-h-[430px]">
            <canvas ref={canvasRef} className="block h-full w-full" role="img" aria-label="Фаза Луны и вид солнечного затмения в увеличенном масштабе" />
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
                <input aria-label="Угол фазы (°)" type="number" min={0} max={360} step={0.01} value={phaseDeg}
                  onChange={(e) => setPhaseDeg(Math.max(0, Math.min(360, Number(e.target.value))))}
                  className="w-24 rounded border border-slate-200 px-2 py-0.5 text-right font-mono-tech text-sky-700" />
              </div>
              <input aria-label="Угол фазы — ползунок"
                type="range"
                min={0}
                max={360}
                step={0.1}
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
              <input aria-label="Угловой радиус Луны"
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
                <span>Поперечное смещение β (°)</span>
                <span className="font-mono-tech text-emerald-700">{offsetDeg.toFixed(3)}°</span>
              </div>
              <input aria-label="Поперечное смещение, градусы"
                type="range"
                min={0}
                max={0.6}
                step={0.002}
                value={offsetDeg}
                onChange={(e) => setOffsetDeg(Number(e.target.value))}
                className="w-full accent-emerald-600"
              />
            </div>
          </div>
          <p className="mt-3 text-xs text-slate-600">Видимое расстояние центров d ≈ {(res.centerSeparationDeg).toFixed(3)}°. Рядом с новолунием геометрия рассчитана в приближении малых углов. Для тонкой настройки φ используй числовое поле.</p>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Освещённая доля диска',
                symbolic: 'F ≈ (1 − cos φ · cos β) / 2',
                substituted: `(1 − cos(${phaseDeg}°) · cos(${offsetDeg}°)) / 2`,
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
              'При φ = 0° увеличивайте поперечное смещение β до момента исчезновения контакта дисков (тогда δ = β).',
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
