import React, { useEffect, useRef } from 'react';
import {
  computePendulumMetrics,
  type PendulumMetrics,
  type PendulumParams,
  type PendulumState,
  stepPendulum,
} from '../../physics/pendulum';
import { labAudio } from '../../utils/sound';

export interface PendulumTelemetry {
  metrics: PendulumMetrics;
  simTimeS: number;
}

interface PendulumCanvasProps {
  params: PendulumParams;
  initialAngleDeg: number;
  timeScale: number;
  isPaused: boolean;
  showVectors: boolean;
  resetSignal: number;
  onTelemetry?: (data: PendulumTelemetry, angleDegSample: number) => void;
  onCycleComplete?: (crossingS: number) => void;
  onDisturbance?: () => void;
}

function drawVector(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  dx: number,
  dy: number,
  color: string,
  label: string
): void {
  const len = Math.hypot(dx, dy);
  if (len < 6) return;
  const x2 = x1 + dx;
  const y2 = y1 + dy;
  const angle = Math.atan2(dy, dx);
  const headLen = 9;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();

  ctx.font = '600 11px system-ui, sans-serif';
  const tw = ctx.measureText(label).width;
  const lx = x2 + (dx >= 0 ? 8 : -tw - 18);
  const ly = y2 - 10;

  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(lx, ly, tw + 12, 20, 5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(label, lx + 6, ly + 10);
  ctx.restore();
}

export const PendulumCanvas: React.FC<PendulumCanvasProps> = ({
  params,
  initialAngleDeg,
  timeScale,
  isPaused,
  showVectors,
  resetSignal,
  onTelemetry,
  onCycleComplete,
  onDisturbance,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const paramsRef = useRef(params);
  const timeScaleRef = useRef(timeScale);
  const isPausedRef = useRef(isPaused);
  const showVectorsRef = useRef(showVectors);
  const onTelemetryRef = useRef(onTelemetry);
  const onCycleRef = useRef(onCycleComplete);

  useEffect(() => {
    paramsRef.current = params;
    timeScaleRef.current = timeScale;
    isPausedRef.current = isPaused;
    showVectorsRef.current = showVectors;
    onTelemetryRef.current = onTelemetry;
    onCycleRef.current = onCycleComplete;
  }, [params, timeScale, isPaused, showVectors, onTelemetry, onCycleComplete]);

  const simRef = useRef<PendulumState>({
    angleRad: (initialAngleDeg * Math.PI) / 180,
    angularVelRadS: 0,
    timeS: 0,
  });

  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    pivotX: number;
    pivotY: number;
    bobX: number;
    bobY: number;
  }>({
    active: false,
    pointerId: null,
    pivotX: 0,
    pivotY: 0,
    bobX: 0,
    bobY: 0,
  });

  const lastReset = useRef(resetSignal);
  useEffect(() => {
    if (resetSignal !== lastReset.current) {
      lastReset.current = resetSignal;
      simRef.current = {
        angleRad: (initialAngleDeg * Math.PI) / 180,
        angularVelRadS: 0,
        timeS: 0,
      };
    }
  }, [resetSignal, initialAngleDeg]);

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

      const curParams = paramsRef.current;
      if (!dragRef.current.active && !isPausedRef.current) {
        const scaledDt = realDt * timeScaleRef.current;
        if (scaledDt > 0.0002) {
          const before = simRef.current;
          const res = stepPendulum(before, curParams, scaledDt);
          simRef.current = res.nextState;
          if (res.completedFullCycle && onCycleRef.current) {
            labAudio.playTick();
            // Interpolate the zero crossing within the integration step.
            const fraction = -before.angleRad / (res.nextState.angleRad - before.angleRad);
            const crossingS = before.timeS + fraction * (res.nextState.timeS - before.timeS);
            onCycleRef.current(crossingS);
          }
        }
      }

      const state = simRef.current;
      const metrics = computePendulumMetrics(state, curParams);

      if (now - lastTelemetryTime > 45 && onTelemetryRef.current) {
        lastTelemetryTime = now;
        onTelemetryRef.current(
          {
            metrics,
            simTimeS: state.timeS,
          },
          metrics.angleDeg
        );
      }

      // 1. Background + grid
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);

      const gridStep = 24;
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += gridStep) {
        ctx.strokeStyle = x % (gridStep * 4) === 0 ? 'rgba(148,163,184,0.24)' : 'rgba(148,163,184,0.12)';
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += gridStep) {
        ctx.strokeStyle = y % (gridStep * 4) === 0 ? 'rgba(148,163,184,0.24)' : 'rgba(148,163,184,0.12)';
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Pivot & Stand
      const pivotX = Math.round(width * 0.5);
      const pivotY = 48;
      const maxVisualLen = Math.max(80, Math.min(height - pivotY - 70, (width / 2 - 58) / Math.sin(55 * Math.PI / 180)));
      const stringPx = Math.min(maxVisualLen, Math.max(80, curParams.lengthM * 165));

      dragRef.current.pivotX = pivotX;
      dragRef.current.pivotY = pivotY;

      // Top bracket
      ctx.save();
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.roundRect(pivotX - 44, pivotY - 14, 88, 12, 4);
      ctx.fill();

      // Protractor arc
      const protR = 64;
      ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, protR, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Protractor ticks (-60..+60 deg)
      ctx.font = '600 9.5px ui-monospace, Consolas, monospace';
      ctx.fillStyle = '#475569';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let deg = -60; deg <= 60; deg += 15) {
        const rad = (deg * Math.PI) / 180;
        const x1 = pivotX + Math.sin(rad) * (protR - 8);
        const y1 = pivotY + Math.cos(rad) * (protR - 8);
        const x2 = pivotX + Math.sin(rad) * protR;
        const y2 = pivotY + Math.cos(rad) * protR;
        ctx.strokeStyle = deg === 0 ? '#0284C7' : '#64748B';
        ctx.lineWidth = deg === 0 ? 1.8 : 1;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      // Vertical reference dashed line
      ctx.strokeStyle = 'rgba(2, 132, 199, 0.35)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(pivotX, pivotY + stringPx + 22);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Bob position
      const bobX = pivotX + Math.sin(state.angleRad) * stringPx;
      const bobY = pivotY + Math.cos(state.angleRad) * stringPx;
      dragRef.current.bobX = bobX;
      dragRef.current.bobY = bobY;

      // String
      ctx.save();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(bobX, bobY);
      ctx.stroke();

      // Pivot pin
      ctx.fillStyle = '#0284C7';
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Bob sphere
      const bobR = Math.min(26, 13 + Math.round(curParams.massKg * 10));
      const grad = ctx.createRadialGradient(bobX - bobR * 0.3, bobY - bobR * 0.3, 2, bobX, bobY, bobR);
      grad.addColorStop(0, '#BAE6FD');
      grad.addColorStop(0.55, '#0284C7');
      grad.addColorStop(1, '#0369A1');

      ctx.fillStyle = grad;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(bobX, bobY, bobR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 10.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${Math.round(curParams.massKg * 1000)}г`, bobX, bobY);
      ctx.restore();

      // Force & velocity vectors — start at bob perimeter so "200г" is never covered
      if (showVectorsRef.current) {
        const fgPx = Math.min(72, Math.max(22, curParams.massKg * 9.81 * 12));
        drawVector(ctx, bobX, bobY + bobR, 0, fgPx, '#DC2626', 'Fтяж');

        const tensionPx = Math.min(100, fgPx * Math.max(0, (metrics.tensionN ?? 0) / (curParams.massKg * 9.81)));
        const ux = -Math.sin(state.angleRad);
        const uy = -Math.cos(state.angleRad);
        drawVector(
          ctx,
          bobX + ux * bobR,
          bobY + uy * bobR,
          ux * tensionPx,
          uy * tensionPx,
          '#059669',
          'T'
        );

        const speed = state.angularVelRadS * curParams.lengthM;
        if (Math.abs(speed) > 0.05) {
          const vPx = Math.min(64, Math.abs(speed) * 32) * Math.sign(speed);
          const vxDir = Math.cos(state.angleRad) * Math.sign(speed);
          const vyDir = -Math.sin(state.angleRad) * Math.sign(speed);
          drawVector(
            ctx,
            bobX + vxDir * bobR,
            bobY + vyDir * bobR,
            Math.cos(state.angleRad) * vPx,
            -Math.sin(state.angleRad) * vPx,
            '#D97706',
            'v'
          );
        }
      }

      // Hint
      ctx.save();
      ctx.fillStyle = '#475569';
      ctx.font = '500 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Потяните шарик мышью, чтобы задать угол', 14, 22);
      ctx.restore();

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      observer.disconnect();
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (Math.hypot(x - dragRef.current.bobX, y - dragRef.current.bobY) < 48) {
      dragRef.current.active = true;
      onDisturbance?.();
      dragRef.current.pointerId = e.pointerId;
      canvas.setPointerCapture(e.pointerId);
      labAudio.playClick();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const dx = x - dragRef.current.pivotX;
    const dy = Math.max(20, y - dragRef.current.pivotY);
    const angle = Math.atan2(dx, dy);
    const maxRad = (55 * Math.PI) / 180;
    simRef.current.angleRad = Math.min(Math.max(angle, -maxRad), maxRad);
    simRef.current.angularVelRadS = 0;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    dragRef.current.active = false;
    dragRef.current.pointerId = null;
    labAudio.playPluck();
  };

  return (
    <div ref={containerRef} className="relative h-full min-h-[370px] w-full select-none overflow-hidden">
      <canvas role="img" aria-label="Колебания груза на нити с положением равновесия и векторами сил"
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="block h-full w-full cursor-grab touch-none active:cursor-grabbing"
      />
    </div>
  );
};
