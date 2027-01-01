import React, { useEffect, useRef, useState } from 'react';
import { makeSky } from './skyVisuals';
import { drawSphere, projector, starHalo, sub, norm, ORBIT_CAMERA, type Vec3, type Camera } from './planetarium';
import { PlanetariumCameraControls } from './PlanetariumCameraControls';
import {
  computeOrbitSummary,
  evaluateKeplerOrbit,
  type OrbitParams,
  type OrbitPoint,
  type RadialFallState,
  stepRadialFall,
  observedMarkerCrossing,
} from '../../physics/astronomy';

export interface AstronomyTelemetry {
  timeYears: number;
  rAu: number;
  speedAuYr: number;
  accelAuYr2: number;
  impacted: boolean;
  measuredPeriodYears?: number|null;
  measurementKey?: string;
}

interface AstronomyCanvasProps {
  params: OrbitParams;
  isRadialFall: boolean;
  showVectors: boolean;
  showSectors: boolean;
  timeScale: number;
  isPaused: boolean;
  resetSignal: number;
  measureOrbit?: boolean;
  onTelemetry?: (data: AstronomyTelemetry, rSample: number) => void;
}

function drawVec(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  dx: number,
  dy: number,
  color: string,
  label: string
): void {
  if (Math.hypot(dx, dy) < 6) return;
  const x2 = x1 + dx;
  const y2 = y1 + dy;
  const angle = Math.atan2(dy, dx);
  const head = 8;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();

  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillText(label, x2 + 6, y2 - 4);
  ctx.restore();
}

export const AstronomyCanvas: React.FC<AstronomyCanvasProps> = ({
  params,
  isRadialFall,
  showVectors,
  showSectors,
  timeScale,
  isPaused,
  resetSignal,
  measureOrbit = false,
  onTelemetry,
}) => {
  const [camera,setCamera] = useState<Camera>(ORBIT_CAMERA);
  const cameraRef=useRef(camera);
  useEffect(()=>{cameraRef.current=camera;},[camera]);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const paramsRef = useRef(params);
  const radialRef = useRef(isRadialFall);
  const showVecRef = useRef(showVectors);
  const showSecRef = useRef(showSectors);
  const timeScaleRef = useRef(timeScale);
  const isPausedRef = useRef(isPaused);
  const onTelemetryRef = useRef(onTelemetry);
  const measureRef=useRef(measureOrbit);

  useEffect(() => {
    paramsRef.current = params;
    radialRef.current = isRadialFall;
    showVecRef.current = showVectors;
    showSecRef.current = showSectors;
    timeScaleRef.current = timeScale;
    isPausedRef.current = isPaused;
    onTelemetryRef.current = onTelemetry;
    measureRef.current=measureOrbit;
  }, [params, isRadialFall, showVectors, showSectors, timeScale, isPaused, onTelemetry, measureOrbit]);

  const timeYearsRef = useRef<number>(0);
  const fallStateRef = useRef<RadialFallState>({
    rAu: 0.25,
    vAuYr: 0,
    timeYears: 0,
    impacted: false,
  });

  const resetKey = `${resetSignal}|${measureOrbit}|${isRadialFall}|${params.starMassSolar}|${params.semiMajorAu}|${params.eccentricity}`;
  const lastResetKey = useRef(resetKey);
  const previousMarkerSample=useRef<{xAu:number;yAu:number;timeYears:number}|null>(null);
  const measuredPeriod=useRef<number|null>(null);
  useEffect(() => {
    if (lastResetKey.current !== resetKey) {
      lastResetKey.current = resetKey;
      timeYearsRef.current = 0;
      previousMarkerSample.current=null;
      measuredPeriod.current=null;
      fallStateRef.current = {
        rAu: 0.25,
        vAuYr: 0,
        timeYears: 0,
        impacted: false,
      };
    }
  }, [resetKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = container.clientWidth;
    let height = container.clientHeight;
    let sky: HTMLCanvasElement;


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
      sky=makeSky(width,height);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    let animId = 0;
    let lastTime = performance.now();
    let lastTelemetryTime = 0;

    const render = (now: number): void => {
      const realDt = Math.min((now - lastTime) / 1000, 0.033);
      lastTime = now;

      const cur = paramsRef.current;
      const summary = computeOrbitSummary(cur);

      // Base sim speed: ~0.45 years per real second for ellipse, slower for radial fall
      const baseYearsPerSec = radialRef.current ? 0.012 : measureRef.current ? .65 : Math.max(0.25, summary.periodYears * 0.28);
      if (!isPausedRef.current) {
        const dtYears = realDt * baseYearsPerSec * timeScaleRef.current;
        if (radialRef.current) {
          fallStateRef.current = stepRadialFall(fallStateRef.current, cur.starMassSolar, dtYears);
        } else {
          timeYearsRef.current += dtYears;
        }
      }

      // Compute state
      let pt: OrbitPoint;
      let impacted = false;
      let simTime = timeYearsRef.current;

      if (radialRef.current) {
        const fs = fallStateRef.current;
        simTime = fs.timeYears;
        impacted = fs.impacted;
        pt = {
          xAu: fs.rAu,
          yAu: 0,
          rAu: fs.rAu,
          vxAuYr: fs.vAuYr,
          vyAuYr: 0,
          speedAuYr: Math.abs(fs.vAuYr),
          accelAuYr2: summary.mu / (fs.rAu * fs.rAu),
          trueAnomalyRad: 0,
        };
      } else {
        pt = evaluateKeplerOrbit(cur, timeYearsRef.current);
        const sample={xAu:pt.xAu,yAu:pt.yAu,timeYears:simTime};
        const before=previousMarkerSample.current;
        if(measureRef.current&&measuredPeriod.current===null&&before&&sample.timeYears>before.timeYears){
          // A fast eccentric pericentre passage can fall between rendered frames.
          // Sample the trajectory more finely for the clock, then interpolate
          // across the observed marker; never copy the analytic period.
          const steps=Math.max(1,Math.ceil((sample.timeYears-before.timeYears)/Math.min(.001,summary.periodYears/1000)));
          let prev=before;
          for(let j=1;j<=steps;j++){
            const t=before.timeYears+(sample.timeYears-before.timeYears)*j/steps;
            const p=j===steps?pt:evaluateKeplerOrbit(cur,t);
            const next={xAu:p.xAu,yAu:p.yAu,timeYears:t};
            const crossed=observedMarkerCrossing(prev,next);
            if(crossed!==null){measuredPeriod.current=crossed;break;}
            prev=next;
          }
        }
        previousMarkerSample.current=sample;
      }

      if (now - lastTelemetryTime > 55 && onTelemetryRef.current) {
        lastTelemetryTime = now;
        onTelemetryRef.current(
          {
            timeYears: simTime,
            rAu: pt.rAu,
            speedAuYr: pt.speedAuYr,
            accelAuYr2: pt.accelAuYr2,
            impacted,
            measuredPeriodYears:measuredPeriod.current,
            measurementKey:lastResetKey.current,
          },
          pt.rAu
        );
      }

      // One XYZ scene: the body centers, orbital curve, filled sectors,
      // vectors and coordinate lattice all pass through the SAME camera.
      ctx.drawImage(sky,0,0,width,height);
      const radial=radialRef.current,view=cameraRef.current;
      const unit=radial?.25:cur.semiMajorAu;
      const centerOffset=radial?-.125:cur.semiMajorAu*cur.eccentricity;
      const world=(x:number,y:number,z=0):Vec3=>[(x+centerOffset)/unit,y/unit,z/unit];
      const star=world(0,0),planet=world(pt.xAu,pt.yAu);
      const radiusGrid=1.12;
      const frameBounds:Vec3[]=[];
      for(let i=0;i<100;i++){const a=i/100*2*Math.PI;frameBounds.push([radiusGrid*Math.cos(a),radiusGrid*Math.sin(a)*(radial?.6:Math.sqrt(1-cur.eccentricity**2)+.10),0]);}
      const proj=projector(view,frameBounds,{width,height,centerX:width/2,centerY:height*.53,paddingX:width<400?26:60,paddingY:74});
      const project=proj.project;
      const sp=project(star),pp=project(planet);
      const path=(points:readonly Vec3[],close=false)=>{
        ctx.beginPath();points.forEach((p,i)=>{const v=project(p);if(i===0)ctx.moveTo(v.x,v.y);else ctx.lineTo(v.x,v.y);});if(close)ctx.closePath();
      };
      // Grid is a spatial plane, not a second physical orbit. Perspective
      // compresses it with distance; top view remains rigorously to scale.
      const outer:Vec3[]=Array.from({length:121},(_,i)=>[radiusGrid*Math.cos(2*Math.PI*i/120),radiusGrid*Math.sin(2*Math.PI*i/120)*(radial?.60:Math.sqrt(1-cur.eccentricity**2)+.10),0]);
      path(outer,true);ctx.fillStyle='rgba(23,65,90,.22)';ctx.fill();ctx.strokeStyle='rgba(137,181,208,.34)';ctx.lineWidth=1;ctx.stroke();
      ctx.save();path(outer,true);ctx.clip();
      ctx.strokeStyle='rgba(118,174,202,.13)';ctx.lineWidth=.8;
      for(let q=-1.2;q<=1.25;q+=.20){path([[q,-1.2,0],[q,1.2,0]]);ctx.stroke();path([[-1.2,q,0],[1.2,q,0]]);ctx.stroke();}
      ctx.strokeStyle='rgba(136,202,224,.29)';path([[-1.2,0,0],[1.2,0,0]]);ctx.stroke();path([[0,-1.2,0],[0,1.2,0]]);ctx.stroke();ctx.restore();
      if(!radial) {
        if(showSecRef.current){
          const dt=summary.periodYears/12;
          const sector=(start:number,fill:string,stroke:string)=>{
            const points:Vec3[]=[star];
            for(let i=0;i<=64;i++){const p=evaluateKeplerOrbit(cur,start+i/64*dt);points.push(world(p.xAu,p.yAu));}
            path(points,true);ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=1.3;ctx.stroke();
          };
          sector(0,'rgba(45,170,224,.30)','#68c6ed');
          sector(summary.periodYears*.5-dt*.5,'rgba(50,209,159,.25)','#77d6b4');
        }
        const orbital:Vec3[]=[];
        // Geometric ellipse samples in eccentric anomaly give a smooth path.
        for(let i=0;i<=200;i++){
          const anomaly=2*Math.PI*i/200;
          orbital.push(world(cur.semiMajorAu*(Math.cos(anomaly)-cur.eccentricity), summary.semiMinorAu*Math.sin(anomaly)));
        }
        for(let i=1;i<orbital.length;i++){
          const p=project(orbital[i-1]),q=project(orbital[i]);
          ctx.strokeStyle=q.depth>0?'#c3e4f3':'#7aabc5';ctx.lineWidth=q.depth>0?1.8:1.15;
          ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();
        }
        const apses:[Vec3,string][]=[[world(summary.periapsisAu,0),measureRef.current?'Метка 0':`rₚ ${summary.periapsisAu.toFixed(2)}`],[world(-summary.apoapsisAu,0),`rₐ ${summary.apoapsisAu.toFixed(2)}`]];
        for(const [point,label] of apses){
          const p=project(point);
          ctx.fillStyle='#a6d9ed';ctx.beginPath();ctx.arc(p.x,p.y,2.8,0,Math.PI*2);ctx.fill();
          ctx.font='600 10px ui-monospace,monospace';ctx.textAlign='center';ctx.fillText(label,Math.min(width-35,Math.max(35,p.x)),Math.min(height-55,p.y+21));
        }
      }else{
        ctx.strokeStyle='#a0c4d4';ctx.setLineDash([4,4]);path([star,world(.25,0)]);ctx.stroke();ctx.setLineDash([]);
      }
      // Radius vector stays in the model plane. Arrows project world vectors,
      // rather than being rotated after the fact as screen decorations.
      ctx.save();ctx.strokeStyle='rgba(181,215,231,.56)';ctx.setLineDash([3,4]);path([star,planet]);ctx.stroke();ctx.restore();
      const sunR=Math.min(width<400?22:39,proj.pxPerUnit*.185)*sp.magnification;
      const planetR=Math.max(8,Math.min(width<400?13:22,proj.pxPerUnit*.11))*pp.magnification;
      const lightV=norm(proj.viewVector(sub(star,planet)));
      const rotation=pt.trueAnomalyRad*140/Math.PI+view.yaw;
      const bodies=[{depth:sp.depth,draw:()=>{starHalo(ctx,sp.x,sp.y,sunR);drawSphere(ctx,sp.x,sp.y,sunR,{material:'sun',light:[0,0,1],yaw:view.yaw},'orbit-sun');}},{depth:pp.depth,draw:()=>{
        if(!impacted)drawSphere(ctx,pp.x,pp.y,planetR,{material:Math.abs(cur.semiMajorAu-1)<.03&&cur.eccentricity<.05?'earth':'rock',light:lightV,yaw:rotation,pitch:view.elevation/2,ambient:.09},'orbit-planet');
      }}].sort((a,b)=>a.depth-b.depth);
      bodies.forEach(b=>b.draw());
      // Markers and force vectors are deliberately diagram overlays: body
      // centers and directions are from the same 3D projection.
      if(showVecRef.current&&!impacted){
        const maxV=Math.max(1,radial?pt.speedAuYr:summary.speedPeriapsisAuYr),vs=.37/maxV;
        const velocityTip:Vec3=[planet[0]+pt.vxAuYr*vs,planet[1]+pt.vyAuYr*vs,0];
        const vTip=project(velocityTip);
        drawVec(ctx,pp.x,pp.y,vTip.x-pp.x,vTip.y-pp.y,'#76ddb8','v');
        const dir=norm(sub(star,planet)),length=Math.min(.35,Math.max(.13,pt.accelAuYr2*.013));
        const tip=project([planet[0]+dir[0]*length,planet[1]+dir[1]*length,0]);
        drawVec(ctx,pp.x,pp.y,tip.x-pp.x,tip.y-pp.y,'#ff9c84','a');
      }
      ctx.textAlign='left';ctx.fillStyle='#e1eff6';ctx.font='700 11px system-ui,sans-serif';
      ctx.fillText(radial?'РАДИАЛЬНОЕ ПАДЕНИЕ':view.top?'ПЛОСКОСТЬ ОРБИТЫ':'ПРОСТРАНСТВЕННАЯ ОРБИТА',14,20);
      ctx.font='500 10px system-ui,sans-serif';ctx.fillStyle='#a2bccc';ctx.fillText('Размеры тел, рельеф и стрелки условны',14,35,width-28);
      if(impacted){ctx.fillStyle='#ffbeac';ctx.fillText('Касание поверхности звезды',14,51,width-28);}
      const target=(width<400?50:95)*unit/proj.pxPerUnit;
      const scaleAu=[.01,.02,.05,.1,.2,.5,1,2,5].reduce((best,v)=>v<=target?v:best,.01);
      if(view.top){
        const scale=scaleAu*proj.pxPerUnit/unit;
        ctx.strokeStyle='#adc8d9';ctx.fillStyle='#c5dfe9';ctx.lineWidth=1.3;ctx.beginPath();ctx.moveTo(14,height-18);ctx.lineTo(14+scale,height-18);ctx.moveTo(14,height-22);ctx.lineTo(14,height-14);ctx.moveTo(14+scale,height-22);ctx.lineTo(14+scale,height-14);ctx.stroke();ctx.font='600 10px ui-monospace,monospace';ctx.fillText(`${scaleAu} а.е.`,14,height-26);
      }else{
        ctx.font='600 10px ui-monospace,monospace';ctx.fillStyle='#adc8d9';ctx.fillText(radial?'r₀ = 0.25 а.е.':`a = ${cur.semiMajorAu.toFixed(2)} а.е.`,14,height-20);
      }
      if(showSecRef.current&&!radial){
        ctx.fillStyle='#6cc8ed';ctx.fillRect(width-104,height-37,8,8);ctx.fillStyle='#79d7ba';ctx.fillRect(width-104,height-23,8,8);ctx.fillStyle='#d0e4ed';ctx.font='600 10px system-ui,sans-serif';ctx.fillText('S₁ за T/12',width-91,height-30);ctx.fillText('S₂ = S₁',width-91,height-16);
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      observer.disconnect();
    };
  }, []);

  return (
    <div className="flex h-full min-h-0 w-full flex-col">
      <div ref={containerRef} className="relative min-h-[360px] flex-1 select-none overflow-hidden">
        <canvas ref={canvasRef} className="block h-full w-full" role="img" aria-label="Пространственная орбита, звезда и планета, траектория и векторы движения" />
      </div>
      <PlanetariumCameraControls camera={camera} setCamera={setCamera} defaults={ORBIT_CAMERA} topLabel="Вид сверху" />
      {showSectors&&!isRadialFall&&!camera.top&&<p className="bg-[#152736] px-3 pb-2 text-[11px] text-slate-300">Равенство площадей проверяйте в плоскости орбиты («Вид сверху»): в перспективе площади выглядят по-разному.</p>}
    </div>
  );
};
