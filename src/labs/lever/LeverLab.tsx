import React, { useEffect, useRef, useState } from 'react';
import { Activity, Scale } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computeLever } from '../../physics/lever';
import { labAudio } from '../../utils/sound';
import { laboratoryBench, contactShadow, finishPlate, screwHead, engravedWeight, darkFinish, brassFinish, physicalExtrusion, physicalCylinder, spatialLever } from '../mechanicsScene';
import type { LabMode, LabPreset } from '../types';

const LEVER_PRESETS: LabPreset[] = [
  {
    id: 'balanced',
    label: 'Равновесие (1 кг·1 м = 5 кг·0.2 м)',
    description: 'Оба момента равны 9.81 Н·м — рычаг в горизонтальном равновесии',
  },
  {
    id: 'tilt',
    label: 'Перекос (сдвиг на 0.4 м)',
    description: 'Момент справа в 2 раза больше — рычаг наклоняется',
  },
];

export const LeverLab: React.FC = () => {
  const [mode, setMode] = useState<LabMode>('free');
  const [m1Kg, setM1Kg] = useState<number>(1.0);
  const [l1M, setL1M] = useState<number>(1.0);
  const [m2Kg, setM2Kg] = useState<number>(5.0);
  const [l2M, setL2M] = useState<number>(0.2);
  const [spatial,setSpatial]=useState(true);
  const [cameraTurn,setCameraTurn]=useState(0);
  const [showVectors, setShowVectors] = useState<boolean>(true);

  const metrics = computeLever({ m1Kg, l1M, m2Kg, l2M });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef=useRef({spatial,cameraTurn});
  useEffect(()=>{viewRef.current={spatial,cameraTurn};},[spatial,cameraTurn]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tiltRef = useRef<number>(metrics.targetTiltDeg);
  const targetRef = useRef({ metrics, m1Kg, l1M, m2Kg, l2M, showVectors });

  useEffect(() => {
    targetRef.current = { metrics, m1Kg, l1M, m2Kg, l2M, showVectors };
  }, [metrics, m1Kg, l1M, m2Kg, l2M, showVectors]);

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
    const render = (): void => {
      const cur = targetRef.current;
      tiltRef.current += (cur.metrics.targetTiltDeg - tiltRef.current) * 0.12;

      if(viewRef.current.spatial){spatialLever(ctx,width,height,tiltRef.current,cur.m1Kg,cur.l1M,cur.m2Kg,cur.l2M,cur.metrics.isBalanced,cur.metrics.netMomentNm,cur.showVectors,viewRef.current.cameraTurn);animId=requestAnimationFrame(render);return;}
      laboratoryBench(ctx,width,height);
      const cx = Math.round(width * 0.5);
      const cy = Math.round(height * 0.44);
      const armPx=Math.min(290,Math.round(width*.36));
      const tableY = height - 30;

      // Weighted foot, polished vertical post and rigid triangular bearing.
      const standBaseW=Math.min(150,width*.42);
      contactShadow(ctx,cx+4,tableY+10,standBaseW*.68,14,.24);
      finishPlate(ctx,cx-standBaseW/2,tableY-5,standBaseW,17,darkFinish,5,'#425762',true,width<450?19:31);
      physicalCylinder(ctx,[cx,cy+12],[cx,tableY-4],10,'#b3c5cd');
      physicalExtrusion(ctx,[[cx,cy],[cx-26,cy+58],[cx+26,cy+58]],18,'#708995','#526b78');
      const support=ctx.createLinearGradient(cx-26,cy,cx+27,tableY);
      support.addColorStop(0,'#506B77');support.addColorStop(.5,'#9BAEB6');support.addColorStop(1,'#455C66');
      ctx.fillStyle=support;ctx.strokeStyle='#4D6570';ctx.lineWidth=1.3;
      ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(cx-26,cy+58);ctx.lineTo(cx+26,cy+58);ctx.closePath();ctx.fill();ctx.stroke();
      screwHead(ctx,cx,cy+47,4.5);

      // Rotated beam + calibrated ticks + hanging weights on hooks
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((tiltRef.current * Math.PI) / 180);

      // Duralumin balance beam with a warm engraved measuring strip, through-holes and axis pin.
      finishPlate(ctx,-armPx-12,-11,(armPx+12)*2,22,['#BBCBD2','#EDF3F3','#91A8B2'],4,'#596E78',true,width<450?9:17);
      finishPlate(ctx,-armPx-8,-9,(armPx+8)*2,11,['#EBDCB6','#F7F0D8','#D9C59A'],2,'#A99A75');
      ctx.font='600 8.5px ui-monospace,Consolas,monospace';ctx.textAlign='center';
      for(let tick=-10;tick<=10;tick++){
        const x=tick/10*armPx; const major=tick%2===0;
        ctx.strokeStyle='#766C59';ctx.lineWidth=major?1.1:.7;
        ctx.beginPath();ctx.moveTo(x,-9);ctx.lineTo(x,major?-2:-5);ctx.stroke();
        if(major && (width>=450||tick%4===0||Math.abs(tick)===10)){
          ctx.fillStyle='#435561';ctx.fillText(Math.abs(tick/10).toFixed(tick===0?0:1),x,-15);
        }
        if(major && tick!==0){
          ctx.fillStyle='#6C8390';ctx.beginPath();ctx.arc(x,6,1.7,0,Math.PI*2);ctx.fill();
          ctx.fillStyle='#DCE7EA';ctx.beginPath();ctx.arc(x-.4,5.6,.8,0,Math.PI*2);ctx.fill();
        }
      }
      finishPlate(ctx,-8,-8,16,16,brassFinish,4,'#8C7951',true,5);
      screwHead(ctx,0,0,5);

      // Lever arm distance is measured along the horizontal beam at equilibrium.
      const x1 = -cur.l1M * armPx;
      const x2 = cur.l2M * armPx;
      const angle = tiltRef.current * Math.PI / 180;
      if (cur.showVectors) {
        for (const [x, label, color, y] of [[x1, `l₁ = ${cur.l1M.toFixed(1)} м`, '#0284C7', -24], [x2, `l₂ = ${cur.l2M.toFixed(1)} м`, '#059669', -44]] as const) {
          ctx.strokeStyle = color; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(x,y); ctx.stroke();
          ctx.fillStyle = color; ctx.font = '700 10.5px system-ui,sans-serif';
          ctx.textAlign = 'center'; ctx.fillText(label, x/2, y - 6);
        }
      }
      ctx.restore();

      const arrow = (x: number, y: number, dy: number, col: string, label: string) => {
        ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x,y+dy);ctx.stroke();
        ctx.beginPath();ctx.moveTo(x,y+dy);ctx.lineTo(x-4,y+dy-Math.sign(dy)*8);
        ctx.lineTo(x+4,y+dy-Math.sign(dy)*8);ctx.closePath();ctx.fill();
        ctx.font='700 10.5px system-ui,sans-serif';ctx.textAlign='left';
        ctx.fillText(label, Math.min(width - 28, x+7), y+dy-(label==='N'?4:0));
      };
      const drawHangingWeight = (x: number, m: number, color: string, label: string): void => {
        // Transform only the anchor. The suspended weight hangs vertically in world coordinates.
        const anchorX = cx + x * Math.cos(angle) - 9 * Math.sin(angle);
        const anchorY = cy + x * Math.sin(angle) + 9 * Math.cos(angle);
        const hookLen = 24;
        const size = Math.max(32,width < 450 ? 24 + m * 2.5 : 28 + m * 4.5);
        ctx.strokeStyle = '#475569';ctx.lineWidth = 2;
        ctx.beginPath();ctx.moveTo(anchorX,anchorY);ctx.lineTo(anchorX,anchorY+hookLen);ctx.stroke();
        // Cylindrical slotted masses with contrasting engraved mass plates.
        engravedWeight(ctx,anchorX-size/2,anchorY+hookLen,size,size*.85,`${m.toFixed(1)} кг`,color==='#0284C7'?'cool':'green');
        if (cur.showVectors) arrow(anchorX,anchorY+hookLen+size*0.85, Math.max(12, m * 5), '#DC2626', label);
      };
      drawHangingWeight(x1,cur.m1Kg,'#0284C7','F₁');
      drawHangingWeight(x2,cur.m2Kg,'#059669','F₂');
      if (cur.showVectors) arrow(cx,cy,-Math.max(18, (cur.m1Kg+cur.m2Kg)*5),'#059669','N');

      ctx.fillStyle = cur.metrics.isBalanced ? '#059669' : '#DC2626';
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        cur.metrics.isBalanced
          ? 'Рычаг в равновесии (M₁ = M₂)'
          : `Дисбаланс: ΔM = ${cur.metrics.netMomentNm.toFixed(2)} Н·м`,
        16,
        24
      );

      if (!cur.metrics.isBalanced) { ctx.font = "11px system-ui,sans-serif"; ctx.fillStyle = "#64748B"; ctx.fillText("Наклон — условный индикатор дисбаланса", 16, 42); }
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
    if (presetId === 'balanced') {
      setM1Kg(1.0);
      setL1M(1.0);
      setM2Kg(5.0);
      setL2M(0.2);
    } else if (presetId === 'tilt') {
      setM1Kg(1.0);
      setL1M(1.0);
      setM2Kg(5.0);
      setL2M(0.4);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            gradeLabel="9 класс • Статика"
            title="6. Равновесие рычага (правило моментов)"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              setMode(m);
            }}
            presets={LEVER_PRESETS}
            onApplyPreset={handleApplyPreset}
            showVectors={showVectors}
            onToggleVectors={() => {
              labAudio.playClick();
              setShowVectors((v) => !v);
            }}
            onReset={() => handleApplyPreset('balanced')}
          />

          <div role="group" aria-label="Ракурс экспериментальной установки" className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-3 py-2">
            <button type="button" aria-pressed={spatial} onClick={()=>setSpatial(true)} className={`min-h-9 rounded-md border px-2.5 text-xs font-bold ${spatial?'border-sky-500 bg-white text-sky-800':'border-slate-300 text-slate-600'}`}>3D-стенд</button>
            <button type="button" aria-pressed={!spatial} onClick={()=>setSpatial(false)} className={`min-h-9 rounded-md border px-2.5 text-xs font-bold ${!spatial?'border-sky-500 bg-white text-sky-800':'border-slate-300 text-slate-600'}`}>Шкала и схема</button>
            {spatial&&<button type="button" aria-label="Повернуть 3D-стенд" onClick={()=>setCameraTurn(a=>a===0?-.63:0)} className="min-h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700">Ракурс</button>}
          </div>
          <div ref={containerRef} className="min-h-[370px] flex-1 lg:min-h-[420px]">
            <canvas role="img" aria-label="Рычаг с опорой, грузами, плечами и моментами сил" ref={canvasRef} className="block h-full w-full" />
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Момент слева M₁</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {metrics.moment1Nm.toFixed(2)} Н·м
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Момент справа M₂</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {metrics.moment2Nm.toFixed(2)} Н·м
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Реакция опоры N</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {metrics.supportReactionN.toFixed(1)} Н
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Состояние</div>
              <div className="text-xs font-bold text-slate-800">
                {metrics.isBalanced ? 'Равновесие' : 'Наклон'}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-600" />
            <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
              Сравнение моментов сил M₁ и M₂
            </h3>
          </div>
          <LiveChartCanvas
            mode="energy-bars"
            potentialJ={metrics.moment1Nm}
            kineticJ={metrics.moment2Nm}
            totalJ={Math.max(metrics.moment1Nm, metrics.moment2Nm)}
            labels={['M₁ (лево)', 'M₂ (право)', 'Макс. момент']}
            unit="Н·м"
          />
        </section>
      </div>

      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Scale className="h-4 w-4 text-sky-600" />
            Грузы и плечи
          </h3>
          <div className="space-y-3 text-xs">
            <div>
              <div className="mb-1 flex justify-between font-semibold text-sky-700">
                <span>Слева: m₁ ({m1Kg.toFixed(1)} кг), l₁ ({l1M.toFixed(2)} м)</span>
              </div>
              <input aria-label="Масса левого груза, кг"
                type="range"
                min={0.5}
                max={5.0}
                step={0.5}
                value={m1Kg}
                onChange={(e) => setM1Kg(Number(e.target.value))}
                className="w-full accent-sky-600"
              />
              <input aria-label="Левое плечо, м"
                type="range"
                min={0.2}
                max={1.0}
                step={0.1}
                value={l1M}
                onChange={(e) => setL1M(Number(e.target.value))}
                className="mt-1 w-full accent-sky-600"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between font-semibold text-emerald-700">
                <span>Справа: m₂ ({m2Kg.toFixed(1)} кг), l₂ ({l2M.toFixed(2)} м)</span>
              </div>
              <input aria-label="Масса правого груза, кг"
                type="range"
                min={0.5}
                max={5.0}
                step={0.5}
                value={m2Kg}
                onChange={(e) => setM2Kg(Number(e.target.value))}
                className="w-full accent-emerald-600"
              />
              <input aria-label="Правое плечо, м"
                type="range"
                min={0.2}
                max={1.0}
                step={0.1}
                value={l2M}
                onChange={(e) => setL2M(Number(e.target.value))}
                className="mt-1 w-full accent-emerald-600"
              />
            </div>
          </div>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Левый момент (горизонтальный рычаг)',
                symbolic: 'M₁ = m₁ · g · l₁',
                substituted: `${m1Kg.toFixed(1)} · 9.81 · ${l1M.toFixed(2)}`,
                result: `${metrics.moment1Nm.toFixed(2)} Н·м`,
                accentClass: 'text-sky-700',
              },
              {
                label: '2. Правый момент (горизонтальный рычаг)',
                symbolic: 'M₂ = m₂ · g · l₂',
                substituted: `${m2Kg.toFixed(1)} · 9.81 · ${l2M.toFixed(2)}`,
                result: `${metrics.moment2Nm.toFixed(2)} Н·м`,
                accentClass: 'text-emerald-600',
              },
            ]}
          />
        ) : (
          <LabWorkPanel
            goal="Уравновесить рычаг при разных массах и проверить правило моментов M₁ = M₂."
            steps={[
              'Установите слева m₁ = 2.0 кг на плече l₁ = 0.6 м.',
              'Подберите плечо l₂ для груза справа m₂ = 3.0 кг до равновесия.',
              'Вычислите уравновешивающий момент M₂ и проверьте ответ.',
            ]}
            targetLabel="Момент силы M₁ = M₂"
            targetUnit="Н·м"
            referenceValue={metrics.moment1Nm}
            disabledReason={metrics.isBalanced ? undefined : "Рычаг не уравновешен: добейтесь равенства моментов."}
            tolerancePercent={5}
            hintText="Умножьте силу тяжести (m·9.81) на плечо l в метрах."
          />
        )}
      </aside>
    </div>
  );
};
