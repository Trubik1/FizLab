import React, { useEffect, useRef } from 'react';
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

      // 1. Deep space backdrop inside card
      ctx.fillStyle = '#0B1324';
      ctx.fillRect(0, 0, width, height);

      // Subtle coordinate grid
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.07)';
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Scale AU -> px so full orbit fits comfortably
      const maxRadiusAu = radialRef.current ? 0.3 : Math.max(1.0, summary.apoapsisAu * 1.15);
      const pxPerAu = Math.min(width, height) * (radialRef.current ? 0.38 : 0.42) / maxRadiusAu;

      // Place ellipse center so star focus is well-positioned
      const starX = radialRef.current
        ? Math.round(width * 0.25)
        : Math.round(width * 0.5 + cur.semiMajorAu * cur.eccentricity * pxPerAu * 0.72);
      const starY = Math.round(height * 0.5);

      const toScreenX = (xAu: number): number => starX + xAu * pxPerAu;
      const toScreenY = (yAu: number): number => starY - yAu * pxPerAu;

      if (!radialRef.current) {
        // 2. Equal-Area Sectors (2nd Law of Kepler)
        if (showSecRef.current) {
          const sectorDuration = summary.periodYears / 12;
          const drawSector = (tStart: number, color: string): void => {
            ctx.save();
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.moveTo(starX, starY);
            const steps = 16;
            for (let i = 0; i <= steps; i++) {
              const p = evaluateKeplerOrbit(cur, tStart + (i / steps) * sectorDuration);
              ctx.lineTo(toScreenX(p.xAu), toScreenY(p.yAu));
            }
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          };
          // Sector near periapsis (t=0) and near apoapsis (t=T/2)
          drawSector(0, 'rgba(14, 165, 233, 0.25)');
          drawSector(summary.periodYears * 0.5 - sectorDuration * 0.5, 'rgba(16, 185, 129, 0.25)');
        }

        // 3. Orbit Ellipse
        ctx.save();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
        ctx.lineWidth = 1.6;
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
        ctx.fillText(`rₚ=${summary.periapsisAu.toFixed(2)}`, rpX, starY + 16);
        ctx.fillText(`rₐ=${summary.apoapsisAu.toFixed(2)}`, raX, starY + 16);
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

      // 4. Star at Focus
      const visualStarR = radialRef.current
        ? Math.max(8, SOLAR_RADIUS_AU * pxPerAu)
        : 12;
      ctx.save();
      const starGrad = ctx.createRadialGradient(starX, starY, 2, starX, starY, visualStarR * 1.9);
      starGrad.addColorStop(0, '#FEF08A');
      starGrad.addColorStop(0.5, '#F59E0B');
      starGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = starGrad;
      ctx.beginPath();
      ctx.arc(starX, starY, visualStarR * 1.9, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FBBF24';
      ctx.beginPath();
      ctx.arc(starX, starY, visualStarR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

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

      ctx.save();
      ctx.fillStyle = impacted ? '#EF4444' : '#38BDF8';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // 6. Velocity & Acceleration vectors
      if (showVecRef.current && !impacted) {
        const vScale = 5.5;
        drawVec(ctx, px, py, pt.vxAuYr * vScale, -pt.vyAuYr * vScale, '#34D399', 'v');

        const dirX = -pt.xAu / Math.max(0.01, pt.rAu);
        const dirY = pt.yAu / Math.max(0.01, pt.rAu);
        const aLen = Math.min(55, Math.max(14, pt.accelAuYr2 * 0.9));
        drawVec(ctx, px, py, dirX * aLen, dirY * aLen, '#FB7185', 'a');
      }

      // Legend / Note
      ctx.save();
      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 10.5px system-ui, sans-serif';
      ctx.textAlign = 'left';
      if (width < 400) {
        ctx.fillText('Размер звезды увеличен для наглядности', 12, 18);
        ctx.fillText('Единицы: а.е., год', 12, 32);
      } else {
        ctx.fillText('Размер звезды увеличен для наглядности • Единицы: а.е., год', 12, 20);
      }
      if (impacted) {
        ctx.fillStyle = '#FCA5A5';
        ctx.font = '700 12px system-ui, sans-serif';
        ctx.fillText(width < 400 ? 'Касание звезды (R☉ ≈ 0.00465 а.е.)' : 'Касание поверхности звезды (R☉ ≈ 0.00465 а.е.)', 12, width < 400 ? 48 : 40, width - 24);
      }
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
    <div ref={containerRef} className="relative h-full min-h-[370px] w-full select-none overflow-hidden">
      <canvas ref={canvasRef} className="block h-full w-full" role="img" aria-label="Орбитальная траектория, положение планеты и векторы движения" />
    </div>
  );
};
