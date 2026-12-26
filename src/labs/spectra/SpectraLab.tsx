import React, { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computeHydrogenTransition, energyLevelEv } from '../../physics/spectra';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';

const SPECTRA_PRESETS: LabPreset[] = [
  {
    id: 'h-alpha',
    label: 'Hα: 3 → 2 (656 нм, красный)',
    description: 'Первая линия серии Бальмера в видимом спектре',
  },
  {
    id: 'h-beta',
    label: 'Hβ: 4 → 2 (486 нм, голубой)',
    description: 'Вторая линия серии Бальмера',
  },
  {
    id: 'lyman-uv',
    label: 'Невидимый УФ: 2 → 1 (121.6 нм)',
    description: 'Серия Лаймана: ультрафиолет, невидимый глазу',
  },
];

export const SpectraLab: React.FC = () => {
  const [mode, setMode] = useState<LabMode>('free');
  const [nFrom, setNFrom] = useState<number>(3);
  const [nTo, setNTo] = useState<number>(2);
  const [showLabels, setShowLabels] = useState<boolean>(true);

  const transition = computeHydrogenTransition(nFrom, nTo);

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
      const height = Math.max(360, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // A spectrometer display, not a photograph of an atom. Frame and
      // rulings keep the scale legible even on a narrow screen.
      const outer=ctx.createLinearGradient(0,0,0,height);outer.addColorStop(0,'#314856');outer.addColorStop(1,'#142934');
      ctx.fillStyle=outer;ctx.fillRect(0,0,width,height);
      ctx.fillStyle='#203541';ctx.strokeStyle='#506776';ctx.lineWidth=1;
      ctx.beginPath();ctx.roundRect(8,8,width-16,height-16,15);ctx.fill();ctx.stroke();
      const screen=ctx.createLinearGradient(0,40,0,height-16);screen.addColorStop(0,'#12283a');screen.addColorStop(1,'#071523');
      ctx.fillStyle=screen;ctx.strokeStyle='#102330';ctx.beginPath();ctx.roundRect(16,39,width-32,height-56,10);ctx.fill();ctx.stroke();
      ctx.fillStyle='#a8c8d9';ctx.font='700 10px system-ui,sans-serif';ctx.textAlign='left';
      ctx.fillText('СПЕКТРОСКОП • ВОДОРОД',24,27);
      ctx.fillStyle='#58b4c4';ctx.beginPath();ctx.arc(width-25,23,3.2,0,2*Math.PI);ctx.fill();
      // Equal spacing is explicit: real levels converge toward ionization.
      const leftX=width<360?50:66;
      const rightX=width-(width<360?76:98);
      const levelToY=(n:number):number=>height-139-((n-1)/5)*(height-222);
      ctx.strokeStyle='rgba(116,156,181,.11)';ctx.lineWidth=1;
      for(let x=leftX;x<=rightX;x+=Math.max(22,(rightX-leftX)/12)){ctx.beginPath();ctx.moveTo(x,levelToY(6)-9);ctx.lineTo(x,levelToY(1)+9);ctx.stroke();}
      for (let n = 1; n <= 6; n++) {
        const y = levelToY(n);
        const isActive = n === nFrom || n === nTo;
        ctx.strokeStyle = isActive ? '#64c9ec' : 'rgba(159, 187, 205, .49)';
        ctx.lineWidth = isActive ? 2.4 : 1.1;
        if(isActive){ctx.save();ctx.fillStyle='rgba(65,177,218,.10)';ctx.fillRect(leftX,y-8,rightX-leftX,16);ctx.restore();}
        ctx.beginPath();
        ctx.moveTo(leftX, y);
        ctx.lineTo(rightX, y);
        ctx.stroke();

        ctx.fillStyle = isActive ? '#F8FAFC' : '#94A3B8';
        ctx.font = '600 10.5px ui-monospace, Consolas, monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`n=${n}`, leftX - 8, y + 3);
        ctx.textAlign = 'left';
        ctx.fillText(`${energyLevelEv(n).toFixed(2)} эВ`, rightX + 8, y + 3);
      }

      // Transition arrow
      const yFrom = levelToY(nFrom);
      const yTo = levelToY(nTo);
      const arrowX = Math.round((leftX + rightX) / 2);

      ctx.strokeStyle = transition.colorHex;
      ctx.fillStyle = transition.colorHex;
      ctx.lineWidth = 3.2;
      ctx.shadowColor=transition.colorHex;ctx.shadowBlur=8;
      ctx.beginPath();
      ctx.moveTo(arrowX, yFrom);
      ctx.lineTo(arrowX, yTo);
      ctx.stroke();

      const dir = yTo > yFrom ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(arrowX, yTo);
      ctx.lineTo(arrowX - 6, yTo - dir * 10);
      ctx.lineTo(arrowX + 6, yTo - dir * 10);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur=0;

      if (showLabels) {
        ctx.fillStyle = '#CBD5E1';
        ctx.font = '600 10.5px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Уровни энергии (расстояния не в масштабе)', width / 2, 57, width - 42);
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '700 11.5px system-ui, sans-serif';
        ctx.fillText(transition.process === 'emission' ? 'Излучение фотона' : 'Поглощение фотона', width / 2, height - 117);
        ctx.fillText(`${transition.seriesName} • λ = ${transition.wavelengthNm.toFixed(1)} нм`,
          width / 2, height - 101, width - 28);
      }

      // Bottom spectroscope scale (380..750 nm)
      const specTop=height-81;
      const specW=width-68;
      const specX=34;
      const spectrum=ctx.createLinearGradient(specX,0,specX+specW,0);
      // Stops correspond to wavelengths, not equal color blocks.
      for(const [nm,c] of [[380,'#3f1b87'],[420,'#6343de'],[450,'#3656df'],[480,'#2097e8'],[505,'#21bbad'],[540,'#22b940'],[575,'#e6d334'],[600,'#f69a28'],[640,'#e74631'],[750,'#731727']] as const) spectrum.addColorStop((nm-380)/370,c);
      ctx.fillStyle='#142c3a';ctx.beginPath();ctx.roundRect(specX-7,specTop-5,specW+14,50,6);ctx.fill();

      ctx.fillStyle = '#020617';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.5;
      ctx.fillRect(specX,specTop,specW,23);
      ctx.strokeRect(specX,specTop,specW,23);
      ctx.fillStyle=spectrum;ctx.fillRect(specX,specTop+28,specW,7);


      if (transition.wavelengthNm >= 380 && transition.wavelengthNm <= 750) {
        const absorption = transition.process === 'absorption';
        if (absorption) {
          ctx.fillStyle=spectrum;
          ctx.fillRect(specX+1,specTop+1,specW-2,21);
        }
        const lineX = specX + ((transition.wavelengthNm - 380) / (750 - 380)) * specW;
        ctx.strokeStyle = absorption ? '#020617' : transition.colorHex;
        ctx.lineWidth = 2.8;
        if(!absorption){ctx.shadowColor=transition.colorHex;ctx.shadowBlur=9;}
        ctx.beginPath();
        ctx.moveTo(lineX, specTop + 2);
        ctx.lineTo(lineX, specTop + 21);
        ctx.stroke();ctx.shadowBlur=0;
      } else {
        ctx.fillStyle='#b4c8d5';ctx.font='600 10.5px system-ui,sans-serif';ctx.textAlign='center';
        ctx.fillText(transition.rangeLabel,width/2,specTop+15,specW-10);
      }
      // A separate reference ribbon is calibrated in nanometres. It does
      // not pretend that an infrared/UV transition is a visible line.
      ctx.fillStyle='#c0cfdb';ctx.font='500 9.2px ui-monospace,monospace';ctx.textAlign='center';
      for(const nm of [380,450,550,650,750]){
        const x=specX+(nm-380)/370*specW;ctx.strokeStyle='#abc5cf';ctx.lineWidth=.7;
        ctx.beginPath();ctx.moveTo(x,specTop+35);ctx.lineTo(x,specTop+39);ctx.stroke();
        ctx.fillText(nm===750?'750 нм':String(nm),x,specTop+51,36);
      }
    };

    draw();
    const obs = new ResizeObserver(draw);
    obs.observe(container);
    return () => obs.disconnect();
  }, [nFrom, nTo, showLabels, transition]);

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    if (presetId === 'h-alpha') {
      setNFrom(3);
      setNTo(2);
    } else if (presetId === 'h-beta') {
      setNFrom(4);
      setNTo(2);
    } else if (presetId === 'lyman-uv') {
      setNFrom(2);
      setNTo(1);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            gradeLabel="11 класс • Атомная физика"
            title="20. Спектр атома водорода (постулаты Бора)"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              setMode(m);
              if (m === 'labwork') handleApplyPreset('h-alpha');
            }}
            presets={SPECTRA_PRESETS}
            onApplyPreset={handleApplyPreset}
            vectorLabel="Подписи"
            showVectors={showLabels}
            onToggleVectors={() => setShowLabels((v) => !v)}
            onReset={() => handleApplyPreset('h-alpha')}
          />

          <div ref={containerRef} className="min-h-[380px] flex-1 lg:min-h-[430px]">
            <canvas ref={canvasRef} className="block h-full w-full" role="img" aria-label="Схема энергетических уровней водорода и спектральной линии" />
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Переход</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                n={nFrom} → n={nTo}
                <p className="mt-0.5 text-[11px] font-medium text-slate-600">{transition.process === 'emission' ? 'Излучение' : 'Поглощение'}</p>
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Энергия фотона ΔE</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {transition.energyEv.toFixed(2)} эВ
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Длина волны λ</div>
              <div className="font-mono-tech text-sm font-bold text-red-600">
                {transition.wavelengthNm.toFixed(1)} нм
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Диапазон</div>
              <div className="text-xs font-bold text-slate-800">{transition.rangeLabel}</div>
            </div>
          </div>
        </section>
      </div>

      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Sparkles className="h-4 w-4 text-sky-600" />
            Выбор уровней энергии
          </h3>
          <div className="space-y-3 text-xs">
            <div>
              <div className="mb-1 font-semibold text-slate-700">Начальный уровень (n₁):</div>
              <div className="grid grid-cols-6 gap-1">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`Начальный уровень ${n}`}
                    aria-pressed={n === nFrom}
                    disabled={n === nTo || (mode === 'labwork' && n <= nTo)}
                    onClick={() => {
                      labAudio.playClick();
                      setNFrom(n);
                    }}
                    className={`rounded border py-1 font-semibold ${
                      nFrom === n
                        ? 'border-sky-600 bg-sky-600 text-white'
                        : (n === nTo || (mode === 'labwork' && n <= nTo))
                          ? 'border-slate-100 bg-slate-50 text-slate-300'
                          : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1 font-semibold text-slate-700">Конечный уровень (n₂):</div>
              <div className="grid grid-cols-6 gap-1">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`Конечный уровень ${n}`}
                    aria-pressed={n === nTo}
                    disabled={n === nFrom || (mode === 'labwork' && n >= nFrom)}
                    onClick={() => {
                      labAudio.playClick();
                      setNTo(n);
                    }}
                    className={`rounded border py-1 font-semibold ${
                      nTo === n
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : (n === nFrom || (mode === 'labwork' && n >= nFrom))
                          ? 'border-slate-100 bg-slate-50 text-slate-300'
                          : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Разность энергий',
                symbolic: 'ΔE = |−13.6/n₁² − (−13.6/n₂²)|',
                substituted: `|${energyLevelEv(nFrom).toFixed(2)} − (${energyLevelEv(nTo).toFixed(2)})|`,
                result: `${transition.energyEv.toFixed(2)} эВ`,
                accentClass: 'text-emerald-600',
              },
              {
                label: '2. Длина волны фотона',
                symbolic: 'λ = hc / ΔE',
                substituted: `1239.8 / ${transition.energyEv.toFixed(2)}`,
                result: `${transition.wavelengthNm.toFixed(1)} нм`,
                accentClass: 'text-sky-700',
              },
            ]}
          />
        ) : (
          <LabWorkPanel
            goal="Вычислить длину волны фотона λ, излучаемого атомом водорода при переходе между уровнями."
            steps={[
              'Выберите переход с верхнего уровня на нижний, например n = 3 → n = 2 (линия Hα).',
              `Вычислите ΔE = E(${nFrom}) − E(${nTo}) в электрон-вольтах.`,
              'Найдите λ = 1239.8 / ΔE (в нм) и проверьте ответ.',
            ]}
            targetLabel="Длина волны фотона λ"
            targetUnit="нм"
            referenceValue={transition.wavelengthNm}
            tolerancePercent={5}
            hintText="Используйте формулу λ (нм) = 1239.84 / ΔE (эВ)."
          />
        )}
      </aside>
    </div>
  );
};
