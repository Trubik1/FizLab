import React, { useEffect, useRef } from 'react';
import { type CollisionParams, stepCollision, COLLISION_CART_WIDTH_M, collisionRunId } from '../../physics/collisions';
import { labAudio } from '../../utils/sound';
import { laboratoryBench, contactShadow, finishPlate, digitalGauge, steelFinish, darkFinish, containedText, physicalWheel, physicalCylinder, spatialCollision } from '../mechanicsScene';

export interface CollisionTelemetry {
  x1M: number;
  x2M: number;
  v1Ms: number;
  v2Ms: number;
  collided: boolean;
  runId: string;
}

interface CollisionsCanvasProps {
  params: CollisionParams;
  spatial: boolean;
  cameraTurn: number;
  showVectors: boolean;
  timeScale: number;
  isPaused: boolean;
  resetSignal: number;
  onTelemetry?: (data: CollisionTelemetry) => void;
}

function drawMomentumArrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  p: number,
  color: string,
  label: string
): void {
  if (Math.abs(p) < 0.05) return;
  const dx = Math.sign(p) * Math.min(85, Math.max(16, Math.abs(p) * 24));
  const x2 = x + dx;
  const head = 8;
  const dir = Math.sign(dx);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x2, y);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y);
  ctx.lineTo(x2 - dir * head, y - 5);
  ctx.lineTo(x2 - dir * head, y + 5);
  ctx.closePath();
  ctx.fill();

  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  containedText(ctx,label,x+dx/2-ctx.measureText(label).width/2,y-10,ctx.canvas.width/ctx.getTransform().a);
  ctx.restore();
}

export const CollisionsCanvas: React.FC<CollisionsCanvasProps> = ({
  params,
  spatial, cameraTurn,
  showVectors,
  timeScale,
  isPaused,
  resetSignal,
  onTelemetry,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const viewRef=useRef({spatial,cameraTurn});
  useEffect(()=>{viewRef.current={spatial,cameraTurn};},[spatial,cameraTurn]);
  const paramsRef = useRef(params);
  const showVecRef = useRef(showVectors);
  const timeScaleRef = useRef(timeScale);
  const isPausedRef = useRef(isPaused);
  const onTelRef = useRef(onTelemetry);

  useEffect(() => {
    paramsRef.current = params;
    showVecRef.current = showVectors;
    timeScaleRef.current = timeScale;
    isPausedRef.current = isPaused;
    onTelRef.current = onTelemetry;
  }, [params, showVectors, timeScale, isPaused, onTelemetry]);

  const runId = useRef(collisionRunId(params, resetSignal));
  const afterTimeRef = useRef(0);
  const simRef = useRef({
    x1M: -1.4,
    x2M: 0.8,
    v1Ms: params.u1Ms,
    v2Ms: params.u2Ms,
    collided: false,
  });

  useEffect(() => {
    const nextRun = collisionRunId(paramsRef.current, resetSignal);
    if (nextRun === runId.current) return;
    runId.current = nextRun;
    afterTimeRef.current = 0;
    simRef.current = {
      x1M: -1.4,
      x2M: 0.8,
      v1Ms: paramsRef.current.u1Ms,
      v2Ms: paramsRef.current.u2Ms,
      collided: false,
    };
  }, [resetSignal, params.u1Ms, params.u2Ms, params.m1Kg, params.m2Kg, params.restitution]);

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
      height = Math.max(320, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    let animId = 0;
    let lastTime = performance.now();
    let lastTel = 0;

    const render = (now: number): void => {
      const realDt = Math.min((now - lastTime) / 1000, 0.033);
      lastTime = now;

      const cur = paramsRef.current;
      const willCollide = cur.u1Ms > cur.u2Ms;
      let s = simRef.current;
      if (!isPausedRef.current && afterTimeRef.current < 0.8) {
        const dt = realDt * timeScaleRef.current;
        const next = stepCollision(s, cur, dt);
        if (!s.collided && next.collided) labAudio.playClick();
        if (next.collided || !willCollide) afterTimeRef.current += dt;
        simRef.current = s = next;
      }
      if (now - lastTel > 55 && onTelRef.current) {
        lastTel = now;
        onTelRef.current({ ...s, runId: runId.current });
      }
      if(viewRef.current.spatial){spatialCollision(ctx,width,height,s,cur.m1Kg,cur.m2Kg,willCollide,showVecRef.current,viewRef.current.cameraTurn);animId=requestAnimationFrame(render);return;}
      laboratoryBench(ctx,width,height,Math.round(height*.73));
      const railY = Math.round(height * 0.65);
      const pxPerM = (width - 64) / Math.max(3.0, Math.abs(s.x2M - s.x1M) + 2.1);
      const centerM = (s.x1M + s.x2M) / 2;
      const originX = Math.round(width * 0.5) - centerM * pxPerM;
      const mToX = (m: number): number => originX + m * pxPerM;

      // Extruded aluminium dynamics track on two rubber-footed supports.
      const railL=22, railW=width-44;
      const trackH=width<450?24:27;
      const feetY=railY+trackH+24;
      contactShadow(ctx,width/2,feetY+11,width*.47,16,.22);
      for(const fx of [railL+railW*.13,railL+railW*.87]){
        finishPlate(ctx,fx-19,feetY-7,38,12,darkFinish,3,'#405762',true,17);
        physicalCylinder(ctx,[fx,railY+trackH],[fx,feetY],6,'#a8bec8');
      }
      const railDepth=width<450?17:35;
      finishPlate(ctx,railL,railY,railW,trackH,steelFinish,3,'#526a76',true,railDepth);
      // The second rail is separated in depth from the exact front metre scale.
      ctx.strokeStyle='#516a77';ctx.lineWidth=2.5;ctx.beginPath();
      ctx.moveTo(railL+railDepth*.62,railY-railDepth*.38);ctx.lineTo(railL+railW+railDepth*.62,railY-railDepth*.38);ctx.stroke();
      ctx.strokeStyle='#DCE7EA';ctx.lineWidth=.8;ctx.beginPath();
      ctx.moveTo(railL+railDepth*.62,railY-railDepth*.38-1.6);ctx.lineTo(railL+railW+railDepth*.62,railY-railDepth*.38-1.6);ctx.stroke();
      ctx.fillStyle='#3B505B';ctx.fillRect(railL+2,railY+3,railW-4,3);
      ctx.fillStyle='#F3F8FA';ctx.fillRect(railL+2,railY+8,railW-4,1);
      ctx.fillStyle='#607680';ctx.fillRect(railL+2,railY+trackH-5,railW-4,2);
      // World-coordinate ruler printed on the track itself. A moving camera changes
      // its visible interval, never the contact distance of the carts.
      const tickStep=pxPerM<75?.5:.2;
      const start=Math.ceil(((railL+6-originX)/pxPerM)/tickStep)*tickStep;
      ctx.font='600 8.5px ui-monospace,Consolas,monospace';ctx.textAlign='center';
      for(let m=start;mToX(m)<railL+railW-6;m+=tickStep) {
        const x=mToX(m);const major=Math.abs(m-Math.round(m))<.0001;
        ctx.strokeStyle='#4C6874';ctx.lineWidth=major?1.25:.65;ctx.beginPath();
        ctx.moveTo(x,railY+10);ctx.lineTo(x,railY+10+(major?6:3));ctx.stroke();
        if(major && trackH>22 && x<railL+railW-27){ctx.fillStyle='#344D58';ctx.fillText(`${Math.round(m)}`,x,railY+trackH-3);}
      }
      ctx.fillStyle='#425B65';ctx.textAlign='right';ctx.fillText('x, м',width-30,railY+trackH-3);
      // Photogates visually flank the track. They are part of the drawing, not
      // additional collision detectors or hidden physics constraints.
      for(const gx of [railL+12,railL+railW-12]){
        physicalCylinder(ctx,[gx,railY-61],[gx,railY],3,'#a1b6bf');
        finishPlate(ctx,gx-8,railY-69,16,13,darkFinish,3,'#405560',true,8);
        ctx.fillStyle='#8CC7AA';ctx.beginPath();ctx.arc(gx,railY-63,2,0,Math.PI*2);ctx.fill();
        finishPlate(ctx,gx-10,railY+trackH-5,20,9,darkFinish,2);
      }

      const drawCart = (xM:number,massKg:number,velMs:number,stroke:string,label:string):void => {
        const cx=mToX(xM);
        const w=COLLISION_CART_WIDTH_M*pxPerM;
        // Preserve exact body width in world coordinates. Bumpers/wheels are inset.
        const wheelR=Math.max(2.2,Math.min(9,w*.13));
        const h=Math.max(22,Math.min(width<450?43:62,w*.69));
        const left=cx-w/2;
        const top=railY-2*wheelR-h+2;
        contactShadow(ctx,cx,railY+3,w*.55,5,.18);
        ctx.save();
        const cool=label==='Т1';
        const chassis=cool?['#D5E6EE','#799EA7','#4F798A']:['#DBE8DB','#85A695','#4D7668'];
        const bodyDepth=Math.min(railDepth-3,Math.max(7,w*.34));
        // Far wheels sit on the back rail and are behind the loaded chassis.
        for(const xWheel of [left+w*.20,left+w*.80])physicalWheel(ctx,xWheel+.62*bodyDepth,railY-wheelR-.38*bodyDepth,wheelR,Math.max(2,wheelR*.45));
        finishPlate(ctx,left,top,w,h,chassis,Math.min(6,w*.13),stroke,true,bodyDepth);
        // Beveled load plate and brass slotted masses seated in the central recess.
        const plateW=w*.7;
        finishPlate(ctx,cx-plateW/2,top+4,plateW,h*.32,['#EAF0F1','#9FB2B9','#718993'],2,'#58717E',true,bodyDepth*.42);
        if(w>21) {
          const count=Math.max(1,Math.min(4,Math.ceil(massKg)));
          const loadW=plateW*.75;
          const layerH=Math.max(2.4,Math.min(5,(h*.28)/count));
          for(let i=0;i<count;i++)finishPlate(ctx,cx-loadW/2,top+h*.08-i*layerH,loadW,layerH+2,['#E8D3A1','#C5A56A','#8B7449'],1,'#89764F',false,bodyDepth*.35);
        }
        const bumperW=Math.min(w*.1,7);
        for(const bx of [left,left+w-bumperW]) finishPlate(ctx,bx,top+h*.58,bumperW,h*.32,darkFinish,2,'#536A74');
        for(const wheelX of [left+w*.20,left+w*.80]){
          const wheelY=railY-wheelR;
          physicalWheel(ctx,wheelX,wheelY,wheelR,Math.max(2,wheelR*.55));
        }
        if(w>19){
          ctx.fillStyle='#F4F8F6';ctx.textAlign='center';ctx.font=`700 ${w>45?12:9}px system-ui,sans-serif`;
          ctx.fillText(label,cx,top+h*.81,w-5);
        }
        if(showVecRef.current)drawMomentumArrow(ctx,cx,top-(cool?24:49),massKg*velMs,stroke,`p=${(massKg*velMs).toFixed(2)}`);
        ctx.restore();
      };
      drawCart(s.x1M,cur.m1Kg,s.v1Ms,'#265F87','Т1');
      drawCart(s.x2M,cur.m2Kg,s.v2Ms,'#2B715D','Т2');

      const gaugeW=Math.min(180,Math.floor((width-36)/2));
      digitalGauge(ctx,12,40,gaugeW,54,`Т1 · ${cur.m1Kg.toFixed(1)} кг`,`v=${s.v1Ms.toFixed(2)} м/с`,'#85C7EB');
      digitalGauge(ctx,width-gaugeW-12,40,gaugeW,54,`Т2 · ${cur.m2Kg.toFixed(1)} кг`,`v=${s.v2Ms.toFixed(2)} м/с`,'#8DCCAF');
      ctx.fillStyle='#516873';ctx.font='600 10px system-ui,sans-serif';ctx.textAlign='center';
      ctx.fillText('Динамическая дорожка',width/2,feetY+34,width-14);

      ctx.save();
      ctx.fillStyle = s.collided ? '#059669' : '#475569';
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        s.collided ? 'Соударение произошло (после)' : willCollide ? 'Движение до столкновения' : 'Тележки не столкнутся',
        16,
        24
      );
      ctx.restore();

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      observer.disconnect();
    };
  }, []);

  return (
    <div ref={containerRef} className="relative h-full min-h-[340px] w-full select-none overflow-hidden">
      <canvas role="img" aria-label="Две тележки на горизонтальной направляющей, их движение и столкновение" ref={canvasRef} className="block h-full w-full" />
    </div>
  );
};
