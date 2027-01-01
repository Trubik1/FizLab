import { MeasurementTable } from '../../components/common/MeasurementTable';
import { useSavedLabState } from '../../utils/useSavedLabState';
import { incline as draftSchemas } from '../../utils/generatedDraftSchemas';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Mountain, Plus, Trash2, X } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computeIncline, stepIncline, type InclineState } from '../../physics/incline';
import { labAudio } from '../../utils/sound';
import { laboratoryBench, contactShadow, finishPlate, screwHead, engravedWeight, steelFinish, darkFinish, physicalExtrusion, physicalCylinder, physicalWheel, spatialIncline } from '../mechanicsScene';
import type { LabMode, LabPreset } from '../types';

interface InclineRecord {
  id: number;
  massKg: number;
  normalN: number;
  frictionN: number;
  uniformUp: boolean;
  angleDeg: number;
  muKinetic: number;
  pullForceN: number;
  muStatic: number;
  sliding: boolean;
}

const INCLINE_PRESETS: LabPreset[] = [
  {
    id: 'slip',
    label: 'Срыв на пороге (29°)',
    description: 'μs=0.5, μk=0.25, угол 29° > θкр=26.6°: брусок начинает скользить вниз',
  },
  {
    id: 'climb',
    label: 'Равномерный подъём (30°)',
    description: 'm=1 кг, θ=30°, μk=0.25 → Fтяги ≈ 7.03 Н, КПД ≈ 69.8%',
  },
];

export const InclineLab: React.FC = () => {
  const [mode, setMode] = useSavedLabState<LabMode>('incline','mode','free',draftSchemas.mode);
  const [massKg, setMassKg] = useSavedLabState<number>('incline','massKg',1.0,draftSchemas.massKg);
  const [angleDeg, setAngleDeg] = useSavedLabState<number>('incline','angleDeg',30,draftSchemas.angleDeg);
  const [muStatic, setMuStatic] = useSavedLabState<number>('incline','muStatic',0.35,draftSchemas.muStatic);
  const [muKinetic, setMuKinetic] = useSavedLabState<number>('incline','muKinetic',0.25,draftSchemas.muKinetic);
  const [pullForceN, setPullForceN] = useSavedLabState<number>('incline','pullForceN',0,draftSchemas.pullForceN);
  const [spatial,setSpatial]=useState(true);
  const [cameraTurn,setCameraTurn]=useState(0);
  const [showVectors, setShowVectors] = useState<boolean>(true);
  const [timeScale, setTimeScale] = useState<number>(1);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [resetSignal, setResetSignal] = useState<number>(0);
  const [records, setRecords] = useSavedLabState<InclineRecord[]>('incline','records',[],draftSchemas.records);

  const lengthM = 2.0;
  const [motion, setMotion] = useState<InclineState>({ distanceM: 1.56, velocityMs: 0, atEnd: false });
  const physicalParams = useMemo(() => ({
    massKg,
    angleDeg,
    lengthM,
    muStatic,
    muKinetic,
    pullForceN,
  }), [massKg, angleDeg, lengthM, muStatic, muKinetic, pullForceN]);
  const metrics = computeIncline(physicalParams, motion.velocityMs);
  const matchingRecords=records.filter(r=>r.angleDeg===angleDeg && r.massKg===massKg && r.muKinetic===muKinetic && r.muStatic===muStatic && r.pullForceN===pullForceN);
  const displayedRecords=mode==='labwork'?matchingRecords:records;
  const savedLift=matchingRecords.find(r=>r.uniformUp);
  const measuredEfficiency=savedLift?100*savedLift.massKg*9.81*Number((lengthM*Math.sin(savedLift.angleDeg*Math.PI/180)).toFixed(2))/(Number(savedLift.pullForceN.toFixed(2))*lengthM):0;
  const uniformUp = !motion.atEnd && motion.velocityMs > 0.03 && Math.abs(metrics.accelerationMs2) < 0.02 && Math.abs(pullForceN - metrics.uniformPullN) < 0.03;

  const viewRef=useRef({spatial,cameraTurn});
  useEffect(()=>{viewRef.current={spatial,cameraTurn};},[spatial,cameraTurn]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rampHandleRef = useRef<HTMLDivElement | null>(null);
  const rampDragRef = useRef<{id:number;startY:number;startAngle:number;degreesPerPixel:number}|null>(null);
  const [draggingRamp,setDraggingRamp]=useState(false);
  const updateRampHandle=(x:number,y:number,width:number,height:number)=>{
    const el=rampHandleRef.current;
    if(el){el.style.left=`${Math.max(22,Math.min(width-22,x))}px`;el.style.top=`${Math.max(22,Math.min(height-22,y))}px`;el.style.visibility='visible';}
  };
  const moveRamp=(e:React.PointerEvent<HTMLDivElement>)=>{
    const d=rampDragRef.current;if(!d||d.id!==e.pointerId)return;
    setAngleDeg(Math.round(Math.min(60,Math.max(5,d.startAngle+(d.startY-e.clientY)*d.degreesPerPixel))));
  };
  // An accepted toolbar action ends the old gesture before changing the stand.
  // Ignore a delayed lost-capture event if a new pointer has since taken over.
  const finishRamp=(e?:React.PointerEvent<HTMLDivElement>)=>{
    const d=rampDragRef.current;
    if(!d||(e&&d.id!==e.pointerId))return;
    rampDragRef.current=null;setDraggingRamp(false);
    const handle=rampHandleRef.current;
    if(handle?.hasPointerCapture(d.id))handle.releasePointerCapture(d.id);
  };
  const motionRef = useRef<InclineState>(motion);
  const startMovingRef = useRef(false);
  const paramsRef = useRef({ physicalParams, showVectors, timeScale, isPaused });

  useEffect(() => {
    paramsRef.current = { physicalParams, showVectors, timeScale, isPaused };
  }, [physicalParams, showVectors, timeScale, isPaused]);

  const lastReset = useRef(`${resetSignal}|${angleDeg}`);
  useEffect(() => {
    const key = `${resetSignal}|${angleDeg}`;
    if (lastReset.current === key) return;
    lastReset.current = key;
    const starting = startMovingRef.current;
    startMovingRef.current = false;
    const next = { distanceM: paramsRef.current.physicalParams.pullForceN > 0 || starting ? 0.3 : 1.56, velocityMs: starting ? 0.5 : 0, atEnd: false };
    motionRef.current = next;
    setMotion(next);
  // The reset button and changing incline angle reset the experiment; changing pull force does not halt an already moving body.
  }, [resetSignal, angleDeg]);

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
      height = Math.max(340, Math.floor(rect.height));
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
    let lastTelemetry = 0;
    const render = (now: number): void => {
      const dt = Math.min((now - last) / 1000, 0.033);
      last = now;

      const cur = paramsRef.current;
      if (!cur.isPaused && !rampDragRef.current) motionRef.current = stepIncline(motionRef.current, cur.physicalParams, dt * cur.timeScale);
      const state = motionRef.current;
      const liveMetrics = computeIncline(cur.physicalParams, state.velocityMs);
      if (now - lastTelemetry > 75) {
        lastTelemetry = now;
        setMotion({ ...state });
      }

      if(viewRef.current.spatial){const upper=spatialIncline(ctx,width,height,cur.physicalParams,liveMetrics,state.distanceM,state.velocityMs,state.atEnd,cur.showVectors,viewRef.current.cameraTurn);updateRampHandle(upper.x,upper.y,width,height);animId=requestAnimationFrame(render);return;}
      laboratoryBench(ctx,width,height);

      const rad = cur.physicalParams.angleDeg * Math.PI / 180;
      const tan = Math.tan(rad);
      const runPx = Math.min(width - 100, (height - 116) / tan);
      const baseLeft = (width - runPx) / 2;
      const baseRight = baseLeft + runPx;
      const baseY = height - 42;
      const risePx = tan * runPx;
      const topX = baseRight;
      const topY = baseY - risePx;
      updateRampHandle(topX,topY,width,height);

      // Adjustable laboratory ramp: a wooden contact surface on a metal support
      // and hinged base. The top edge is *exactly* the simulated slope.
      contactShadow(ctx,width/2,baseY+16,runPx*.62,12,.21);
      finishPlate(ctx,baseLeft-15,baseY,runPx+30,12,steelFinish,3,'#59717d',true,width<450?18:35);
      for(const x of [baseLeft+6,baseRight-6])finishPlate(ctx,x-12,baseY+11,24,5,darkFinish,2);
      const rampDepth=width<450?23:46;
      physicalExtrusion(ctx,[[baseLeft,baseY],[baseRight,baseY],[topX,topY]],rampDepth,'#c9b188','#8c7554');
      const wood=ctx.createLinearGradient(baseLeft,baseY,baseRight,topY);
      wood.addColorStop(0,'#C7AA7D');wood.addColorStop(.45,'#E6D4AE');wood.addColorStop(1,'#CCB58A');
      ctx.fillStyle=wood;ctx.strokeStyle='#917955';ctx.lineWidth=1.1;
      ctx.beginPath();ctx.moveTo(baseLeft,baseY);ctx.lineTo(baseRight,baseY);ctx.lineTo(baseRight,topY);ctx.closePath();ctx.fill();ctx.stroke();
      // Subtle engraved grain, clipped to the physical wedge.
      ctx.save();ctx.beginPath();ctx.moveTo(baseLeft,baseY);ctx.lineTo(baseRight,baseY);ctx.lineTo(baseRight,topY);ctx.closePath();ctx.clip();
      ctx.strokeStyle='rgba(132,105,67,.15)';ctx.lineWidth=.7;
      for(let k=0;k<12;k++){
        const yi=topY+k*(risePx/11);
        ctx.beginPath();ctx.moveTo(baseLeft,yi);ctx.bezierCurveTo(baseLeft+runPx*.35,yi+1.8,baseLeft+runPx*.75,yi-2.4,baseRight,yi);ctx.stroke();
      }
      ctx.restore();
      const slopeAngle=Math.atan2(topY-baseY,topX-baseLeft);
      // A slim calibrated friction surface along the face, below the true contact line.
      const rampLen=Math.hypot(runPx,risePx);
      ctx.save();ctx.translate(baseLeft,baseY);ctx.rotate(slopeAngle);
      finishPlate(ctx,0,0,rampLen,10,['#BAA37F','#E1D1AA','#AA8E65'],2,'#927C57');
      ctx.fillStyle='#354D57';ctx.fillRect(0,0,rampLen,2);
      // Meter marks below the track; 0 and L refer to physical travel coordinate.
      const majorSteps=4;
      for(let i=0;i<=majorSteps;i++){
        const x=i/majorSteps*rampLen;
        ctx.strokeStyle='#6F634E';ctx.lineWidth=.9;ctx.beginPath();ctx.moveTo(x,4);ctx.lineTo(x,9);ctx.stroke();
      }
      ctx.restore();
      // Support column and slotted hinge make the ramp read as an instrument.
      const supportX=baseRight-5;
      if(risePx>32){
        physicalCylinder(ctx,[supportX-2,topY+6],[supportX-2,baseY-3],5,'#adc0c8');
        screwHead(ctx,supportX-2,baseY-7,3);
      }
      screwHead(ctx,baseLeft,baseY+5,4);

      // Exact block position and rotation are unchanged.
      const bx=baseLeft+(topX-baseLeft)*(state.distanceM/cur.physicalParams.lengthM);
      const by=baseY+(topY-baseY)*(state.distanceM/cur.physicalParams.lengthM);
      if(cur.physicalParams.pullForceN>0 && state.distanceM < cur.physicalParams.lengthM*.89){
        ctx.strokeStyle='#5F747E';ctx.lineWidth=1.5;ctx.beginPath();
        ctx.moveTo(bx+Math.cos(slopeAngle)*24+Math.sin(slopeAngle)*17,by+Math.sin(slopeAngle)*24-Math.cos(slopeAngle)*17);
        const pulleyX=topX+Math.sin(slopeAngle)*17,pulleyY=topY-Math.cos(slopeAngle)*17;
        ctx.lineTo(pulleyX,pulleyY);ctx.stroke();
        // Steel guide pulley is fixed to a short bracket at the upper end.
        ctx.strokeStyle='#647E89';ctx.lineWidth=5;ctx.lineCap='round';
        ctx.beginPath();ctx.moveTo(topX,topY+4);ctx.lineTo(pulleyX,pulleyY);ctx.stroke();
        const pulley=ctx.createRadialGradient(pulleyX-2,pulleyY-2,.5,pulleyX,pulleyY,8);
        pulley.addColorStop(0,'#E6F1F4');pulley.addColorStop(.65,'#A9BCC4');pulley.addColorStop(1,'#4D6673');
        ctx.fillStyle=pulley;ctx.strokeStyle='#536E79';ctx.lineWidth=1;
        physicalWheel(ctx,pulleyX,pulleyY,7,5);
        ctx.lineCap='butt';
      }
      ctx.save();ctx.translate(bx,by);ctx.rotate(slopeAngle);
      engravedWeight(ctx,-24,-34,48,34,cur.showVectors?'':`${cur.physicalParams.massKg.toFixed(1)} кг`,'cool');
      if(cur.physicalParams.pullForceN>0){ctx.strokeStyle='#566E77';ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(26,-17,3,0,Math.PI*2);ctx.stroke();}
      ctx.restore();
      // Arc marks the exact angle at the hinge, not an independently fitted illustration.
      const arcR=Math.min(54,runPx*.35);
      ctx.strokeStyle='#58767C';ctx.lineWidth=1.5;
      ctx.beginPath();ctx.arc(baseLeft,baseY,arcR,slopeAngle,0);ctx.stroke();
      if(rad>.18) {
        ctx.fillStyle='#405D66';ctx.textAlign='center';ctx.font='700 10px system-ui,sans-serif';
        ctx.fillText(`${cur.physicalParams.angleDeg}°`,baseLeft+Math.cos(slopeAngle/2)*(arcR+14),baseY+Math.sin(slopeAngle/2)*(arcR+14));
      }

      if (cur.showVectors) {
        const cx = bx + Math.sin(slopeAngle) * 18;
        const cy = by - Math.cos(slopeAngle) * 18;
        const mg = cur.physicalParams.massKg * 9.81;
        const vectors = [
          {dx:0,dy:mg,color:'#C22C29',label:'mg'},
          {dx:Math.sin(slopeAngle)*liveMetrics.normalN,dy:-Math.cos(slopeAngle)*liveMetrics.normalN,color:'#147C61',label:'N'},
          {dx:Math.cos(slopeAngle)*liveMetrics.actualFrictionN,dy:Math.sin(slopeAngle)*liveMetrics.actualFrictionN,color:'#976218',label:'Fтр'},
          {dx:Math.cos(slopeAngle)*cur.physicalParams.pullForceN,dy:Math.sin(slopeAngle)*cur.physicalParams.pullForceN,color:'#236B91',label:'Fтяги'},
        ];
        // Use one scale for all forces; shrink only if an arrow would leave the scene.
        let scale=56/Math.max(mg,cur.physicalParams.pullForceN,1);
        for(const v of vectors){
          if(v.dx>0)scale=Math.min(scale,(width-8-cx)/v.dx);
          if(v.dx<0)scale=Math.min(scale,(cx-8)/-v.dx);
          if(v.dy>0)scale=Math.min(scale,(height-12-cy)/v.dy);
          if(v.dy<0)scale=Math.min(scale,(cy-49)/-v.dy);
        }
        scale=Math.max(.3,scale);
        const box={x:cx-32,y:cy-30,w:64,h:60};
        const occupied=[box,{x:0,y:0,w:width,h:44}];
        const overlaps=(a:typeof box,b:typeof box)=>a.x<b.x+b.w+2&&a.x+a.w+2>b.x&&a.y<b.y+b.h+2&&a.y+a.h+2>b.y;
        ctx.font='700 10.5px system-ui,sans-serif';
        const endpoints=vectors.filter(v=>Math.hypot(v.dx*scale,v.dy*scale)>=1).map(v=>{
          const x=cx+v.dx*scale,y=cy+v.dy*scale,angle=Math.atan2(v.dy,v.dx);
          ctx.strokeStyle=v.color;ctx.fillStyle=v.color;ctx.lineWidth=2;
          ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(x,y);ctx.stroke();
          const arrowHead=Math.min(7,Math.hypot(v.dx*scale,v.dy*scale)*.65);
          ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-arrowHead*Math.cos(angle-.5),y-arrowHead*Math.sin(angle-.5));
          ctx.lineTo(x-arrowHead*Math.cos(angle+.5),y-arrowHead*Math.sin(angle+.5));ctx.closePath();ctx.fill();
          return {...v,x,y};
        });
        for(const v of endpoints){
          const w=Math.ceil(ctx.measureText(v.label).width+10),h=17;
          const candidates=[];
          for(const d of [7,19,31]){
            for(const [ox,oy] of [[d,-h/2],[-w-d,-h/2],[-w/2,d],[-w/2,-h-d],[d,d],[-w-d,d],[d,-h-d],[-w-d,-h-d]]){
              const candidate={x:Math.max(3,Math.min(width-w-3,v.x+ox)),y:Math.max(46,Math.min(height-h-3,v.y+oy)),w,h};
              candidates.push(candidate);
            }
          }
          const placed=candidates.find(c=>!occupied.some(b=>overlaps(c,b)))??candidates[0];
          occupied.push(placed);
          const anchorX=Math.max(placed.x,Math.min(placed.x+w,v.x));
          const anchorY=Math.max(placed.y,Math.min(placed.y+h,v.y));
          if(Math.hypot(anchorX-v.x,anchorY-v.y)>6){
            ctx.strokeStyle=v.color;ctx.lineWidth=.65;ctx.beginPath();ctx.moveTo(v.x,v.y);ctx.lineTo(anchorX,anchorY);ctx.stroke();
          }
          ctx.fillStyle='rgba(250,252,250,.93)';ctx.strokeStyle=v.color;ctx.lineWidth=.8;
          ctx.beginPath();ctx.roundRect(placed.x,placed.y,w,h,4);ctx.fill();ctx.stroke();
          ctx.fillStyle=v.color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(v.label,placed.x+w/2,placed.y+h/2+.5);
        }
        // The forces originate at the centre of mass, so a plaque under
        // their arrows is hard to read on narrow screens. Put the mass in a
        // neutral callout outside the same reserved block/force-label boxes.
        const massLabel=`m = ${cur.physicalParams.massKg.toFixed(1)} кг`;
        const mw=Math.ceil(ctx.measureText(massLabel).width+11),mh=18;
        const massPositions=[];
        for(const d of [38,52,68]){
          for(const [ox,oy] of [[-mw-d,-mh/2],[d,-mh/2],[-mw/2,-mh-d],[-mw/2,d],[-mw-d,-mh-d],[d,-mh-d]]){
            massPositions.push({x:Math.max(3,Math.min(width-mw-3,cx+ox)),y:Math.max(46,Math.min(height-mh-3,cy+oy)),w:mw,h:mh});
          }
        }
        const massBox=massPositions.find(b=>!occupied.some(o=>overlaps(o,b)))??massPositions[0];
        const anchorX=Math.max(massBox.x,Math.min(massBox.x+mw,cx)),anchorY=Math.max(massBox.y,Math.min(massBox.y+mh,cy));
        // Leader ends on the body perimeter rather than masking the vector origin.
        const mAngle=Math.atan2(anchorY-cy,anchorX-cx);ctx.strokeStyle='#596f79';ctx.lineWidth=.8;
        ctx.beginPath();ctx.moveTo(cx+Math.cos(mAngle)*17,cy+Math.sin(mAngle)*17);ctx.lineTo(anchorX,anchorY);ctx.stroke();
        ctx.fillStyle='#f8fbfc';ctx.strokeStyle='#708792';ctx.lineWidth=.8;ctx.beginPath();ctx.roundRect(massBox.x,massBox.y,mw,mh,4);ctx.fill();ctx.stroke();
        ctx.fillStyle='#344d59';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(massLabel,massBox.x+mw/2,massBox.y+mh/2);
        ctx.textBaseline='alphabetic';
      }
      ctx.fillStyle = '#334155';
      ctx.font = '700 11.5px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`θ = ${cur.physicalParams.angleDeg.toFixed(0)}° • порог срыва ${liveMetrics.criticalAngleDeg.toFixed(1)}°`, 16, 24);
      ctx.fillText(state.atEnd ? 'Конец пути — сбросьте опыт' : `v = ${state.velocityMs.toFixed(2)} м/с`, 16, 40);
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      obs.disconnect();
    };
  }, []);

  const handleApplyPreset = (presetId: string): void => {
    finishRamp();
    labAudio.playClick();
    setIsPaused(false);
    startMovingRef.current = false;
    if (presetId === 'slip') {
      setMassKg(1.0);
      setMuStatic(0.5);
      setMuKinetic(0.25);
      setAngleDeg(29);
      setPullForceN(0);
    } else if (presetId === 'climb') {
      setMassKg(1.0);
      setMuStatic(0.35);
      setMuKinetic(0.25);
      setAngleDeg(30);
      setPullForceN(computeIncline({ massKg: 1, angleDeg: 30, lengthM, muStatic: 0.35, muKinetic: 0.25, pullForceN: 0 }).uniformPullN);
      startMovingRef.current = true;
    }
    setResetSignal((n) => n + 1);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            gradeLabel="9 класс • Динамика и КПД"
            title="11. Наклонная плоскость: трение и КПД"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              if(m===mode)return;finishRamp();setMode(m);setRecords([]);
            }}
            presets={INCLINE_PRESETS}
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
              if(mode==='labwork'){setRecords([]);handleApplyPreset('climb');}
              else {finishRamp();labAudio.playClick();setResetSignal((n) => n + 1);}
            }}
          />

          <div role="group" aria-label="Ракурс экспериментальной установки" className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-3 py-2">
            <button type="button" aria-pressed={spatial} onClick={()=>{if(!spatial){finishRamp();setSpatial(true);}}} className={`min-h-9 rounded-md border px-2.5 text-xs font-bold ${spatial?'border-sky-500 bg-white text-sky-800':'border-slate-300 text-slate-600'}`}>3D-стенд</button>
            <button type="button" aria-pressed={!spatial} onClick={()=>{if(spatial){finishRamp();setSpatial(false);}}} className={`min-h-9 rounded-md border px-2.5 text-xs font-bold ${!spatial?'border-sky-500 bg-white text-sky-800':'border-slate-300 text-slate-600'}`}>Шкала и схема</button>
            {spatial&&<button type="button" aria-label="Повернуть 3D-стенд" onClick={()=>{finishRamp();setCameraTurn(a=>a===0?-.63:0);}} className="min-h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700">Ракурс</button>}
          </div>
          <div ref={containerRef} className="relative min-h-[360px] flex-1 lg:min-h-[410px]">
            <canvas role="img" aria-label="Брусок на наклонной плоскости с углом наклона, силами и направлением движения" ref={canvasRef} className="block h-full w-full" />
            <div ref={rampHandleRef} role="slider" tabIndex={0} aria-label="Подъём края наклонной плоскости" aria-describedby="ramp-drag-tip" aria-orientation="vertical" aria-valuemin={5} aria-valuemax={60} aria-valuenow={angleDeg} aria-valuetext={`${angleDeg}°`}
              className={`absolute grid size-11 -translate-x-1/2 -translate-y-1/2 touch-none select-none place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-sky-600 ${draggingRamp?'cursor-grabbing':'cursor-ns-resize'}`} style={{visibility:'hidden'}}
              onPointerDown={e=>{if(rampDragRef.current||e.button!==0)return;const rect=containerRef.current?.getBoundingClientRect();rampDragRef.current={id:e.pointerId,startY:e.clientY,startAngle:angleDeg,degreesPerPixel:55/Math.max(80,(rect?.height??360)*.55)};e.currentTarget.setPointerCapture(e.pointerId);setDraggingRamp(true);labAudio.playClick();}}
              onPointerMove={moveRamp} onPointerUp={finishRamp} onPointerCancel={finishRamp} onLostPointerCapture={finishRamp}
              onKeyDown={e=>{const value=e.key==='Home'?5:e.key==='End'?60:e.key==='ArrowUp'||e.key==='ArrowRight'?angleDeg+1:e.key==='ArrowDown'||e.key==='ArrowLeft'?angleDeg-1:null;if(value===null)return;e.preventDefault();setAngleDeg(Math.min(60,Math.max(5,value)));}}>
              <span aria-hidden="true" className={`grid size-7 place-items-center rounded-full border-2 border-white text-sm font-bold text-white shadow-md ${draggingRamp?'bg-sky-800':'bg-sky-600'}`}>↕</span>
            </div>
          </div>
          <p id="ramp-drag-tip" className="border-t border-slate-100 px-3 py-1.5 text-xs text-slate-600">Потяните за край с синей меткой или измените его клавишами-стрелками. Наблюдайте движение бруска.</p>

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Реакция N</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {metrics.normalN.toFixed(2)} Н
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Трение Fтр {motion.atEnd ? "(модель)" : metrics.isSliding ? "(скольж.)" : "(покоя)"}</div>
              <div className="font-mono-tech text-sm font-bold text-red-600">
                {Math.abs(metrics.actualFrictionN).toFixed(2)} Н
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Ускорение a</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {motion.atEnd ? "—" : `${metrics.accelerationMs2.toFixed(2)} м/с²`}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">КПД равн. подъёма η</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {mode==='labwork'?'Вычислите':`${metrics.efficiencyPct.toFixed(1)}%`}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-600" />
            <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
              Трение скольжения Fтр от реакции опоры N
            </h3>
          </div>
          <LiveChartCanvas
            mode="scatter-line"
            points={records.filter(r => r.sliding && r.muKinetic === muKinetic).map((r) => ({ x: r.normalN, y: r.frictionN }))}
            slope={muKinetic}
            maxX={30}
            maxY={Math.max(15, ...records.map(r => Math.ceil(r.frictionN * 1.1)))}
            xLabel="N, Н"
            yLabel="Fтр, Н"
          />
        </section>
      </div>

      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Mountain className="h-4 w-4 text-sky-600" />
            Параметры плоскости
          </h3>
          <div className="space-y-2.5 text-xs">
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Угол наклона θ (°)</span>
                <span className="font-mono-tech text-sky-700">{angleDeg}°</span>
              </div>
              <input aria-label="Угол наклона плоскости, °"
                type="range"
                min={5}
                max={60}
                step={1}
                value={angleDeg}
                onChange={(e) => setAngleDeg(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-sky-600"
              />
            </div>
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Масса m (кг)</span>
                <span className="font-mono-tech text-slate-800">{massKg.toFixed(1)} кг</span>
              </div>
              <input aria-label="Масса бруска, кг"
                type="range"
                min={0.2}
                max={3.0}
                step={0.2}
                value={massKg}
                onChange={(e) => setMassKg(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-sky-600"
              />
            </div>
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Трение покоя μs</span><span>{muStatic.toFixed(2)}</span>
              </div>
              <input aria-label="Коэффициент трения покоя" type="range" min={0.05} max={0.9} step={0.05} value={muStatic} onChange={e => {
                const v = Number(e.target.value); setMuStatic(v); if (muKinetic > v) setMuKinetic(v);
              }} className="h-2 w-full accent-slate-600" />
            </div>
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Трение скольжения μk</span>
                <span className="font-mono-tech text-red-600">{muKinetic.toFixed(2)}</span>
              </div>
              <input aria-label="Коэффициент трения скольжения"
                type="range"
                min={0.05}
                max={0.7}
                step={0.05}
                value={muKinetic}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setMuKinetic(v);
                  if (muStatic < v) setMuStatic(v);
                }}
                className="h-2 w-full cursor-pointer accent-red-600"
              />
            </div>
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Сила тяги вверх (Н)</span>
                <span className="font-mono-tech text-emerald-700">{pullForceN.toFixed(2)} Н</span>
              </div>
              <input
                type="range"
                min={0}
                max={25}
                step={0.01}
                aria-label="Сила тяги вверх, Н"
                value={pullForceN}
                onChange={(e) => setPullForceN(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-emerald-600"
              />
            </div>
          </div>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Сила трения скольжения',
                symbolic: 'Fтр = μk · mg cos θ',
                substituted: `${muKinetic.toFixed(2)} · ${metrics.normalN.toFixed(2)}`,
                result: `${metrics.kineticFrictionN.toFixed(2)} Н`,
                accentClass: 'text-red-600',
              },
              {
                label: '2. КПД при равномерном подъёме',
                symbolic: 'η = (mgh) / (F·L) · 100%',
                substituted: `(${massKg}·9.81·${metrics.heightM.toFixed(2)}) / (${metrics.uniformPullN.toFixed(2)}·2)`,
                result: `${metrics.efficiencyPct.toFixed(1)}%`,
                accentClass: 'text-emerald-600',
              },
            ]}
          />
        ) : (
          <LabWorkPanel automaticSteps={[uniformUp||!!savedLift,!!savedLift,false]} automaticAnswerStep
            goal="Определить КПД наклонной плоскости η при равномерном подъёме груза."
            steps={[
              'Получите равномерный подъём. Откройте «Ещё» и выберите пример «Равномерный подъём (30°)».',
              'Пока брусок равномерно движется вверх, зафиксируйте замер («В таблицу»). Рассчитайте Aп = mgh и Aз = Fтяги · L.',
              'Вычислите КПД η = (Aп / Aз) · 100% и проверьте результат.',
            ]}
            targetLabel="КПД наклонной плоскости η"
            targetUnit="%"
            referenceValue={measuredEfficiency}
            disabledReason={savedLift ? undefined : 'Сначала запишите замер равномерного подъёма при этих параметрах.'}
            tolerancePercent={5}
            hintText="Воспользуйтесь формулой η = sin(θ) / (sin(θ) + μk·cos(θ)) · 100%."
          />
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Таблица замеров</h3>
            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={motion.atEnd}
                onClick={() => {
                  labAudio.playRecord();
                  setRecords((prev) => [
                    {
                      id: Date.now(),
                      massKg,
                      normalN: metrics.normalN,
                      frictionN: Math.abs(metrics.actualFrictionN),
                      uniformUp, angleDeg, muKinetic, muStatic, pullForceN, sliding: metrics.isSliding,
                    },
                    ...prev.slice(0, 9),
                  ]);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
              >
                <Plus className="h-3.5 w-3.5" />
                В таблицу
              </button>
              {displayedRecords.length > 0 && (
                <button
                   aria-label={mode === 'labwork' ? 'Очистить текущую серию' : 'Очистить таблицу'} type="button"
                  onClick={() => {
                    labAudio.playClick();
                    const shown = new Set(displayedRecords.map(r => r.id));
                    setRecords(previous => previous.filter(r => !shown.has(r.id)));
                  }}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
          <MeasurementTable labId="incline" mode={mode} data-retained-measurements={records.length > 0} recordCount={displayedRecords.length} contextLabel={mode==='labwork'?`Длина плоскости s = ${lengthM} м; угол ${angleDeg}°; тяга ${pullForceN.toFixed(2)} Н`:undefined} className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                <th className="py-1">m, кг</th>
                <th className="py-1">N, Н</th>
                <th className="py-1">Fтр, Н</th>{mode==='labwork' && <><th className="py-1">Fтяги, Н</th><th className="py-1">h, м</th></>}<th className="py-1">Режим</th>
                <th className="py-1 text-right">×</th>
              </tr>
            </thead>
            <tbody className="font-mono-tech divide-y divide-slate-100">
              {displayedRecords.map((r) => (
                <tr data-measurement-row="true" data-measurement-id={r.id} key={r.id}>
                  <td className="py-1">{r.massKg.toFixed(1)}</td>
                  <td className="py-1 text-emerald-600">{r.normalN.toFixed(2)}</td>
                  <td className="py-1 text-red-600">{r.frictionN.toFixed(2)}</td>{mode==='labwork' && <><td>{r.pullForceN.toFixed(2)}</td><td>{(lengthM*Math.sin(r.angleDeg*Math.PI/180)).toFixed(2)}</td></>}<td className="py-1">{r.uniformUp ? "Подъём" : r.sliding ? "Скольж." : "Покой"}</td>
                  <td className="py-1 text-right">
                    <button
                       aria-label="Удалить замер" type="button"
                      onClick={() => {
                        labAudio.playClick();
                        setRecords((prev) => prev.filter((i) => i.id !== r.id));
                      }}
                      className="rounded p-1 text-slate-400 hover:text-red-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </MeasurementTable>
        </div>
      </aside>
    </div>
  );
};
