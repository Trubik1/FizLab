import { freshObservationId } from '../classical/observationId';
import type { DraftSchema } from '../../utils/savedLabStorage';
import { MeasurementTable } from '../../components/common/MeasurementTable';
import { useSavedLabState } from '../../utils/useSavedLabState';
import { lever as draftSchemas } from '../../utils/generatedDraftSchemas';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Activity, Hand, Scale, Plus, Trash2 } from 'lucide-react';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveChartCanvas } from '../../components/common/LiveChartCanvas';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computeLever, LEVER_LAB_SETUP, leverLabProgress, leverLabReference, type LeverObservation } from '../../physics/lever';
import { labAudio } from '../../utils/sound';
import { laboratoryBench, contactShadow, finishPlate, screwHead, engravedWeight, darkFinish, brassFinish, physicalExtrusion, physicalCylinder, spatialLever } from '../mechanicsScene';
import type { LabMode, LabPreset } from '../types';
import { armFromScreenX, snapLeverArm, weightHandle, type LeverHandle, type LeverSide } from './leverDrag';

type LeverRecord = LeverObservation & { id?:string };
const recordsSchema:DraftSchema={array:{object:{...draftSchemas.records.array.object,id:'string'},optional:['id']}};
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
  const [mode, setMode] = useSavedLabState<LabMode>('lever','mode','free',draftSchemas.mode);
  const [m1Kg, setM1Kg] = useSavedLabState<number>('lever','m1Kg',1.0,draftSchemas.m1Kg);
  const [l1M, setL1M] = useSavedLabState<number>('lever','l1M',1.0,draftSchemas.l1M);
  const [m2Kg, setM2Kg] = useSavedLabState<number>('lever','m2Kg',5.0,draftSchemas.m2Kg);
  const [l2M, setL2M] = useSavedLabState<number>('lever','l2M',0.4,draftSchemas.l2M);
  const [spatial,setSpatial]=useState(true);
  const [cameraTurn,setCameraTurn]=useState(0);
  const [showVectors, setShowVectors] = useState<boolean>(true);
  const [records,setRecords] = useSavedLabState<LeverRecord[]>('lever','records',[],recordsSchema);
  useLayoutEffect(()=>{if(records.some(r=>!r.id))setRecords(prev=>prev.map(r=>r.id?r:{...r,id:freshObservationId()}));},[records,setRecords]);
  const [freeSetup,setFreeSetup]=useSavedLabState('lever','freeSetup',{m1Kg,l1M,m2Kg,l2M},draftSchemas.freeSetup);
  const inWork = mode === 'labwork';
  const currentSetup = {m1Kg,l1M,m2Kg,l2M};
  const labProgress = leverLabProgress(records,currentSetup);
  const labReference = leverLabReference(records,currentSetup);

  const metrics = computeLever({ m1Kg, l1M, m2Kg, l2M });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef=useRef({spatial,cameraTurn});
  useEffect(()=>{viewRef.current={spatial,cameraTurn};},[spatial,cameraTurn]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const leftHandleRef=useRef<HTMLDivElement|null>(null);
  const rightHandleRef=useRef<HTMLDivElement|null>(null);
  const handlesRef=useRef<LeverHandle[]>([]);
  const dragRef=useRef<{side:LeverSide;pointerId:number;offsetX:number;lastClientX:number}|null>(null);
  const [draggingSide,setDraggingSide]=useState<LeverSide|null>(null);
  const handleElement=(side:LeverSide)=>side==='left'?leftHandleRef.current:rightHandleRef.current;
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
      height = Math.max(210, Math.floor(rect.height));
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

    // Place transparent, keyboard-accessible handles over the actual drawn weights.
    // The remaining canvas stays scrollable on a phone.
    const positionHandles=(handles:LeverHandle[])=>{
      handlesRef.current=handles;
      for(const h of handles){
        const el=h.side==='left'?leftHandleRef.current:rightHandleRef.current;
        if(!el)continue;
        const {left,top,right,bottom}=h.bounds;
        el.style.left=`${left}px`;el.style.top=`${top}px`;
        el.style.width=`${right-left}px`;el.style.height=`${bottom-top}px`;
        el.style.visibility='visible';
      }
    };
    let animId = 0;
    const render = (): void => {
      const cur = targetRef.current;
      tiltRef.current += (cur.metrics.targetTiltDeg - tiltRef.current) * 0.12;

      if(viewRef.current.spatial){positionHandles(spatialLever(ctx,width,height,tiltRef.current,cur.m1Kg,cur.l1M,cur.m2Kg,cur.l2M,cur.metrics.isBalanced,cur.metrics.netMomentNm,cur.showVectors,viewRef.current.cameraTurn));animId=requestAnimationFrame(render);return;}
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
      const handles:LeverHandle[]=[];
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
        const side:LeverSide=label==='F₁'?'left':'right';
        const weightCenter={x:anchorX,y:anchorY+hookLen+size*.425};
        handles.push(weightHandle(side,weightCenter,[
          {x:anchorX-size/2,y:anchorY+hookLen-4},
          {x:anchorX+size/2+6,y:anchorY+hookLen+size*.85},
        ],arm=>({
          x:cx+(side==='left'?-arm:arm)*armPx*Math.cos(angle)-9*Math.sin(angle),
          y:cy+(side==='left'?-arm:arm)*armPx*Math.sin(angle)+9*Math.cos(angle)+hookLen+size*.425,
        })));
      };
      drawHangingWeight(x1,cur.m1Kg,'#0284C7','F₁');
      drawHangingWeight(x2,cur.m2Kg,'#059669','F₂');
      positionHandles(handles);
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

  const pointerX=(clientX:number)=>{
    const canvas=canvasRef.current;
    if(!canvas)return 0;
    const rect=canvas.getBoundingClientRect();
    return (clientX-rect.left)*canvas.clientWidth/Math.max(1,rect.width);
  };
  const setArm=(side:LeverSide,arm:number)=>{
    if(inWork && side==='left')return;
    const value=snapLeverArm(arm);
    if(side==='left')setL1M(value);else setL2M(value);
  };
  const startDrag=(side:LeverSide,e:React.PointerEvent<HTMLDivElement>)=>{
    if(!e.isPrimary || e.button!==0 || dragRef.current || (inWork && side==='left'))return;
    const handle=handlesRef.current.find(h=>h.side===side);
    if(!handle)return;
    dragRef.current={side,pointerId:e.pointerId,offsetX:pointerX(e.clientX)-handle.center.x,lastClientX:e.clientX};
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingSide(side);
    labAudio.playClick();
  };
  const moveDrag=(e:React.PointerEvent<HTMLDivElement>)=>{
    const drag=dragRef.current;
    if(!drag||drag.pointerId!==e.pointerId||e.clientX===drag.lastClientX)return;
    const handle=handlesRef.current.find(h=>h.side===drag.side);
    if(!handle)return;
    drag.lastClientX=e.clientX;
    setArm(drag.side,armFromScreenX(handle,pointerX(e.clientX)-drag.offsetX));
  };
  const finishDrag=(e?:React.PointerEvent<HTMLDivElement>)=>{
    const drag=dragRef.current;
    if(!drag||(e&&drag.pointerId!==e.pointerId))return;
    dragRef.current=null;
    setDraggingSide(null);
    const el=handleElement(drag.side);
    if(el?.hasPointerCapture(drag.pointerId))el.releasePointerCapture(drag.pointerId);
  };
  const keyArm=(side:LeverSide,e:React.KeyboardEvent<HTMLDivElement>)=>{
    const arm=side==='left'?l1M:l2M;
    const next=e.key==='Home'?.2:e.key==='End'?1:e.key==='ArrowRight'||e.key==='ArrowUp'?arm+.1:e.key==='ArrowLeft'||e.key==='ArrowDown'?arm-.1:null;
    if(next===null)return;
    e.preventDefault();setArm(side,next);
  };
  const renderHandle=(side:LeverSide)=>{
    if(inWork && side==='left')return null;
    const arm=side==='left'?l1M:l2M;
    const active=draggingSide===side;
    return <div key={side} ref={side==='left'?leftHandleRef:rightHandleRef}
      role="slider" tabIndex={0} aria-label={`${side==='left'?'Левый':'Правый'} груз — положение на рычаге`}
      aria-valuemin={.2} aria-valuemax={1} aria-valuenow={arm} aria-valuetext={`${arm.toFixed(1)} м`}
      aria-orientation="horizontal" aria-describedby="lever-drag-help"
      onPointerDown={e=>startDrag(side,e)} onPointerMove={moveDrag} onPointerUp={finishDrag}
      onPointerCancel={finishDrag} onLostPointerCapture={finishDrag} onKeyDown={e=>keyArm(side,e)}
      className={`absolute select-none touch-none rounded-lg outline-offset-2 focus-visible:outline-2 focus-visible:outline-sky-600 ${active?'cursor-grabbing ring-2 ring-sky-500/80':'cursor-grab hover:ring-2 hover:ring-sky-500/60'}`}
      style={{visibility:'hidden',zIndex:active?3:2}} />;
  };

  const handleApplyPreset = (presetId: string): void => {
    finishDrag();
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

  const loadWork = ():void => {
    finishDrag();
    setM1Kg(LEVER_LAB_SETUP.m1Kg);setL1M(LEVER_LAB_SETUP.l1M);
    setM2Kg(LEVER_LAB_SETUP.m2Kg);setL2M(LEVER_LAB_SETUP.l2M);
    setRecords([]);
  };
  const record = ():void => {
    if(!inWork || draggingSide) return;
    const state:LeverObservation['state'] = metrics.isBalanced ? 'balance' : metrics.netMomentNm < 0 ? 'left' : 'right';
    setRecords(prev=>{
      if(prev.some(r=>r.l2M===l2M&&r.m1Kg===m1Kg&&r.l1M===l1M&&r.m2Kg===m2Kg&&r.state===state))return prev;
      return [...prev.filter(r=>r.l2M!==l2M),{id:freshObservationId(),m1Kg,l1M,m2Kg,l2M,state}].sort((a,b)=>a.l2M-b.l2M);
    });
    labAudio.playRecord();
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
              if(m===mode)return;
              finishDrag();
              setMode(m);
              if(m==='labwork'){setFreeSetup({m1Kg,l1M,m2Kg,l2M});loadWork();}
              else {const v=freeSetup;setM1Kg(v.m1Kg);setL1M(v.l1M);setM2Kg(v.m2Kg);setL2M(v.l2M);setRecords([]);}
            }}
            presets={inWork?[]:LEVER_PRESETS}
            onApplyPreset={handleApplyPreset}
            showVectors={showVectors}
            onToggleVectors={() => {
              labAudio.playClick();
              setShowVectors((v) => !v);
            }}
            onReset={() => inWork?loadWork():handleApplyPreset('tilt')}
            compactTask
          />

          <div data-workspace-bench-start role="group" aria-label="Ракурс экспериментальной установки" className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-3 py-2">
            <button type="button" aria-pressed={spatial} onClick={()=>{finishDrag();setSpatial(true);}} className={`min-h-9 rounded-md border px-2.5 text-xs font-bold ${spatial?'border-sky-500 bg-white text-sky-800':'border-slate-300 text-slate-600'}`}>3D-стенд</button>
            <button type="button" aria-pressed={!spatial} onClick={()=>{finishDrag();setSpatial(false);}} className={`min-h-9 rounded-md border px-2.5 text-xs font-bold ${!spatial?'border-sky-500 bg-white text-sky-800':'border-slate-300 text-slate-600'}`}>Шкала и схема</button>
            {spatial&&<button type="button" aria-label="Повернуть 3D-стенд" onClick={()=>{finishDrag();setCameraTurn(a=>a===0?-.63:0);}} className="min-h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700">Ракурс</button>}
          </div>
          <div id="lever-drag-help" className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
            <Hand aria-hidden="true" className="h-4 w-4 shrink-0 text-sky-600" />
            <span>{inWork?'Перетащите правую гирю или измените плечо стрелками на гире.':'Перетащите гирю вдоль плеча. Стрелки или ползунки — для точной настройки.'}</span>
          </div>
          {inWork&&<div className="lever-measure-strip">
            <div className="lever-fixed-readings">
              <span>Слева: <strong>{m1Kg.toFixed(1)} кг · {l1M.toFixed(2)} м</strong></span>
              <span>Справа: <strong>{m2Kg.toFixed(1)} кг</strong></span>
              <span className="lever-live-state" role="status">{metrics.isBalanced?'Равновесие':metrics.netMomentNm<0?'Левый груз ниже':'Правый груз ниже'}</span>
            </div>
            <label data-workspace-parameters className="lever-arm-control"><span>Правое плечо <strong>{l2M.toFixed(2)} м</strong></span>
              <input aria-label="Правое плечо, м" type="range" min={0.2} max={1.0} step={0.1} value={l2M} onChange={e=>setL2M(Number(e.target.value))} className="w-full accent-emerald-600"/>
            </label>
            <div className="lever-record-row">
              <div><p>Замеры: <strong aria-live="polite">{[.3,.4,.5].filter(arm=>records.some(r=>Math.abs(r.l2M-arm)<1e-8)).length}/3</strong></p><p className="lever-record-instruction">{!labProgress[1]?'Запишите 0,3 · 0,4 · 0,5 м':!labProgress[2]?'Верните равновесие':'Вычислите момент в задании'}</p></div>
              <button type="button" disabled={draggingSide!==null} onClick={record} className="lever-record rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white"><Plus size={14}/>Записать замер</button>
            </div>
          </div>}
          {!inWork&&<div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Момент слева M₁</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {`${metrics.moment1Nm.toFixed(2)} Н·м`}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Момент справа M₂</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {`${metrics.moment2Nm.toFixed(2)} Н·м`}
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
          </div>}
          <div ref={containerRef} className="lever-basin relative overflow-hidden">
            <canvas role="img" aria-label="Рычаг с опорой, грузами, плечами и моментами сил" ref={canvasRef} className="block h-full w-full touch-pan-y" />
            {renderHandle('left')}{renderHandle('right')}
          </div>

        </section>

        {!inWork && <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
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
        </section>}
      </div>

      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        {!inWork&&<div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Scale className="h-4 w-4 text-sky-600" />
            Грузы и плечи
          </h3>
          {inWork && <p className="mb-2 text-xs text-slate-600">Массы и левое плечо закреплены. Перемещайте только правый груз.</p>}
          <div className="space-y-3 text-xs">
            <div>
              <div className="mb-1 flex justify-between font-semibold text-sky-700">
                <span>Слева: m₁ ({m1Kg.toFixed(1)} кг), l₁ ({l1M.toFixed(2)} м)</span>
              </div>
              <input aria-label="Масса левого груза, кг" disabled={inWork}
                type="range"
                min={0.5}
                max={5.0}
                step={0.5}
                value={m1Kg}
                onChange={(e) => setM1Kg(Number(e.target.value))}
                className="w-full accent-sky-600"
              />
              <input aria-label="Левое плечо, м" disabled={inWork}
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
              <input aria-label="Масса правого груза, кг" disabled={inWork}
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
        </div>}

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
            goal="Найти равновесие при разных положениях правого груза и проверить правило моментов M₁ = M₂."
            steps={[
              'Установка готова: слева m₁ = 2,0 кг и l₁ = 0,6 м; справа m₂ = 3,0 кг.',
              'Запишите три наблюдения: l₂ = 0,3 м, 0,4 м и 0,5 м. Сравните, куда наклоняется рычаг.',
              'Верните рычаг в найденное равновесие. Затем вычислите M₂ = m₂gl₂.',
            ]}
            automaticSteps={labProgress}
            targetLabel="Момент силы M₁ = M₂"
            targetUnit="Н·м"
            referenceValue={labReference ?? 0}
            disabledReason={labReference !== null ? undefined : "Запишите три наблюдения при 0,3; 0,4; 0,5 м и верните рычаг в равновесие."}
            tolerancePercent={5}
            hintText="Умножьте силу тяжести (m·9.81) на плечо l в метрах."
          />
        )}
        {inWork && <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">Таблица замеров</h3>
            <div className="flex gap-2"><button type="button" aria-label="Очистить таблицу" onClick={()=>setRecords([])} className="rounded border p-1.5"><Trash2 size={14}/></button></div>
          </div>
          <MeasurementTable labId="lever" mode={mode} recordCount={records.length} omitLastColumn={false} contextLabel={`m₁ = ${m1Kg} кг; l₁ = ${l1M} м`} className="w-full text-left text-xs tabular-nums"><thead><tr className="border-b border-slate-200"><th>m₂, кг</th><th>l₂, м</th><th>Наблюдение</th></tr></thead><tbody>
            {records.map(r=><tr data-measurement-row="true" data-measurement-id={r.id} key={r.id??r.l2M} className="border-b border-slate-100"><td className="py-2">{r.m2Kg.toFixed(1)}</td><td>{r.l2M.toFixed(1)}</td><td>{r.state==='balance'?'Равновесие':r.state==='left'?'Левый груз ниже':'Правый груз ниже'}</td></tr>)}
          </tbody></MeasurementTable>{records.length===0 && <p className="py-3 text-xs text-slate-600">Зафиксируйте положение рычага при разных плечах.</p>}
        </section>}
      </aside>
    </div>
  );
};
