import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computeDiffraction } from '../../physics/diffraction';
import { labAudio } from '../../utils/sound';
import { drawDiffractionScene } from './DiffractionScene';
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
    description: 'Центральный белый максимум и симметричные спектры первого порядка',
  },
];

const HIDDEN_WAVELENGTH_NM = 550;
const SCREEN_HALF_WIDTH_CM = 40;
const VIOLET_NM = 380;
const RED_NM = 760;

// Interpolate an illustrative visible-light palette instead of abrupt switches.
function nmToCss(nm: number): string {
  const anchors = [
    [380, 126, 70, 255], [440, 67, 106, 255], [490, 40, 207, 234],
    [530, 54, 230, 130], [570, 244, 230, 62], [590, 255, 172, 34],
    [650, 255, 67, 52], [760, 170, 35, 38],
  ];
  const i = Math.max(1, anchors.findIndex((a) => nm <= a[0]));
  const a = anchors[i - 1], b = anchors[i];
  const t = Math.max(0, Math.min(1, (nm - a[0]) / (b[0] - a[0])));
  return `rgb(${[1, 2, 3].map((k) => Math.round(a[k] + t * (b[k] - a[k]))).join(',')})`;
}

export const DiffractionLab: React.FC = () => {
  const [mode, setMode] = useState<LabMode>('free');
  const [wavelengthNm, setWavelengthNm] = useState<number>(650);
  const [linesPerMm, setLinesPerMm] = useState<number>(500);
  const [screenDistanceM, setScreenDistanceM] = useState<number>(0.5);
  const [isWhiteLight, setIsWhiteLight] = useState<boolean>(false);
  const [showRays, setShowRays] = useState<boolean>(true);
  const [spatial,setSpatial]=useState(true);
  const [measurementCm, setMeasurementCm] = useState<number | null>(null);

  const working = mode === 'labwork';
  const wavelength = working ? HIDDEN_WAVELENGTH_NM : wavelengthNm;
  const density = working ? 500 : linesPerMm;
  const distance = working ? 0.5 : screenDistanceM;
  const white = !working && isWhiteLight;
  const res = useMemo(() => computeDiffraction({ wavelengthNm: wavelength, linesPerMm: density, screenDistanceM: distance }), [wavelength, density, distance]);
  const firstOrder = res.orders.find((o) => o.order === 1);
  const violet = useMemo(() => computeDiffraction({ wavelengthNm: VIOLET_NM, linesPerMm: density, screenDistanceM: distance }), [density, distance]);
  const red = useMemo(() => computeDiffraction({ wavelengthNm: RED_NM, linesPerMm: density, screenDistanceM: distance }), [density, distance]);
  const violetFirst = violet.orders.find((o) => o.order === 1)!;
  const redFirst = red.orders.find((o) => o.order === 1)!;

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
      const width = Math.max(256, Math.floor(rect.width));
      const height = Math.max(350, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if(spatial) {
        drawDiffractionScene(ctx,width,height,{wavelength,density,distance,white,showRays,result:res,color:nmToCss});
        return;
      }

      const backdrop=ctx.createLinearGradient(0,0,0,height);
      backdrop.addColorStop(0,'#253743');backdrop.addColorStop(.6,'#142831');backdrop.addColorStop(1,'#12212A');
      ctx.fillStyle=backdrop;ctx.fillRect(0,0,width,height);
      for(let x=14;x<width-10;x+=24) for(let y=55;y<height-40;y+=24){
        ctx.fillStyle='rgba(6,16,22,.19)';ctx.beginPath();ctx.arc(x,y,1.3,0,2*Math.PI);ctx.fill();
      }

      // Two independent views: correct ray angles (left); a calibrated screen
      // plane (right). The left is angular, not a scale drawing of L.
      const dividerX = Math.round(width * 0.58);
      const cy = Math.round((height - 15) * 0.52);
      const panelTop = 55, panelBottom = height - 43;
      const gratingX = Math.round(dividerX * 0.4);
      const sourceX = 12;
      const beamColor = white ? '#F8FAFC' : nmToCss(wavelength);
      const angularWidth = Math.max(0, dividerX - gratingX - 12);
      const rulerX = width - 18;
      const screenX = Math.round((dividerX + rulerX) / 2) - 8;
      const frameHalf=Math.max(18, Math.min(54, Math.round((width-dividerX)*.14)));
      const activeHalf=frameHalf-6;
      const halfScreenHeight = Math.min(cy - panelTop, panelBottom - cy);
      const pxPerCm = halfScreenHeight / SCREEN_HALF_WIDTH_CM;

      ctx.save();
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.fillStyle = '#CBD5E1';
      ctx.textAlign = 'center';
      ctx.fillText('Ход лучей', dividerX / 2, 23);
      ctx.fillText('Экран • x, см', (dividerX + width) / 2, 23);
      ctx.font = '500 10px system-ui, sans-serif';
      ctx.fillStyle = '#94A3B8';
      ctx.fillText('Угловая схема', dividerX / 2, 38);
      ctx.fillText(`L = ${distance.toFixed(2)} м`, (dividerX + width) / 2, 38);
      ctx.strokeStyle = '#334155';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(dividerX, 13);
      ctx.lineTo(dividerX, height - 13);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Angular schematic drawn over the actual emitter / grating
      // hardware, not a fictitious perspective ray path.
      const sourceWidth = Math.max(24, Math.min(78, gratingX - sourceX - 11));
      const railY=height-48;
      const rail=ctx.createLinearGradient(0,railY,0,railY+10);
      rail.addColorStop(0,'#7D929B');rail.addColorStop(.3,'#ADBBC0');rail.addColorStop(.5,'#586E79');rail.addColorStop(1,'#213A47');
      ctx.fillStyle=rail;ctx.beginPath();ctx.roundRect(9,railY,dividerX-18,10,2);ctx.fill();
      ctx.strokeStyle='#7E929B';ctx.lineWidth=.8;ctx.stroke();
      const base=(x:number,y:number,half:number)=>{
        const steel=ctx.createLinearGradient(x-2,0,x+2,0);
        steel.addColorStop(0,'#526D7A');steel.addColorStop(.4,'#B6C5CB');steel.addColorStop(1,'#546E7C');
        ctx.fillStyle=steel; if(y<railY-4)ctx.fillRect(x-2,y,4,railY-4-y);
        ctx.fillStyle='#304A57';ctx.beginPath();ctx.roundRect(x-half,railY-4,half*2,8,2);ctx.fill();
        ctx.strokeStyle='#6F8590';ctx.lineWidth=1;ctx.stroke();
      };
      base(sourceX+sourceWidth*.45,cy+14,Math.min(14,sourceWidth*.3));
      base(gratingX,cy+77,7);
      const emitter=ctx.createLinearGradient(0,cy-15,0,cy+15);
      emitter.addColorStop(0,'#A7B7BE');emitter.addColorStop(.12,'#627A87');emitter.addColorStop(.55,'#273E4B');emitter.addColorStop(1,'#142A37');
      ctx.fillStyle=emitter;ctx.strokeStyle='#7C939E';ctx.lineWidth=1;
      ctx.beginPath();ctx.roundRect(sourceX,cy-14,sourceWidth,28,3);ctx.fill();ctx.stroke();
      ctx.fillStyle='#253D48';ctx.fillRect(sourceX,cy-12,5,24);
      ctx.fillStyle='#172A35';ctx.fillRect(sourceX+sourceWidth-8,cy-12,8,24);
      ctx.fillStyle='#66828F';ctx.fillRect(sourceX+sourceWidth-8,cy-13,2,26);
      ctx.fillStyle=beamColor;
      ctx.shadowColor=beamColor;ctx.shadowBlur=5;
      ctx.fillRect(sourceX+sourceWidth-1,cy-3,2,6);
      ctx.shadowBlur=0;
      if(sourceWidth>=43){
        ctx.fillStyle='#DAE9EF';ctx.font='600 9px system-ui,sans-serif';ctx.textAlign='center';
        ctx.fillText(white?'БЕЛЫЙ':'ЛАЗЕР',sourceX+sourceWidth*.5-2,cy+3,sourceWidth-16);
      }else{
        ctx.fillStyle='#CBD5E1';ctx.font='600 10px system-ui,sans-serif';ctx.textAlign='center';
        ctx.fillText(white?'Белый':'Лазер',sourceX+sourceWidth/2,cy-22);
      }
      const gratingBody=ctx.createLinearGradient(gratingX-6,0,gratingX+6,0);
      gratingBody.addColorStop(0,'#344C58');gratingBody.addColorStop(.25,'#A1B6BE');gratingBody.addColorStop(.6,'#4F6975');gratingBody.addColorStop(1,'#1A303A');
      ctx.fillStyle=gratingBody;ctx.beginPath();ctx.roundRect(gratingX-6,cy-76,12,152,3);ctx.fill();
      ctx.strokeStyle='#A7B8C1';ctx.lineWidth=.9;ctx.stroke();
      const ruled=ctx.createLinearGradient(gratingX-2,0,gratingX+2,0);
      ruled.addColorStop(0,'rgba(197,233,241,.72)');ruled.addColorStop(1,'rgba(89,137,162,.68)');
      ctx.fillStyle=ruled;ctx.fillRect(gratingX-2,cy-70,4,140);
      ctx.strokeStyle='#254854';ctx.lineWidth=.7;
      for(let y=cy-68;y<cy+70;y+=4){ctx.beginPath();ctx.moveTo(gratingX-2,y);ctx.lineTo(gratingX+2,y);ctx.stroke();}
      ctx.strokeStyle=beamColor;ctx.lineWidth=2.5;ctx.shadowColor=beamColor;ctx.shadowBlur=7;
      ctx.beginPath();ctx.moveTo(sourceX+sourceWidth,cy);ctx.lineTo(gratingX,cy);ctx.stroke();ctx.shadowBlur=0;
      ctx.fillStyle='#B5CAD2';ctx.font='600 10px system-ui,sans-serif';ctx.textAlign='center';
      const gratingLabelX=width>520?gratingX-32:gratingX;
      ctx.fillText('Решётка',gratingLabelX,cy-85);

      const drawRay = (thetaDeg: number, color: string, weight: number) => {
        const theta = thetaDeg * Math.PI / 180;
        const tan = Math.tan(theta);
        const visibleX = Math.min(angularWidth, (halfScreenHeight - 4) / Math.max(Math.abs(tan), 1e-12));
        ctx.strokeStyle = color;
        ctx.lineWidth = weight;
        ctx.shadowColor=color;ctx.shadowBlur=weight>1.5?5:1.5;
        ctx.beginPath();
        ctx.moveTo(gratingX, cy);
        ctx.lineTo(gratingX + visibleX, cy - visibleX * tan);
        ctx.stroke();ctx.shadowBlur=0;
      };
      if (showRays) {
        if (white) {
          drawRay(0, '#F8FAFC', 2.2);
          ctx.globalAlpha = .7;
          for (const sign of [-1, 1]) {
            for (let nm = VIOLET_NM; nm <= RED_NM; nm += 20) {
              const theta = Math.asin(nm * density * 1e-6) * 180 / Math.PI;
              drawRay(theta * sign, nmToCss(nm), 1.2);
            }
          }
          ctx.globalAlpha = 1;
        } else {
          for (const order of res.orders) drawRay(order.thetaDeg, beamColor, order.order === 0 ? 2.5 : 1.15);
        }
      }

      // Matte screen in a slim anodized frame; the calibrated active surface
      // spans exactly ±40 cm. Bright marks below remain at true positions.
      const screenTop=cy-halfScreenHeight, screenBottom=cy+halfScreenHeight;
      const frame=ctx.createLinearGradient(screenX-frameHalf,0,screenX+frameHalf,0);
      frame.addColorStop(0,'#203845');frame.addColorStop(.12,'#A4B4BC');frame.addColorStop(.26,'#59717D');frame.addColorStop(.82,'#97AAB2');frame.addColorStop(1,'#304954');
      ctx.fillStyle=frame;ctx.beginPath();ctx.roundRect(screenX-frameHalf,screenTop-3,frameHalf*2,2*halfScreenHeight+6,3);ctx.fill();
      ctx.strokeStyle='#8CA1AC';ctx.lineWidth=.8;ctx.stroke();
      const matte=ctx.createLinearGradient(screenX-frameHalf+4,0,screenX+frameHalf-4,0);
      matte.addColorStop(0,'#334C59');matte.addColorStop(.48,'#192D3A');matte.addColorStop(1,'#293F4B');
      ctx.fillStyle=matte;ctx.fillRect(screenX-frameHalf+4,screenTop,frameHalf*2-8,2*halfScreenHeight);
      const screenBaseY=screenBottom+5;
      ctx.fillStyle='#6E838E';
      ctx.beginPath();ctx.moveTo(screenX-6,screenBottom+2);ctx.lineTo(screenX+6,screenBottom+2);ctx.lineTo(screenX+11,screenBaseY+6);ctx.lineTo(screenX-11,screenBaseY+6);ctx.closePath();ctx.fill();

      ctx.font = '500 9px ui-monospace, Consolas, monospace';
      ctx.fillStyle = '#CBD5E1';
      ctx.textAlign = 'right';
      for (let cm = -SCREEN_HALF_WIDTH_CM; cm <= SCREEN_HALF_WIDTH_CM; cm += 10) {
        const y = cy - cm * pxPerCm;
        ctx.strokeStyle = '#64748B';
        ctx.beginPath();
        ctx.moveTo(screenX + frameHalf, y);
        ctx.lineTo(rulerX - 23, y);
        ctx.stroke();
        ctx.fillText(cm > 0 ? `+${cm}` : String(cm), rulerX, y + 3);
      }

      if (white) {
        ctx.fillStyle = '#FFFFFF';ctx.shadowColor='#FFF';ctx.shadowBlur=4;
        ctx.fillRect(screenX-activeHalf,cy-2,activeHalf*2, 4);ctx.shadowBlur=0;
        // Continuous first-order spectra; map wavelength through tan(theta).
        for (const sign of [-1, 1]) {
          for (let nm = VIOLET_NM; nm < RED_NM; nm += 2) {
            const a = Math.asin(nm * density * 1e-6);
            const b = Math.asin((nm + 2) * density * 1e-6);
            const yA = Math.max(cy - halfScreenHeight, Math.min(cy + halfScreenHeight, cy - sign * distance * Math.tan(a) * 100 * pxPerCm));
            const yB = Math.max(cy - halfScreenHeight, Math.min(cy + halfScreenHeight, cy - sign * distance * Math.tan(b) * 100 * pxPerCm));
            if (Math.abs(yB - yA) < 1e-6) continue;
            ctx.fillStyle = nmToCss(nm);
            ctx.fillRect(screenX-activeHalf,Math.min(yA,yB),activeHalf*2, Math.max(1, Math.abs(yB - yA)));
          }
        }
      } else {
        const visible = res.orders.filter((o) => Math.abs(o.positionCm) <= SCREEN_HALF_WIDTH_CM + 1e-9);
        for (const ord of visible) {
          const sy = cy - ord.positionCm * pxPerCm;
          ctx.fillStyle = beamColor;ctx.shadowColor=beamColor;ctx.shadowBlur=ord.order===0?5:2;
          ctx.fillRect(screenX-activeHalf,sy-1,activeHalf*2, ord.order === 0 ? 3 : 2);ctx.shadowBlur=0;
        }
        // All resolvable lines remain visible; only labels that fit are drawn.
        let lastY = -Infinity;
        const ordered = [...visible].sort((a, b) => b.positionCm - a.positionCm);
        for (const ord of ordered) {
          const sy = cy - ord.positionCm * pxPerCm;
          if (sy - lastY < 15) continue;
          ctx.font = '600 9px ui-monospace, Consolas, monospace';
          ctx.fillStyle = '#E2E8F0';
          ctx.textAlign = 'right';
          ctx.fillText(String(ord.order), screenX-frameHalf-3,sy+3);
          lastY = sy;
        }
        ctx.font = '500 10px system-ui, sans-serif';
        ctx.fillStyle = '#94A3B8';
        ctx.textAlign = 'center';
        ctx.fillText(`Линий на экране: ${visible.length}`, (dividerX + width) / 2, height - 18);
      }

      ctx.font = '600 10px system-ui, sans-serif';
      ctx.fillStyle = '#94A3B8';
      ctx.textAlign = 'center';
      ctx.fillText(`N = ${density} мм⁻¹`, dividerX / 2, height - 18);
      if (white) {
        ctx.fillText('Спектр 1-го порядка', (dividerX + width) / 2, height - 18);
      }
    };

    draw();
    const obs = new ResizeObserver(draw);
    obs.observe(container);
    return () => obs.disconnect();
  }, [wavelength, density, distance, white, showRays, res, spatial]);

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    setIsWhiteLight(presetId === 'white');
    if (presetId !== 'white') setWavelengthNm(650);
    setLinesPerMm(500);
    setScreenDistanceM(0.5);
  };

  const positionText = white
    ? `${violetFirst.positionCm.toFixed(1)}–${redFirst.positionCm.toFixed(1)} см`
    : firstOrder ? `±${firstOrder.positionCm.toFixed(1)} см` : '—';
  const angleText = white
    ? `${violetFirst.thetaDeg.toFixed(1)}–${redFirst.thetaDeg.toFixed(1)}°`
    : firstOrder ? `${firstOrder.thetaDeg.toFixed(1)}°` : '—';
  const measure = () => {
    if (!firstOrder || firstOrder.positionCm > SCREEN_HALF_WIDTH_CM) return;
    labAudio.playRecord();
    setMeasurementCm(Number(firstOrder.positionCm.toFixed(1)));
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            gradeLabel="11 класс • Волновая оптика"
            title="15. Дифракционная решётка (d sin θ = mλ)"
            mode={mode}
            onChangeMode={(m) => { labAudio.playClick(); setMode(m); }}
            presets={working ? [] : DIFF_PRESETS}
            onApplyPreset={handleApplyPreset}
            showVectors={showRays}
            vectorLabel="Ход лучей"
            onToggleVectors={() => setShowRays((v) => !v)}
            onReset={() => { setShowRays(true); if (working) setMeasurementCm(null); else handleApplyPreset('red-650'); }}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-3 py-2">
            <div className="inline-flex gap-1 rounded-lg border border-slate-200 bg-white p-0.5" role="group" aria-label="Режим изображения">
              <button type="button" aria-pressed={spatial} onClick={()=>setSpatial(true)} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${spatial?'bg-sky-700 text-white':'text-slate-600'}`}>3D-стенд</button>
              <button type="button" aria-pressed={!spatial} onClick={()=>setSpatial(false)} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${!spatial?'bg-sky-700 text-white':'text-slate-600'}`}>Схема</button>
            </div>
            <span className="text-xs text-slate-600">На схеме — отдельная шкала экрана для точного замера.</span>
          </div>
          <div ref={containerRef} className="min-h-[370px] flex-1 lg:min-h-[430px]">
            <canvas ref={canvasRef} className="block h-full w-full" role="img" aria-label={spatial?'3D-оптическая скамья: источник, дифракционная решётка, подвижный экран с максимумами и физической шкалой.':'Слева угловая схема дифракции. Справа экран с физической шкалой от минус 40 до плюс 40 сантиметров.'} />
          </div>
          <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-600">
            {white ? 'Белый свет: центральная полоса и спектры ±1 порядка; на рисунке не показаны более высокие спектры.' : 'Все попадающие на экран максимумы показаны линиями; номера подписаны там, где помещаются.'}
            {' '}Яркость условная; {spatial?'3D-стенд показывает расположение приборов и лучей в перспективе. Точную шкалу откройте в режиме «Схема».':'слева показаны углы, справа — расстояния.'} При θ = 90° максимум не попадает на конечный экран.
          </p>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Период d</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">{res.periodUm.toFixed(2)} мкм</div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Макс. порядок (угол)</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {working ? '—' : white ? `m = ${red.maxOrder}–${violet.maxOrder}` : `m = ${res.maxOrder}`}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">{white ? 'Спектр |x₁|' : '1-й максимум x₁'}</div>
              <div className="font-mono-tech text-sm font-bold text-red-600">
                {working ? measurementCm === null ? 'Измерьте' : `±${measurementCm.toFixed(1)} см` : positionText}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Угол |θ₁|</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">{working ? '—' : angleText}</div>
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
            {!working && <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700">
              <input type="checkbox" checked={isWhiteLight} onChange={(e) => setIsWhiteLight(e.target.checked)} className="accent-sky-600" />
              Белый свет
            </label>}
          </div>

          {working ? <div className="space-y-2 text-xs text-slate-700">
            <div>Источник: монохроматический, λ неизвестна.</div>
            <div>N = 500 штр/мм, L = 0.50 м.</div>
            <button type="button" onClick={measure} className="w-full rounded-lg bg-sky-600 px-3 py-2 font-semibold text-white hover:bg-sky-700">Снять замер x₁</button>
            {measurementCm !== null && <p role="status" className="rounded-md bg-sky-50 p-2 font-semibold text-sky-800">Измерено: |x₁| = {measurementCm.toFixed(1)} см. Переведите в метры перед расчётом.</p>}
          </div> : <div className="space-y-3 text-xs">
            {!white && (
              <div>
                <div className="mb-1 flex justify-between font-semibold">
                  <span>Длина волны λ (нм)</span>
                  <span className="font-mono-tech text-red-600">{wavelengthNm} нм</span>
                </div>
                <input type="range" aria-label="Длина волны λ (нм)" min={380} max={760} step={10} value={wavelengthNm} onChange={(e) => setWavelengthNm(Number(e.target.value))} className="w-full accent-red-600" />
              </div>
            )}
            {white && <p className="rounded-md bg-slate-50 p-2 text-slate-600">Видимый спектр: 380–760 нм; значения относятся к его краям.</p>}
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Штрихов на мм (N)</span>
                <span className="font-mono-tech text-sky-700">{linesPerMm} мм⁻¹</span>
              </div>
              <input type="range" aria-label="Штрихов на мм (N)" min={100} max={1000} step={50} value={linesPerMm} onChange={(e) => setLinesPerMm(Number(e.target.value))} className="w-full accent-sky-600" />
            </div>
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Расстояние до экрана L (м)</span>
                <span className="font-mono-tech text-emerald-700">{screenDistanceM.toFixed(2)} м</span>
              </div>
              <input type="range" aria-label="Расстояние до экрана L (м)" min={0.2} max={1.5} step={0.05} value={screenDistanceM} onChange={(e) => setScreenDistanceM(Number(e.target.value))} className="w-full accent-emerald-600" />
            </div>
          </div>}
        </div>

        {!working ? (
          <LiveFormulaCard items={[
            {
              label: '1. Период решётки',
              symbolic: 'd = 1000 / N (мкм)',
              substituted: `1000 / ${linesPerMm}`,
              result: `${res.periodUm.toFixed(2)} мкм`,
              accentClass: 'text-sky-700',
            },
            {
              label: white ? '2. Спектр первого порядка' : '2. Условие максимума',
              symbolic: 'd · sin θ₁ = λ',
              substituted: white ? 'λ = 380–760 нм → |θ₁|' : firstOrder ? `${(res.periodUm * 1000).toFixed(0)} нм · sin(${firstOrder.thetaDeg.toFixed(2)}°) ≈ λ` : 'нет',
              result: white ? angleText : `${wavelengthNm} нм`,
              accentClass: 'text-emerald-600',
            },
            { label: '3. Положение на экране', symbolic: '|x₁| = L · tan |θ₁|', substituted: white ? 'Диапазон от фиолетового до красного' : `100 · ${distance.toFixed(2)} · tan(${firstOrder?.thetaDeg.toFixed(2)}°)`, result: positionText, accentClass: 'text-red-600' },
          ]} />
        ) : (
          <LabWorkPanel
            goal="Определить неизвестную длину волны света λ с помощью дифракционной решётки."
            steps={[
              'Используйте решётку N = 500 штр/мм (d = 2000 нм) и L = 0.50 м.',
              'Снимите положение 1-го максимума x₁ на экране. Переведите x₁ из сантиметров в метры.',
              'Вычислите λ = d·|x₁| / √(L² + x₁²), где x₁ и L в метрах, d в нм.',
            ]}
            targetLabel="Длина волны λ"
            targetUnit="нм"
            referenceValue={HIDDEN_WAVELENGTH_NM}
            tolerancePercent={5}
            disabledReason={measurementCm === null ? 'Сначала снимите показание экрана.' : undefined}
            hintText="Умножьте d (2000 нм) на |x₁| / √(L² + x₁²)."
          />
        )}
      </aside>
    </div>
  );
};
