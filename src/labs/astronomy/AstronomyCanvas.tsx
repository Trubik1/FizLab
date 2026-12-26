import React, { useEffect, useRef } from 'react';
import { drawDisk, makeSky, makeSun } from './skyVisuals';
import {
  computeOrbitSummary,
  evaluateKeplerOrbit,
  type OrbitParams,
  type OrbitPoint,
  type RadialFallState,
  SOLAR_RADIUS_AU,
  stepRadialFall,
} from '../../physics/astronomy';

export interface AstronomyTelemetry {
  timeYears: number;
  rAu: number;
  speedAuYr: number;
  accelAuYr2: number;
  impacted: boolean;
}

interface AstronomyCanvasProps {
  params: OrbitParams;
  isRadialFall: boolean;
  showVectors: boolean;
  showSectors: boolean;
  timeScale: number;
  isPaused: boolean;
  resetSignal: number;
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
  onTelemetry,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const paramsRef = useRef(params);
  const radialRef = useRef(isRadialFall);
  const showVecRef = useRef(showVectors);
  const showSecRef = useRef(showSectors);
  const timeScaleRef = useRef(timeScale);
  const isPausedRef = useRef(isPaused);
  const onTelemetryRef = useRef(onTelemetry);

  useEffect(() => {
    paramsRef.current = params;
    radialRef.current = isRadialFall;
    showVecRef.current = showVectors;
    showSecRef.current = showSectors;
    timeScaleRef.current = timeScale;
    isPausedRef.current = isPaused;
    onTelemetryRef.current = onTelemetry;
  }, [params, isRadialFall, showVectors, showSectors, timeScale, isPaused, onTelemetry]);

  const timeYearsRef = useRef<number>(0);
  const fallStateRef = useRef<RadialFallState>({
    rAu: 0.25,
    vAuYr: 0,
    timeYears: 0,
    impacted: false,
  });

  const resetKey = `${resetSignal}|${isRadialFall}|${params.starMassSolar}|${params.semiMajorAu}|${params.eccentricity}`;
  const lastResetKey = useRef(resetKey);
  useEffect(() => {
    if (lastResetKey.current !== resetKey) {
      lastResetKey.current = resetKey;
      timeYearsRef.current = 0;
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
    const sunTexture=makeSun();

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
      const baseYearsPerSec = radialRef.current ? 0.012 : Math.max(0.25, summary.periodYears * 0.28);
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
          },
          pt.rAu
        );
      }

      // Center the full ellipse, not its focus. Scale is fixed across one
      // orbit and uniform in X/Y; the instrument scale bar uses the same value.
      ctx.drawImage(sky,0,0,width,height);
      const radial=radialRef.current;
      const sideMargin=width<400?38:75;
      const usableW=Math.max(80,width-2*sideMargin);
      const usableH=Math.max(120,height-132);
      const pxPerAu=radial?usableW/.31:Math.min(usableW/(2*cur.semiMajorAu),usableH/(2*summary.semiMinorAu));
      const starX=radial?Math.round(width*.20):Math.round(width/2+cur.semiMajorAu*cur.eccentricity*pxPerAu);
      const starY=Math.round(height*.51);
      ctx.save();ctx.strokeStyle='rgba(137,181,208,.13)';ctx.lineWidth=1;ctx.setLineDash([3,5]);
      ctx.beginPath();ctx.moveTo(sideMargin/2,starY);ctx.lineTo(width-sideMargin/2,starY);ctx.moveTo(starX,60);ctx.lineTo(starX,height-60);ctx.stroke();ctx.restore();

      const toScreenX = (xAu: number): number => starX + xAu * pxPerAu;
      const toScreenY = (yAu: number): number => starY - yAu * pxPerAu;

      if (!radialRef.current) {
        // 2. Equal-Area Sectors (2nd Law of Kepler)
        if (showSecRef.current) {
          const sectorDuration = summary.periodYears / 12;
          const drawSector = (tStart: number, color: string): void => {
            ctx.save();
            ctx.fillStyle = color;
            ctx.strokeStyle = color.replace('.25','.75');ctx.lineWidth=1;
            ctx.beginPath();
            ctx.moveTo(starX, starY);
            const steps = 16;
            for (let i = 0; i <= steps; i++) {
              const p = evaluateKeplerOrbit(cur, tStart + (i / steps) * sectorDuration);
              ctx.lineTo(toScreenX(p.xAu), toScreenY(p.yAu));
            }
            ctx.closePath();
            ctx.fill();ctx.stroke();
            ctx.restore();
          };
          // Sector near periapsis (t=0) and near apoapsis (t=T/2)
          drawSector(0, 'rgba(14, 165, 233, 0.25)');
          drawSector(summary.periodYears * 0.5 - sectorDuration * 0.5, 'rgba(16, 185, 129, 0.25)');
        }

        // 3. Orbit Ellipse
        ctx.save();
        ctx.strokeStyle = 'rgba(162, 200, 219, .68)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        for (let i = 0; i <= 120; i++) {
          const t = (i / 120) * summary.periodYears;
          const p = evaluateKeplerOrbit(cur, t);
          const sx = toScreenX(p.xAu);
          const sy = toScreenY(p.yAu);
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        ctx.stroke();

        // Periapsis & Apoapsis markers
        const rpX = toScreenX(summary.periapsisAu);
        const raX = toScreenX(-summary.apoapsisAu);
        ctx.fillStyle = '#38BDF8';
        ctx.font = '600 10.5px system-ui, sans-serif';
        ctx.textAlign = 'center';
        for(const x of [rpX,raX]){ctx.strokeStyle='#83c9df';ctx.beginPath();ctx.moveTo(x,starY-4);ctx.lineTo(x,starY+4);ctx.stroke();}
        const px1=Math.max(39,Math.min(width-39,rpX)),px2=Math.max(39,Math.min(width-39,raX));
        ctx.fillText(`rₚ=${summary.periapsisAu.toFixed(2)}`,px1,starY+26,76);
        ctx.fillText(`rₐ=${summary.apoapsisAu.toFixed(2)}`,px2,starY+26,76);
        ctx.restore();
      } else {
        // Radial infall track
        ctx.save();
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.45)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(starX, starY);
        ctx.lineTo(toScreenX(0.25), starY);
        ctx.stroke();
        ctx.restore();
      }

      // Star at the exact focus of the mathematical ellipse. Its visible
      // radius is amplified and explicitly identified as such.
      const visualStarR=radial?Math.max(11,SOLAR_RADIUS_AU*pxPerAu):Math.min(21,width*.055);
      const glow=ctx.createRadialGradient(starX,starY,visualStarR*.6,starX,starY,visualStarR*2.65);
      glow.addColorStop(0,'rgba(255,212,113,.68)');glow.addColorStop(.37,'rgba(245,161,64,.27)');glow.addColorStop(1,'rgba(255,170,80,0)');
      ctx.fillStyle=glow;ctx.beginPath();ctx.arc(starX,starY,visualStarR*2.65,0,Math.PI*2);ctx.fill();
      drawDisk(ctx,sunTexture,starX,starY,visualStarR);
      ctx.strokeStyle='#f7d285';ctx.lineWidth=.8;ctx.beginPath();ctx.arc(starX,starY,visualStarR,0,Math.PI*2);ctx.stroke();
      // 5. Planet / Comet
      const px = toScreenX(pt.xAu);
      const py = toScreenY(pt.yAu);

      // Radius vector from star to planet
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(starX, starY);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.restore();

      // A small lit globe; its centre is the model point. The lighting
      // follows the star, and never moves the point or alters the orbit.
      const pr=width<400?7:9;
      const lightAngle=Math.atan2(starY-py,starX-px);
      const lx=Math.cos(lightAngle),ly=Math.sin(lightAngle);
      const planet=ctx.createRadialGradient(px+lx*pr*.55,py+ly*pr*.55,1,px,py,pr*1.08);
      planet.addColorStop(0,impacted?'#ffb4a5':'#cceaf2');planet.addColorStop(.4,impacted?'#ed685e':'#4b9fc2');planet.addColorStop(.76,impacted?'#902b35':'#285975');planet.addColorStop(1,'#142a3e');
      ctx.fillStyle=planet;ctx.beginPath();ctx.arc(px,py,pr,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle='rgba(209,237,250,.65)';ctx.lineWidth=.85;ctx.stroke();

      // 6. Velocity & Acceleration vectors
      if (showVecRef.current && !impacted) {
        const vScale=Math.min(8,(width<400?41:68)/Math.max(1,radial?pt.speedAuYr:summary.speedPeriapsisAuYr));
        drawVec(ctx, px, py, pt.vxAuYr * vScale, -pt.vyAuYr * vScale, '#34D399', 'v');

        const dirX = -pt.xAu / Math.max(0.01, pt.rAu);
        const dirY = pt.yAu / Math.max(0.01, pt.rAu);
        const aLen = Math.min(width<400?36:55, Math.max(8, pt.accelAuYr2 * .85));
        drawVec(ctx, px, py, dirX * aLen, dirY * aLen, '#FB7185', 'a');
      }

      // Readable calibrated scale, and an honest size/vector note.
      const target=(width<400?65:120)/pxPerAu;
      const scaleAU=[.01,.02,.05,.1,.2,.5,1,2,5].reduce((best,v)=>v<=target?v:best,.01);
      const scalePx=scaleAU*pxPerAu;
      const scaleX=18,scaleY=height-24;
      ctx.strokeStyle='#9ebdcd';ctx.fillStyle='#c4dbe5';ctx.lineWidth=1.2;
      ctx.beginPath();ctx.moveTo(scaleX,scaleY-3);ctx.lineTo(scaleX,scaleY+3);ctx.moveTo(scaleX,scaleY);ctx.lineTo(scaleX+scalePx,scaleY);ctx.moveTo(scaleX+scalePx,scaleY-3);ctx.lineTo(scaleX+scalePx,scaleY+3);ctx.stroke();
      ctx.font='600 10px ui-monospace,monospace';ctx.textAlign='left';ctx.fillText(`${scaleAU} а.е.`,scaleX,scaleY-8);
      ctx.fillStyle='#d4e2eb';ctx.font='700 11px system-ui,sans-serif';ctx.fillText(radial?'РАДИАЛЬНОЕ ПАДЕНИЕ':'ПЛОСКОСТЬ ОРБИТЫ',13,19);
      ctx.fillStyle='#8faec0';ctx.font='500 10px system-ui,sans-serif';
      ctx.fillText('Размеры тел и длины стрелок условны',13,34,width-26);
      if(showSecRef.current&&!radial){
        ctx.fillStyle='#81caef';ctx.fillRect(width-113,height-40,7,7);
        ctx.fillStyle='#75d7b7';ctx.fillRect(width-113,height-25,7,7);
        ctx.fillStyle='#d1e4ec';ctx.font='500 10px system-ui,sans-serif';ctx.fillText('S₁ за T/12',width-100,height-33);ctx.fillText('S₂ = S₁',width-100,height-18);
      }
      if(impacted){ctx.fillStyle='#f8c6b7';ctx.font='700 11px system-ui,sans-serif';ctx.fillText('Касание поверхности звезды',13,50,width-26);}

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      observer.disconnect();
    };
  }, []);

  return (
    <div ref={containerRef} className="relative h-full min-h-[370px] w-full select-none overflow-hidden">
      <canvas ref={canvasRef} className="block h-full w-full" role="img" aria-label="Орбитальная траектория, положение планеты и векторы движения" />
    </div>
  );
};
