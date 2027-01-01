import { MeasurementTable } from '../../components/common/MeasurementTable';
import { useSavedLabState } from '../../utils/useSavedLabState';
import { capacitor as draftSchemas } from '../../utils/generatedDraftSchemas';
import React, { useEffect, useRef, useState } from 'react';
import { Activity, BatteryCharging, Plus, Trash2, X } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computeCapacitor } from '../../physics/capacitor';
import { canWriteMeasurement, capacitorReadingPf, instrumentReading, MEASUREMENT_JOURNAL_LIMIT, writeMeasurement } from '../../physics/electrothermoMeasurements';
import { labAudio } from '../../utils/sound';
import { drawCapacitor3D } from '../electrical/scene3d';
import { useSwitchTapGesture } from '../electrical/useSwitchTapGesture';
import { ViewSwitch } from '../electrical/ViewSwitch';
import { bench, casing, digitalMeter, fastener, groundedShadow, knife, path, poly, roundBox, shade, terminal, text, wire } from '../electrical/bench';
import type { LabMode, LabPreset } from '../types';

interface CapRecord {
  id: number;
  key: string;
  voltage: number;
  charge: number;
  gapMm: number;
  invGap: number;
  capPf: number;
}

const CAP_PRESETS: LabPreset[] = [
  {
    id: 'air',
    label: 'Воздушный (12 В, d=1 мм)',
    description: 'S=200 см², d=1 мм, εᵣ=1 → C ≈ 177 пФ, q ≈ 2.13 нКл',
  },
  {
    id: 'dielectric-isolated',
    label: 'Диэлектрик εᵣ=4 (изолирован)',
    description: 'Заряд q неизменен, напряжение U и энергия W падают в 4 раза',
  },
];

export const CapacitorLab: React.FC = () => {
  const [mode, setMode] = useSavedLabState<LabMode>('capacitor','mode','free',draftSchemas.mode);
  const [spatial,setSpatial]=useState(true);
  const [switchRevision,setSwitchRevision]=useState(0);
  const [freeArea, setAreaCm2] = useSavedLabState<number>('capacitor','freeArea',200,draftSchemas.freeArea);
  const [freeGap, setGapMm] = useSavedLabState<number>('capacitor','freeGap',1.0,draftSchemas.freeGap);
  const [freeEpsilon, setEpsilonR] = useSavedLabState<number>('capacitor','freeEpsilon',1.0,draftSchemas.freeEpsilon);
  const [freeConnected, setIsConnected] = useSavedLabState<boolean>('capacitor','freeConnected',true,draftSchemas.freeConnected);
  const [freeVoltage, setSourceVoltageV] = useSavedLabState<number>('capacitor','freeVoltage',12,draftSchemas.freeVoltage);
  const [isolatedChargeNc, setIsolatedChargeNc] = useSavedLabState<number>('capacitor','isolatedChargeNc',2.125,draftSchemas.isolatedChargeNc);
  const [showField, setShowField] = useState<boolean>(true);
  const [allRecords, setRecords] = useSavedLabState<CapRecord[]>('capacitor','allRecords',[],draftSchemas.allRecords);
  const [labGap, setLabGap] = useSavedLabState('capacitor','labGap',1,draftSchemas.labGap);
  const areaCm2=mode==='labwork'?200:freeArea;
  const gapMm=mode==='labwork'?labGap:freeGap;
  const epsilonR=mode==='labwork'?1:freeEpsilon;
  const isConnected=mode==='labwork'?true:freeConnected;
  const sourceVoltageV=mode==='labwork'?12:freeVoltage;
  const seriesKey=mode+':'+areaCm2+':'+epsilonR;
  const records=allRecords.filter(r=>r.key===seriesKey);
  const clearSeries=()=>setRecords(prev=>prev.filter(r=>r.key!==seriesKey));
  const labReference=capacitorReadingPf(records);

  const metrics = computeCapacitor({
    areaCm2,
    gapMm,
    epsilonR,
    isConnected,
    sourceVoltageV,
    isolatedChargeNc,
  });

  const sameReading=(r:CapRecord)=>r.key===seriesKey&&r.gapMm===gapMm&&r.voltage===instrumentReading(metrics.voltageV,2);
  const journalFull=!canWriteMeasurement(allRecords,sameReading);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hits=useRef<{x:number,y:number,radius:number}[]>([]);

  const gesture=useSwitchTapGesture(JSON.stringify([mode,switchRevision,spatial,areaCm2,gapMm,epsilonR,isConnected,sourceVoltageV,isolatedChargeNc]));
  const onSwitch=(e:React.PointerEvent<HTMLCanvasElement>)=>{
    if(mode==='labwork')return false;
    const rect=e.currentTarget.getBoundingClientRect();
    return hits.current.some(hit=>Math.hypot(e.clientX-rect.left-hit.x,e.clientY-rect.top-hit.y)<hit.radius);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = (): void => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(350, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if(spatial){
        hits.current=drawCapacitor3D(ctx,width,height,{area:areaCm2,gap:gapMm,epsilon:epsilonR,connected:isConnected,sourceV:sourceVoltageV,showField,metrics});
        return;
      }
      bench(ctx,width,height,height*.68);
      const stageW=Math.min(width-12,700), margin=(width-stageW)/2;
      const stageTop=32,stageBottom=height-25;
      groundedShadow(ctx,width/2,stageBottom+5,stageW*.5,16,.24);
      roundBox(ctx,margin+1,stageTop+5,stageW,stageBottom-stageTop,8,'#a7b8c0');
      roundBox(ctx,margin,stageTop,stageW,stageBottom-stageTop,8,shade(ctx,margin,stageTop,margin+stageW,stageBottom,[[0,'#f7fafb'],[.55,'#e9eff1'],[1,'#dce6e8']]),'#b1c0c6');
      for(const x of [margin+8,margin+stageW-8])for(const y of [stageTop+8,stageBottom-8])fastener(ctx,x,y,2.5);

      const cx=width/2,cy=(stageTop+stageBottom)/2-5;
      const wide=Math.min(1,Math.max(0,(stageW-270)/350));
      const plateW=Math.max(54,Math.min(stageW-170,338)*(.60+.4*areaCm2/400));
      const gapPx=(43+gapMm/3*75)*(1+wide*.19);
      const thick=11+4*wide;
      const topY=cy-gapPx/2-thick,botY=cy+gapPx/2;
      const pl=cx-plateW/2,pr=cx+plateW/2;
      const topLead=topY+thick/2,botLead=botY+thick/2;
      const batX=margin+21+18*wide,voltX=margin+stageW-30-17*wide;
      const bladeEnd=pl-6,bladeStart=Math.max(batX+8,bladeEnd-25-7*wide);
      const sourceW=35+18*wide,sourceH=62,sourceY=cy-sourceH/2;
      hits.current=[topLead,botLead].map(y=>({x:(bladeStart+bladeEnd)/2,y,radius:20}));

      // Both source leads have genuine series contacts; when open neither
      // touches an obkladka. The ideal voltmeter always remains across them.
      wire(ctx,[[batX,sourceY],[batX,topLead],[bladeStart,topLead]],'#a8574c',3);
      wire(ctx,[[batX,sourceY+sourceH],[batX,botLead],[bladeStart,botLead]],'#5b7484',3);
      wire(ctx,[[bladeEnd,topLead],[pl,topLead]],'#a8574c',3);
      wire(ctx,[[bladeEnd,botLead],[pl,botLead]],'#5b7484',3);
      knife(ctx,bladeStart,bladeEnd,topLead,isConnected,false,-15);
      knife(ctx,bladeStart,bladeEnd,botLead,isConnected,false,15);
      wire(ctx,[[pr,topLead],[voltX,topLead],[voltX,cy-25]],'#718b97',2.7);
      wire(ctx,[[pr,botLead],[voltX,botLead],[voltX,cy+25]],'#718b97',2.7);

      // The source housing with its standard battery plates, connected to its
      // two actual leads. A label on the case is its set voltage, not the meter.
      casing(ctx,batX-sourceW/2,sourceY,sourceW,sourceH);
      terminal(ctx,batX,sourceY,4,'#c46858');terminal(ctx,batX,sourceY+sourceH,4,'#91acbe');
      text(ctx,'БП',batX,sourceY+13,{size:10,color:'#e0ebef',weight:700});
      path(ctx,[[batX,sourceY+16],[batX,sourceY+22]],'#d3dee1',1.6);
      path(ctx,[[batX-9,sourceY+22],[batX+9,sourceY+22]],'#e6b3a3',2.6);
      path(ctx,[[batX-6,sourceY+34],[batX+6,sourceY+34]],'#e2edf1',3);
      path(ctx,[[batX,sourceY+34],[batX,sourceY+39]],'#d3dee1',1.4);
      roundBox(ctx,batX-sourceW/2+4,sourceY+40,sourceW-8,15,2,'#d2e2de','#526a72',.7);
      text(ctx,sourceVoltageV+' В',batX,sourceY+51,{size:10,color:'#24434a',weight:700,mono:true,maxWidth:sourceW-11});

      digitalMeter(ctx,voltX,cy,54+27*wide,50,'V',metrics.voltageV.toFixed(2),'В','v','#a7c2ba');

      // Volumetric slab: translucent dielectric fills the separation, the edges
      // make its presence clear without hiding the field or moving any terminals.
      if(epsilonR>1.05){
        const dl=pl+4,dw=plateW-8,dh=botY-(topY+thick);
        roundBox(ctx,dl,topY+thick,dw,dh,3,shade(ctx,dl,topY+thick,dl+dw,botY,[[0,'rgba(198,230,235,.82)'],[.45,'rgba(133,198,209,.56)'],[1,'rgba(101,164,186,.75)']]),'#81abb9',1);
        path(ctx,[[dl+3,topY+thick+3],[dl+3,botY-3],[dl+dw-5,botY-3]],'rgba(243,253,254,.93)',1.4);
        const str=width>500?'Диэлектрик · εᵣ = '+epsilonR.toFixed(1):'εᵣ = '+epsilonR.toFixed(1);
        const pillW=Math.min(plateW-8,width>500?141:70);
        roundBox(ctx,cx-pillW/2,cy-10,pillW,20,4,'rgba(244,251,252,.94)','#80a4af',.7);
        text(ctx,str,cx,cy+4,{size:10,color:'#345863',weight:700,maxWidth:pillW-6});
      }
      if(showField){
        const count=Math.max(1,Math.min(Math.floor(plateW/12),Math.round(1+2*Math.log1p(metrics.fieldStrengthVm/2500))));
        for(let i=1;i<=count;i++){
          const x=pl+i*plateW/(count+1),y0=topY+thick+4,y1=botY-5;
          const ec='#377e69';
          // Leave the dielectric's value readable while preserving the downward
          // direction of each field line through the material.
          if(epsilonR>1.05&&Math.abs(x-cx)<(width>500?69:35)){
            path(ctx,[[x,y0],[x,Math.max(y0,cy-12)]],ec,1.45);
            path(ctx,[[x,Math.min(cy+12,y1)],[x,y1]],ec,1.45);
          }else path(ctx,[[x,y0],[x,y1]],ec,1.45);
          poly(ctx,[[x,y1+1],[x-3.3,y1-6],[x+3.3,y1-6]],ec);
        }
      }

      // Beveled solid metal obkladki with bright upper bevels and insulating
      // terminal washers. Red and blue edges encode charge, not the material.
      const plate=(y:number,positive:boolean)=>{
        const color=positive?'#ac594e':'#416f93',edge=positive?'#713f3b':'#36586c';
        roundBox(ctx,pl+1,y+2,plateW,thick,3,'rgba(36,57,66,.23)');
        roundBox(ctx,pl,y,plateW,thick,3,shade(ctx,pl,y,pl,y+thick,[[0,'#f0f4f5'],[.33,'#c6d2d7'],[.66,'#93a6ae'],[1,'#778e99']]),'#758a92',.9);
        roundBox(ctx,pl+2,y+(positive?thick-5:1),plateW-4,4,1.4,color,edge,.5);
        path(ctx,[[pl+5,y+1.2],[pr-5,y+1.2]],'rgba(255,255,255,.92)',1.25);
        for(const x of [pl,pr])terminal(ctx,x,y+thick/2,3.5,positive?'#cb8274':'#85a4bb');
        const n=Math.max(3,Math.min(Math.floor(plateW/12),Math.round(metrics.chargeNc*1.6)));
        for(let k=1;k<=n;k++)text(ctx,positive?'+':'−',pl+k*plateW/(n+1),y+thick*.78,{size:10.5,color:positive?'#743d35':'#204966',weight:700});
      };
      plate(topY,true);plate(botY,false);
      text(ctx,`+q = ${metrics.chargeNc.toFixed(3)} нКл`,cx,topY-9,{size:11,mono:true,color:'#8e463d',weight:700,maxWidth:Math.min(stageW-22,plateW+60)});
      text(ctx,`−q = −${metrics.chargeNc.toFixed(3)} нКл`,cx,botY+thick+17,{size:11,mono:true,color:'#315d80',weight:700,maxWidth:Math.min(stageW-22,plateW+60)});
      text(ctx,isConnected?'Подключён · U = const':'Изолирован · q = const',width/2,20,{size:12,color:isConnected?'#226b57':'#966732',weight:700,maxWidth:width-14});
      text(ctx,'Обкладки и поле — в условном масштабе',cx,stageBottom-13,{size:10.5,color:'#526c78',maxWidth:stageW-20});

    };

    draw();
    const obs = new ResizeObserver(draw);
    obs.observe(container);
    return () => obs.disconnect();
  }, [areaCm2, gapMm, epsilonR, isConnected, sourceVoltageV, showField, metrics, spatial]);

  const handleToggleConnection = (): void => {
    labAudio.playClick();
    if (mode==='labwork') return;
    if (isConnected) {
      setIsolatedChargeNc(metrics.chargeNc);
      setIsConnected(false);
    } else {
      setIsConnected(true);
    }
  };

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    if (mode==='labwork') return;
    setSwitchRevision(v=>v+1);
    if (presetId === 'air') {
      setAreaCm2(200);
      setGapMm(1.0);
      setEpsilonR(1.0);
      setSourceVoltageV(12);
      setIsConnected(true);
    } else if (presetId === 'dielectric-isolated') {
      setAreaCm2(200);
      setGapMm(1.0);
      setSourceVoltageV(12);
      setIsolatedChargeNc(2.125);
      setIsConnected(false);
      setEpsilonR(4.0);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            gradeLabel="10 класс • Электростатика"
            title="8. Плоский конденсатор (ёмкость, поле и энергия)"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              setMode(m);
            }}
            presets={mode==='free'?CAP_PRESETS:[]}
            vectorLabel="Линии поля"
            onApplyPreset={handleApplyPreset}
            showVectors={showField}
            onToggleVectors={() => {
              labAudio.playClick();
              setShowField((v) => !v);
            }}
            onReset={() => {clearSeries(); if (mode==='labwork') {setSwitchRevision(v=>v+1);setLabGap(1);} else handleApplyPreset('air');setShowField(true);}}
          />

          <ViewSwitch spatial={spatial} onChange={setSpatial} hint="Вертикальные обкладки в 3D; зазор показан увеличенным."/>
          <div ref={containerRef} className="h-[350px] lg:h-[420px]">
            <canvas ref={canvasRef} aria-label={spatial?'Пространственный стенд с металлическими обкладками, диэлектриком, источником и вольтметром':'Две обкладки конденсатора, поле и вольтметр'}
              onPointerDown={e=>gesture.down(e,onSwitch(e))}
              onPointerMove={gesture.move} onPointerCancel={gesture.cancel} onPointerLeave={gesture.cancel}
              onPointerUp={e=>{if(gesture.up(e,onSwitch(e)))handleToggleConnection();}} className="block h-full w-full cursor-pointer touch-pan-y" />
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">{mode==='labwork'?'Ёмкость (рассчитать)':'Ёмкость C'}</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {mode==='labwork'?'?':metrics.capacitancePf.toFixed(1)+' пФ'}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Напряжение U</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {metrics.voltageV.toFixed(2)} В
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Заряд q</div>
              <div className="font-mono-tech text-sm font-bold text-red-600">
                {metrics.chargeNc.toFixed(3)} нКл
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">{mode==='labwork'?'Поле E':'Энергия W'}</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {mode==='labwork'?(metrics.fieldStrengthVm/1000).toFixed(2)+' кВ/м':metrics.energyNj.toFixed(2)+' нДж'}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-600" />
            <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
              {mode==='labwork'?'Измеренный заряд q от 1/d (U = const)':'Зависимость ёмкости C от 1/d'}
            </h3>
          </div>
          <p className="mb-2 text-xs text-slate-600">{mode==='labwork'?'По значениям U и q вычислите C самостоятельно.':'Точки относятся к текущим S и εᵣ. При смене этих параметров открывается другая серия измерений.'}</p>
          <LiveChartCanvas mode="scatter-line"
            points={records.map(r=>({x:r.invGap,y:mode==='labwork'?r.charge:r.capPf}))}
            slope={metrics.capacitancePf * gapMm} showTheory={mode==='free'}
            maxX={3.5}
            maxY={mode==='labwork'?Math.max(1,...records.map(r=>r.charge))*1.08:Math.max(metrics.capacitancePf*gapMm*3.5,...records.map(r=>r.capPf))*1.05}
            xLabel="1/d, мм⁻¹" yLabel={mode==='labwork'?'q, нКл':'C, пФ'}
          />
        </section>
      </div>

      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <BatteryCharging className="h-4 w-4 text-sky-600" />
              Параметры конденсатора
            </h3>
            <button
              type="button"
              onClick={handleToggleConnection}
              disabled={mode==='labwork'}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                isConnected
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                  : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
              }`}
            >
              {isConnected ? 'Подключён' : 'Изолирован'}
            </button>
          </div>

          <div className="space-y-2.5 text-xs">
            {mode==='labwork' && <p className="rounded-lg bg-slate-50 p-2 text-xs">Для этой работы S=200 см², εᵣ=1, U=12 В закреплены; меняйте только зазор. Шаг показаний заряда — 0,001 нКл.</p>}
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Площадь пластин S (см²)</span>
                <span className="font-mono-tech text-sky-700">{areaCm2} см²</span>
              </div>
              <input
                type="range" aria-label="Площадь пластин S, см²" disabled={mode==='labwork'}
                min={100}
                max={400}
                step={25}
                value={areaCm2}
                onChange={(e) => setAreaCm2(Number(e.target.value))}
                className="w-full accent-sky-600"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Зазор d (мм)</span>
                <span className="font-mono-tech text-emerald-700">{gapMm.toFixed(1)} мм</span>
              </div>
              <input
                type="range" aria-label="Зазор d, мм"
                min={0.3}
                max={3.0}
                step={0.1}
                value={gapMm}
                onChange={(e) => (mode==='labwork'?setLabGap:setGapMm)(Number(e.target.value))}
                className="w-full accent-emerald-600"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Диэлектрик εᵣ</span>
                <span className="font-mono-tech text-sky-700">{epsilonR.toFixed(1)}</span>
              </div>
              <input
                type="range" aria-label="Диэлектрическая проницаемость εᵣ" disabled={mode==='labwork'}
                min={1.0}
                max={8.0}
                step={0.5}
                value={epsilonR}
                onChange={(e) => setEpsilonR(Number(e.target.value))}
                className="w-full accent-sky-600"
              />
            </div>

            {isConnected && (
              <div>
                <div className="mb-1 flex justify-between font-semibold">
                  <span>Напряжение U (В)</span>
                  <span className="font-mono-tech text-red-600">{sourceVoltageV} В</span>
                </div>
                <input
                  type="range" aria-label="Напряжение источника U, В" disabled={mode==='labwork'}
                  min={1}
                  max={12}
                  step={1}
                  value={sourceVoltageV}
                  onChange={(e) => setSourceVoltageV(Number(e.target.value))}
                  className="w-full accent-red-600"
                />
              </div>
            )}
          </div>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Электроёмкость',
                symbolic: 'C = ε₀ · εᵣ · S / d (Ф); 1 Ф = 10¹² пФ',
                substituted: `10¹² · 8.854·10⁻¹² · ${epsilonR} · ${(areaCm2 * 1e-4).toFixed(5)} / ${(gapMm * 1e-3).toFixed(4)}`,
                result: `${metrics.capacitancePf.toFixed(1)} пФ`,
                accentClass: 'text-sky-700',
              },
              {
                label: '2. Напряжённость поля',
                symbolic: 'E = U/d (кВ/м при d в мм)',
                substituted: `${metrics.voltageV.toFixed(3)} / ${gapMm.toFixed(3)}`,
                result: `${(metrics.fieldStrengthVm/1000).toFixed(3)} кВ/м`,
                accentClass: 'text-emerald-700',
              },
              {
                label: '3. Энергия поля' ,
                symbolic: 'W = q · U / 2 (q в нКл)',
                substituted: `${metrics.chargeNc.toFixed(4)} · ${metrics.voltageV.toFixed(4)} / 2`,
                result: `${metrics.energyNj.toFixed(2)} нДж`,
                accentClass: 'text-emerald-600',
              },
            ]}
          />
        ) : (
          <LabWorkPanel automaticSteps={[isConnected&&sourceVoltageV===12&&areaCm2===200&&epsilonR===1,labReference!==null,false]} automaticAnswerStep
            goal="Измерить электроёмкость плоского конденсатора C = q / U при разных зазорах d."
            steps={[
              'В работе заранее установлены U=12 В, S=200 см², εᵣ=1.',
              'Снимите q и U для зазоров d = 0.5, 1.0, 2.0 мм и добавьте в таблицу.',
              'Рассчитайте C = q / U (в пФ) для зазора d = 2,0 мм и проверьте ответ.',
            ]}
            disabledReason={labReference!==null?undefined:'Добавьте три измерения при d = 0,5; 1,0 и 2,0 мм.'}
            targetLabel="Ёмкость C при d = 2 мм"
            targetUnit="пФ"
            referenceValue={labReference ?? 0}
            tolerancePercent={2}
            hintText="Разделите заряд q (в нКл) на U (в В) и умножьте на 1000 для перевода в пФ."
          />
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Таблица замеров</h3>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if(journalFull)return;
                  labAudio.playRecord();
                  setRecords(prev=>writeMeasurement(prev,{
                      id: Math.max(Date.now(),...prev.map(r=>r.id+1)),
                      key: seriesKey,
                      voltage: instrumentReading(metrics.voltageV,2),
                      charge: instrumentReading(metrics.chargeNc,3),
                      gapMm,
                      invGap: 1 / gapMm,
                      capPf: metrics.capacitancePf,
                    },sameReading));
                }}
                disabled={journalFull}
                className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:bg-slate-200 disabled:text-slate-600"
              >
                <Plus className="h-3.5 w-3.5" />
                В таблицу
              </button>
              {records.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    labAudio.playClick();
                    clearSeries();
                  }}
                  aria-label="Очистить измерения текущей серии" className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
          {journalFull&&<p role="status" className="mb-2 text-xs text-slate-700">Журнал заполнен ({MEASUREMENT_JOURNAL_LIMIT} замеров). Удалите ненужную запись в текущей или другой серии измерений, чтобы добавить новую.</p>}
          <div className="overflow-x-auto"><MeasurementTable labId="capacitor" mode={mode} recordCount={records.length} contextLabel={`Площадь пластин S = ${areaCm2} см²; относительная диэлектрическая проницаемость εᵣ = ${epsilonR}`} className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                <th className="py-1">d, мм</th>
                <th className="py-1">1/d, мм⁻¹</th>
                <th className="py-1">U, В</th>
                <th className="py-1">q, нКл</th>
                {mode==='free' && <th className="py-1">C, пФ</th>}
                <th className="py-1 text-right">×</th>
              </tr>
            </thead>
            <tbody className="font-mono-tech divide-y divide-slate-100">
              {records.map((r) => (
                <tr data-measurement-row="true" data-measurement-id={r.id} key={r.id}>
                  <td className="py-1">{r.gapMm.toFixed(1)}</td>
                  <td className="py-1 text-emerald-600">{r.invGap.toFixed(2)}</td>
                  <td className="py-1">{r.voltage.toFixed(2)}</td>
                  <td className="py-1">{r.charge.toFixed(3)}</td>
                  {mode==='free' && <td className="py-1 font-semibold text-sky-700">{r.capPf.toFixed(1)}</td>}
                  <td className="py-1 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        labAudio.playClick();
                        setRecords((prev) => prev.filter((i) => i.id !== r.id));
                      }}
                      aria-label={"Удалить измерение d="+r.gapMm+" мм"} className="rounded p-1 text-slate-400 hover:text-red-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </MeasurementTable></div>
        </div>
      </aside>
    </div>
  );
};
