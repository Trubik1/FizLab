import { bench, cable, flange, glass, glassHighlight, gradient, metal, metalBase, readout, round, screw } from '../thermoVisual';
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

      const compact = width<500;
      bench(ctx,width,height,height-84);
      const assemblyW=compact?Math.min(260,width-18):Math.min(478,width-36);
      const left=(width-assemblyW)/2;
      const boxW=Math.round(assemblyW*.58), boxH=Math.min(248,height-128);
      const boxX=left+10, boxY=Math.max(18,(height-boxH-62)/2);
      const boxBottom=boxY+boxH;

      // Chamber on an anodised base, sealed glass and machined corner fittings.
      metalBase(ctx,boxX-8,boxBottom+39,boxW+16,15);
      round(ctx,boxX-3,boxBottom-2,boxW+6,45,5,gradient(ctx,0,boxBottom,0,boxBottom+43,[[0,'#7d909a'],[.3,'#4e6875'],[1,'#344d59']]),'#304650');
      glass(ctx,boxX,boxY,boxW,boxH,6);
      ctx.save();ctx.beginPath();ctx.rect(boxX+6,boxY+6,boxW-12,boxH-12);ctx.clip();
      ctx.fillStyle=gradient(ctx,0,boxY,0,boxBottom,[[0,'rgba(173,207,223,.04)'],[1,`rgba(137,194,215,${.04+cur.res.effectiveRhAtPlatePct/100*.14})`]]);
      ctx.fillRect(boxX,boxY,boxW,boxH);

      const visibleCount=Math.max(2,Math.round(cur.res.absoluteHumidityGm3/52*dotsRef.current.length));
      for(let i=0;i<visibleCount;i++) {
        const d=dotsRef.current[i],x=boxX+12+d.x*(boxW-24),y=boxY+18+d.y*(boxH-80);
        ctx.fillStyle=gradient(ctx,x-2,y-2,x+2,y+2,[[0,'rgba(244,254,255,.8)'],[.35,'rgba(80,149,173,.72)'],[1,'rgba(43,112,145,.67)']]);
        ctx.beginPath();ctx.arc(x,y,2.6,0,Math.PI*2);ctx.fill();
      }

      // Cold polished mirror on a Peltier module (shown in cross-section).
      const plateY=boxBottom-49, plateLeft=boxX+13, plateW=boxW-26;
      round(ctx,plateLeft,plateY+11,plateW,14,1,gradient(ctx,plateLeft,0,plateLeft+plateW,0,[[0,'#707c84'],[.28,'#c2cdd0'],[.8,'#879da6'],[1,'#4a616d']]),'#6c8791');
      for(let i=1;i<Math.floor(plateW/9);i++){ctx.fillStyle=i%2?'#b1c5cb':'#4b7587';ctx.fillRect(plateLeft+i*9,plateY+14,5,10);}
      round(ctx,plateLeft,plateY,plateW,11,2,gradient(ctx,0,plateY,0,plateY+11,[[0,'#f2f9f9'],[.3,'#a7bac1'],[.52,'#d9e7e9'],[1,'#657f8a']]),'#8198a2');
      ctx.fillStyle='rgba(255,255,255,.84)';ctx.fillRect(plateLeft+3,plateY+2,plateW-6,1);
      // Frost is not implied: transparent bead highlights indicate liquid condensation only.
      if(cur.res.hasCondensation) {
        const dropCount=Math.min(24,Math.max(5,Math.round((cur.res.dewPointC-cur.plateTempC)*3)));
        for(let i=0;i<dropCount;i++){
          const dx=plateLeft+7+((i*43+3)%(plateW-14)),r=3.6+(i%4)*.61, dy=plateY-r*.70;
          const bead=ctx.createRadialGradient(dx-r*.28,dy-r*.36,.35,dx,dy,r+1);
          bead.addColorStop(0,'rgba(255,255,255,.99)');bead.addColorStop(.45,'rgba(174,226,239,.92)');bead.addColorStop(1,'rgba(67,135,163,.87)');
          ctx.fillStyle=bead;ctx.strokeStyle='#638fa3';ctx.lineWidth=.55;
          ctx.beginPath();ctx.ellipse(dx,dy,r,r*.79,0,0,Math.PI*2);ctx.fill();ctx.stroke();
        }
      }
      ctx.restore();

      // Front glass reflection and welded seals (not filled with liquid).
      glassHighlight(ctx,boxX,boxY,boxW,boxH);
      flange(ctx,boxX-3,boxY-3,boxW+6,10);
      flange(ctx,boxX-3,boxBottom-7,boxW+6,12);
      for(const x of [boxX+10,boxX+boxW-10]){
        screw(ctx,x,boxY+14,3); screw(ctx,x,boxBottom-16,3);
      }
      const baseCenter=boxX+boxW/2;
      round(ctx,baseCenter-37,boxBottom+11,74,22,3,'#182e37','#66828c');
      round(ctx,baseCenter-31,boxBottom+14,62,16,2,'#c7dce0');
      ctx.fillStyle='#254451';ctx.font='700 10.5px ui-monospace,Consolas,monospace';ctx.textAlign='center';ctx.fillText(`${cur.plateTempC.toFixed(1)} °C`,baseCenter,boxBottom+26);
      if(!compact && cur.showLabels){
        ctx.fillStyle='#3a5866';ctx.font='600 10px system-ui,sans-serif';ctx.fillText('ТЕМПЕРАТУРА ЗЕРКАЛА',baseCenter,boxBottom+71);
      }

      // Right side: room-temperature probe and local hygrometer, wired into chamber.
      const gaugeW=compact?78:116,gaugeX=left+assemblyW-gaugeW+3,gaugeY=boxY+32;
      if(cur.showLabels&&gaugeX+gaugeW<=width-4){
        const sx=boxX+boxW-1;
        // Probe leads enter near the cold mirror and in the room-air zone respectively.
        const rhY=boxBottom-59,airY=boxY+38;
        cable(ctx,sx,rhY,gaugeX,gaugeY+31);
        cable(ctx,sx,airY,gaugeX,gaugeY+97,'#bd8063');
        round(ctx,sx-3,rhY-4,8,8,2,metal(ctx,sx-3,8),'#708793',.8);
        round(ctx,sx-3,airY-4,8,8,2,metal(ctx,sx-3,8),'#708793',.8);
        readout(ctx,gaugeX,gaugeY,gaugeW,'RH У ЗЕРКАЛА',`${cur.res.effectiveRhAtPlatePct.toFixed(0)}%`);
        readout(ctx,gaugeX,gaugeY+66,gaugeW,'T ВОЗДУХА',`${cur.initialTempC} °C`,'#d2ae80');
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
