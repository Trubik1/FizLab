import { bench, flange, glass, glassHighlight, gradient, metal, metalBase, piston, readout, round } from '../thermoVisual';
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
  const inLabWork = mode === 'labwork';
  const eta = metrics.efficiencyPct;
  const cycleStates = [
    { number: 1, p: pMinKpa, v: vMinL },
    { number: 2, p: pMaxKpa, v: vMinL },
    { number: 3, p: pMaxKpa, v: vMaxL },
    { number: 4, p: pMinKpa, v: vMaxL },
  ];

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
      const realDt = Math.min((now - last) / 1000, 0.033);
      last = now;
      const cur = stateRef.current;

      const degenerate = cur.pMaxKpa === cur.pMinKpa && cur.vMaxL === cur.vMinL;
      if (!cur.isPaused && !degenerate) {
        phaseRef.current = (phaseRef.current + realDt * 0.28 * cur.timeScale) % 1;
      }

      const stacked = width < 550;
      if(stacked) {
        bench(ctx,width,300,236);
        ctx.fillStyle='#e9eef2';ctx.fillRect(0,300,width,height-300);
      } else bench(ctx,width,height,height-84);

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

      const changing = !degenerate &&
        ((t < 1 || (t >= 2 && t < 3)) ? cur.pMaxKpa > cur.pMinKpa : cur.vMaxL > cur.vMinL);
      if (degenerate) stageLabel = 'Цикла нет: состояние постоянно';
      else if (!changing) stageLabel = 'На этом участке состояние постоянно';
      const isHeating = t < 2 && changing;

      // Variable-volume thermodynamic cylinder on a hot/cold jacket (not a crankshaft).
      const leftPanelW=stacked?width:Math.max(205,Math.round(width*.40));
      const cylW=stacked?Math.min(131,leftPanelW*.47):Math.min(158,leftPanelW*.48);
      const cylX=Math.round(stacked?(leftPanelW-cylW)/2:leftPanelW*.46-cylW/2);
      const cylBot=stacked?215:height-99;
      const topY=stacked?70:76, maxH=cylBot-topY-6;
      const gasH=(curV/3)*maxH, pisY=cylBot-gasH;
      metalBase(ctx,cylX-12,cylBot+28,cylW+24,11);
      glass(ctx,cylX,topY,cylW,cylBot-topY,4);

      // Temperature of gas tracks p*V. Heating/cooling effect in the heat exchanger
      // reflects Q direction rather than pretending instantaneous gas temperature reverses.
      const tNorm=Math.max(0,Math.min(1,(curP*curV-100)/572));
      const r=Math.round(116+103*tNorm),g=Math.round(176-58*tNorm),b=Math.round(201-103*tNorm);
      ctx.save();ctx.beginPath();ctx.rect(cylX+3,pisY,cylW-6,gasH);ctx.clip();
      ctx.fillStyle=gradient(ctx,0,pisY,0,cylBot,[[0,`rgba(${r},${g},${b},.14)`],[1,`rgba(${r},${g},${b},.31)`]]);
      ctx.fillRect(cylX+3,pisY,cylW-6,gasH);
      // Schematic particles: their count is constant, spacing follows cylinder volume.
      ctx.fillStyle=`rgba(${r-23},${g-32},${b-26},.75)`;
      for(let i=0;i<28;i++){
        const q=((i*0.6180339+.07)%1),u=((i*.41421356+.21)%1);
        const px=cylX+8+q*(cylW-16),py=pisY+5+u*Math.max(1,gasH-10);
        ctx.beginPath();ctx.arc(px,py,2,0,Math.PI*2);ctx.fill();
      } ctx.restore();
      piston(ctx,cylX+3,pisY,cylW-6,stacked?35:45);
      flange(ctx,cylX-4,topY-3,cylW+8,9);
      round(ctx,cylX+cylW/2-10,topY-11,20,13,3,metal(ctx,cylX+cylW/2-10,20),'#6b8790');
      flange(ctx,cylX-5,cylBot-5,cylW+10,10);
      glassHighlight(ctx,cylX,topY+6,cylW,cylBot-topY-11);

      // Controlled heater/cooler fins. The warm or cool glow is local to the block.
      const blockY=cylBot+6, heatColor=changing?(isHeating?'#b85c2d':'#337da1'):'#728690';
      round(ctx,cylX+5,blockY,cylW-10,18,3,gradient(ctx,0,blockY,0,blockY+18,[[0,'#a6b7be'],[.4,heatColor],[1,'#536b75']]),'#576e78');
      for(let x=cylX+10;x<cylX+cylW-12;x+=8){
        round(ctx,x,blockY+3,4,12,1,gradient(ctx,x,0,x+4,0,[[0,'rgba(255,255,255,.38)'],[1,'rgba(36,55,63,.19)']]));
      }
      if(changing){
        const arrowX=cylX+cylW+16, y1=blockY+(isHeating?10:-14),y2=blockY+(isHeating?-16:10);
        ctx.strokeStyle=heatColor;ctx.fillStyle=heatColor;ctx.lineWidth=2;
        ctx.beginPath();ctx.moveTo(arrowX,y1);ctx.lineTo(arrowX,y2);ctx.stroke();
        ctx.beginPath();ctx.moveTo(arrowX,y2);ctx.lineTo(arrowX-4,y2+(isHeating?6:-6));ctx.lineTo(arrowX+4,y2+(isHeating?6:-6));ctx.closePath();ctx.fill();
        ctx.fillStyle=heatColor;ctx.font='700 10px system-ui,sans-serif';ctx.textAlign='left';ctx.fillText(isHeating?'Q +':'Q −',arrowX+5,blockY);
      }
      if (stacked) {
        ctx.fillStyle='#243e49';ctx.font='700 10.5px ui-monospace,Consolas,monospace';ctx.textAlign='center';
        ctx.fillText(`p = ${curP.toFixed(1)} кПа  V = ${curV.toFixed(2)} л`,cylX+cylW/2,cylBot+56);
      } else {
        const rw=Math.min(146,leftPanelW-24), rx=cylX+cylW/2-rw/2;
        readout(ctx,rx,cylBot+44,rw,'ПАРАМЕТРЫ ГАЗА',`${curP.toFixed(1)} кПа  ·  ${curV.toFixed(2)} л`);
      }

      // Right: p-V Indicator Diagram
      const pvLeft = stacked ? 48 : Math.max(236, Math.round(width * 0.44));
      const pvRight = width - 28;
      const pvTop = stacked ? 325 : 62;
      const pvBot = height - 48;
      const pvW = pvRight - pvLeft;
      const pvH = pvBot - pvTop;
      // Separate indicator diagram on a light chart surface, with calibrated lattice.
      round(ctx,pvLeft-37,pvTop-22,pvW+49,pvH+62,6,'#fbfdfe','#b4c6ce');
      ctx.strokeStyle='#e2eaef';ctx.lineWidth=1;
      for(let i=0;i<=5;i++){
        const y=pvBot-i/5*250/260*pvH;
        ctx.beginPath();ctx.moveTo(pvLeft,y);ctx.lineTo(pvRight,y);ctx.stroke();
      }
      for(let i=0;i<=6;i++){
        const xx=pvLeft+i/6*pvW;
        ctx.beginPath();ctx.moveTo(xx,pvTop);ctx.lineTo(xx,pvBot);ctx.stroke();
      }

      const vToX = (v: number): number => pvLeft + (v / 3.0) * pvW;
      const pToY = (p: number): number => pvBot - (p / 260) * pvH;

      const x1 = vToX(cur.vMinL);
      const x2 = vToX(cur.vMaxL);
      const y1 = pToY(cur.pMinKpa);
      const y2 = pToY(cur.pMaxKpa);

      ctx.fillStyle = gradient(ctx,0,y2,0,y1===y2?y1+1:y1,[[0,'rgba(63,154,191,.21)'],[1,'rgba(63,154,191,.08)']]);
      ctx.strokeStyle = '#0284C7';
      ctx.lineWidth = 2.4;
      ctx.fillRect(x1, y2, x2 - x1, y1 - y2);
      ctx.strokeRect(x1, y2, x2 - x1, y1 - y2);

      // Corner numbers 1, 2, 3, 4
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 10.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      if (!degenerate && x2 - x1 > 22 && y1 - y2 > 15) {
        ctx.fillText('1', x1 - 10, y1 + 4);
        ctx.fillText('2', x1 - 10, y2 + 4);
        ctx.fillText('3', x2 + 10, y2 + 4);
        ctx.fillText('4', x2 + 10, y1 + 4);
      }

      // Work label inside cycle
      if (x2 - x1 > 72 && y1 - y2 > 30) {
        ctx.fillStyle = '#0369A1';
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.fillText('A (работа)', (x1 + x2) / 2, (y1 + y2) / 2 + 4);
      }

      // Axes
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(pvLeft, pvTop);
      ctx.lineTo(pvLeft, pvBot);
      ctx.lineTo(pvRight, pvBot);
      ctx.stroke();

      ctx.fillStyle = '#334155';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('p, кПа', pvLeft + 6, pvTop - 8);
      ctx.textAlign = 'right';
      ctx.fillText('V, л', pvRight, pvBot + 34);
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#94A3B8';
      ctx.font = '500 10px system-ui, sans-serif';
      ctx.lineWidth = 1;
      for (let p = 0; p <= 250; p += 50) {
        const y = pToY(p);
        ctx.textAlign = 'right';
        ctx.fillText(String(p), pvLeft - 5, y + 3);
        ctx.beginPath(); ctx.moveTo(pvLeft - 3, y); ctx.lineTo(pvLeft + 3, y); ctx.stroke();
      }
      for (let v = 1; v <= 3; v++) {
        const x = vToX(v);
        ctx.textAlign = 'center';
        ctx.fillText(String(v), x, pvBot + 15);
        ctx.beginPath(); ctx.moveTo(x, pvBot - 3); ctx.lineTo(x, pvBot + 3); ctx.stroke();
      }

      // Moving state dot
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.arc(vToX(curV), pToY(curP), 6, 0, Math.PI * 2);
      ctx.fill();

      if (cur.showVectors) {
        ctx.fillStyle = !changing ? '#475569' : isHeating ? '#DC2626' : '#0284C7';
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
            gradeLabel="10 класс • Термодинамика"
            title="12. Работа и КПД тепловой машины (p–V цикл)"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              if (m === mode) return;
              setMode(m);
              if (m === 'labwork') handleApplyPreset('cycle');
            }}
            presets={inLabWork ? [] : ENGINE_PRESETS}
            onApplyPreset={handleApplyPreset}
            showVectors={showVectors}
            onToggleVectors={() => setShowVectors((v) => !v)}
            isPaused={isPaused}
            onTogglePause={() => setIsPaused((p) => !p)}
            timeScale={timeScale}
            onChangeTimeScale={(s) => setTimeScale(s)}
            onReset={() => { handleApplyPreset('cycle'); phaseRef.current = 0; setIsPaused(false); }}
          />

          <div className="border-b border-slate-100 px-4 py-2 text-xs text-slate-600">
            Одноатомный идеальный газ, ν = 0,04 моль. Схема теплообмена, не конструкция реального двигателя.
            {eta === null && <strong className="ml-2 text-amber-800">Цикла нет: Qподв = 0, КПД не определён.</strong>}
            {eta === 0 && <strong className="ml-2 text-amber-800">Площадь цикла равна нулю; полезной работы нет.</strong>}
          </div>
          <div ref={containerRef} className="min-h-[520px] flex-1 xl:min-h-[420px]">
            <canvas ref={canvasRef} className="block h-full w-full" role="img" aria-label="Тепловой цикл: поршень, нагрев и охлаждение, диаграмма давления от объёма" />
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Работа цикла A</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {inLabWork ? 'Вычислите' : `${metrics.workCycleJ.toFixed(0)} Дж`}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Получено Qподв</div>
              <div className="font-mono-tech text-sm font-bold text-red-600">
                {inLabWork ? 'Вычислите' : `${metrics.qInJ.toFixed(0)} Дж`}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Отдано |Qотв|</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {inLabWork ? 'Вычислите' : `${metrics.qOutJ.toFixed(0)} Дж`}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">КПД η</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {inLabWork ? 'Вычислите' : eta === null ? 'Не определён' : `${eta.toFixed(2)}%`}
              </div>
            </div>
          </div>
        </section>

        {!inLabWork && <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-600" />
            <h3 className="text-xs font-bold tracking-wide text-slate-800">
              Энергетический баланс: A и |Qотв| из Qподв
            </h3>
          </div>
          <LiveChartCanvas
            mode="energy-bars"
            potentialJ={metrics.workCycleJ}
            kineticJ={metrics.qOutJ}
            totalJ={metrics.qInJ}
            labels={['A (работа)', '|Qотв| (отдано)', 'Qподв (получено)']}
            unit="Дж"
          />
        </section>}
      </div>

      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Flame className="h-4 w-4 text-sky-600" />
            Границы p–V цикла
          </h3>
          {inLabWork && <p className="mb-2 text-xs text-slate-600">Границы цикла зафиксированы для расчёта по четырём участкам.</p>}
          <div className="space-y-2.5 text-xs">
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>pₘᵢₙ / pₘₐₓ (кПа)</span>
                <span className="font-mono-tech text-red-600">
                  {pMinKpa} ↔ {pMaxKpa}
                </span>
              </div>
              <input
                type="range"
                min={50}
                max={240}
                step={10}
                aria-label="Максимальное давление цикла, килопаскали"
                disabled={inLabWork}
                value={pMaxKpa}
                onChange={(e) => setPMaxKpa(Math.max(pMinKpa, Number(e.target.value)))}
                className="w-full accent-red-600"
              />
            </div>
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Vₘᵢₙ / Vₘₐₓ (л)</span>
                <span className="font-mono-tech text-sky-700">
                  {vMinL.toFixed(1)} ↔ {vMaxL.toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min={1.0}
                max={2.8}
                step={0.2}
                aria-label="Максимальный объём цикла, литры"
                disabled={inLabWork}
                value={vMaxL}
                onChange={(e) => setVMaxL(Math.max(vMinL, Number(e.target.value)))}
                className="w-full accent-sky-600"
              />
            </div>
          </div>
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-2 text-sm font-bold text-slate-900">Состояния цикла</h3>
          <table className="w-full text-left text-xs tabular-nums">
            <thead><tr className="border-b border-slate-200 text-slate-600">
              <th className="py-1">№</th><th className="py-1">p, кПа</th><th className="py-1">V, л</th>
              <th className="py-1">T, K</th>
            </tr></thead>
            <tbody>{cycleStates.map(st => <tr key={st.number} className="border-b border-slate-100">
              <td className="py-1">{st.number}</td><td>{st.p}</td><td>{st.v.toFixed(1)}</td><td>{(st.p * st.v / (moles * 8.314)).toFixed(1)}</td>
            </tr>)}</tbody>
          </table>
          <p className="mt-3 text-xs leading-relaxed text-slate-700">
            Q = ΔU + A, U = 3pV/2. Изохора: A = 0, Q = 3VΔp/2. Изобара: Q = 5pΔV/2. При нагреве подводится Q₁₂ + Q₂₃; на обратных ветвях Q отрицательна.
          </p>
        </section>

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
                substituted: eta === null ? 'Qподв = 0; отношение A/Qподв не существует' : `(${metrics.workCycleJ.toFixed(0)} / ${metrics.qInJ.toFixed(0)}) · 100%`,
                result: eta === null ? 'КПД не определён' : `${eta.toFixed(2)}%`,
                accentClass: 'text-emerald-600',
              },
            ]}
          />
        ) : (
          <LabWorkPanel
            goal="Вычислить работу цикла A и КПД η тепловой машины по площади p–V диаграммы."
            steps={[
              'Установите цикл 100↔200 кПа и 1.0↔2.0 л.',
              'По диаграмме и таблице найдите A = Δp·ΔV, затем Qподв = 3VₘᵢₙΔp/2 + 5pₘₐₓΔV/2.',
              'Вычислите КПД η = (A / Qподв) · 100% и проверьте ответ.',
            ]}
            targetLabel="КПД цикла η"
            targetUnit="%"
            referenceValue={eta ?? 0}
            disabledReason={eta === null ? 'КПД для цикла без подвода теплоты не определён.' : undefined}
            tolerancePercent={5}
            hintText="Разделите работу A на подведённую теплоту Qподв и умножьте на 100%."
          />
        )}
      </aside>
    </div>
  );
};
