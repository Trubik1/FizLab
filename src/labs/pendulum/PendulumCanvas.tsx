import React, { useEffect, useLayoutEffect, useRef } from 'react';
import {
  computePendulumMetrics,
  type PendulumMetrics,
  type PendulumParams,
  type PendulumState,
  stepPendulum,
} from '../../physics/pendulum';
import { draggedPendulumAngle, gripPendulum, type PendulumGrip } from './pendulumDrag';
import { labAudio } from '../../utils/sound';
import { laboratoryBench, footedStand, digitalGauge, contactShadow, finishPlate, darkFinish, screwHead } from '../mechanicsScene';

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
  onReleaseAmplitude?: (angleRad:number) => void;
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
  const canvasW=ctx.canvas.width/ctx.getTransform().a, canvasH=ctx.canvas.height/ctx.getTransform().d;
  const lx=Math.max(5,Math.min(canvasW-tw-17,x2 + (dx>=0?8:-tw-18)));
  const ly=Math.max(5,Math.min(canvasH-25,y2-10));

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
  onReleaseAmplitude,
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

  const handleRef = useRef<HTMLButtonElement>(null);
  const geometry = useRef({ pivot: { x: 0, y: 0 }, bob: { x: 0, y: 0 } });
  const gripRef = useRef<PendulumGrip | null>(null);

  function clearGrip() {
    const grip = gripRef.current;
    gripRef.current = null;
    const handle = handleRef.current;
    if (grip && handle?.hasPointerCapture(grip.pointerId)) handle.releasePointerCapture(grip.pointerId);
    handle?.removeAttribute('data-grabbing');
  }

  const lastReset = useRef(resetSignal);
  useLayoutEffect(() => {
    if (resetSignal !== lastReset.current) {
      lastReset.current = resetSignal;
      clearGrip();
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
      if (!gripRef.current && !isPausedRef.current) {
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

      laboratoryBench(ctx,width,height);
      // Wider desktop scene uses the entire height for a short string; mobile fits
      // the maximum allowed swing without changing the simulation or its drag angle.
      const pivotX = Math.round(width * .50);
      const pivotY = width < 430 ? 68 : 62;
      const maxVisualLen = Math.max(80, Math.min(height - pivotY - 108, (width/2-50) / Math.sin(55*Math.PI/180)));
      const stringPx = Math.min(maxVisualLen, Math.max(78, maxVisualLen*curParams.lengthM / Math.max(.95,curParams.lengthM)));
      geometry.current.pivot = { x: pivotX, y: pivotY };
      const rodX = width < 430 ? 14 : Math.max(45,pivotX-Math.min(280,width*.36));
      const baseY=height-26;
      footedStand(ctx,rodX,pivotY-10,baseY,pivotX+7,width<430?32:108);
      const protR=Math.min(89,Math.max(56,stringPx*.55));

      // Clear acrylic protractor with etched calibrated tick marks and center hinge.
      // A real thin acrylic plate behind the exact front measurement plane.
      ctx.save();ctx.translate(4,-2.5);
      ctx.fillStyle='rgba(139,181,196,.27)';ctx.strokeStyle='rgba(97,139,155,.53)';ctx.lineWidth=1;
      ctx.beginPath();ctx.arc(pivotX,pivotY,protR,0,Math.PI);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
      const acrylic=ctx.createLinearGradient(pivotX-protR,pivotY,pivotX+protR,pivotY+protR);
      acrylic.addColorStop(0,'rgba(210,230,238,.83)');acrylic.addColorStop(.42,'rgba(250,253,254,.86)');acrylic.addColorStop(1,'rgba(195,219,228,.82)');
      ctx.fillStyle=acrylic;ctx.strokeStyle='#829CA7';ctx.lineWidth=1.2;
      ctx.beginPath();ctx.arc(pivotX,pivotY,protR,0,Math.PI);ctx.lineTo(pivotX+protR,pivotY);ctx.closePath();ctx.fill();ctx.stroke();
      ctx.strokeStyle='rgba(255,255,255,.88)';ctx.beginPath();ctx.arc(pivotX,pivotY,protR-3,0,Math.PI);ctx.stroke();
      for(let deg=-80;deg<=80;deg+=5) {
        const theta=deg*Math.PI/180;const major=deg%20===0;
        const xi=pivotX+Math.sin(theta)*(protR-(major?9:4)), yi=pivotY+Math.cos(theta)*(protR-(major?9:4));
        const xo=pivotX+Math.sin(theta)*protR,yo=pivotY+Math.cos(theta)*protR;
        ctx.strokeStyle=deg===0?'#087C99':'#607780';ctx.lineWidth=major?1.4:.85;
        ctx.beginPath();ctx.moveTo(xi,yi);ctx.lineTo(xo,yo);ctx.stroke();
        if(major && Math.abs(deg)<=60){
          const labelR=protR-19;ctx.font='600 9px ui-monospace,Consolas,monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#405761';
          ctx.fillText(`${Math.abs(deg)}°`,pivotX+Math.sin(theta)*labelR,pivotY+Math.cos(theta)*labelR);
        }
      }
      ctx.save();ctx.setLineDash([4,5]);ctx.strokeStyle='rgba(21,108,143,.32)';ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(pivotX,pivotY);ctx.lineTo(pivotX,pivotY+stringPx+22);ctx.stroke();ctx.restore();
      // A short colored arc identifies the *actual* angle, using the same pivot as the thread.
      ctx.strokeStyle='#087C99';ctx.lineWidth=2.2;
      ctx.beginPath();ctx.arc(pivotX,pivotY,Math.max(20,protR*.38),Math.PI/2-Math.max(0,state.angleRad),Math.PI/2-Math.min(0,state.angleRad));ctx.stroke();

      // Bob position
      const bobX = pivotX + Math.sin(state.angleRad) * stringPx;
      const bobY = pivotY + Math.cos(state.angleRad) * stringPx;
      geometry.current.bob = { x: bobX, y: bobY };

      // String
      ctx.save();
      ctx.strokeStyle = '#435B64';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(bobX, bobY);
      ctx.stroke();

      // Pivot bearing and thread attachment.
      finishPlate(ctx,pivotX-10,pivotY-10,20,17,darkFinish,4,'#405560',true,6);
      screwHead(ctx,pivotX,pivotY,5);

      // Bob sphere
      const bobR = Math.min(width < 430 ? 25 : 35, (width<430?17:23)+Math.round(curParams.massKg * 10));
      const handle = handleRef.current;
      if (handle) {
        const size = Math.max(44, bobR * 2);
        handle.style.width = handle.style.height = `${size}px`;
        handle.style.transform = `translate(${bobX-size/2}px, ${bobY-size/2}px)`;
        handle.style.visibility = 'visible';
      }
      contactShadow(ctx,bobX+8,baseY-2,bobR*1.5,7,.09);
      const grad = ctx.createRadialGradient(bobX - bobR * 0.3, bobY - bobR * 0.3, 2, bobX, bobY, bobR);
      grad.addColorStop(0,'#FFF1C8');grad.addColorStop(.25,'#E3D0A3');grad.addColorStop(.68,'#B19561');grad.addColorStop(1,'#725B35');

      const ringX=bobX-Math.sin(state.angleRad)*(bobR+3),ringY=bobY-Math.cos(state.angleRad)*(bobR+3);
      ctx.strokeStyle='#657681';ctx.lineWidth=2;ctx.beginPath();ctx.arc(ringX,ringY,3.8,0,Math.PI*2);ctx.stroke();
      ctx.strokeStyle='rgba(245,248,247,.7)';ctx.lineWidth=.8;ctx.beginPath();ctx.arc(ringX,ringY,3.2,Math.PI,Math.PI*1.7);ctx.stroke();
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#726746';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(bobX, bobY, bobR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#3D3421';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${Math.round(curParams.massKg * 1000)} г`, bobX, bobY);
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

      // Small measurement screen positioned on the bench, outside the swing.
      const gaugeW=width<430?118:150;
      digitalGauge(ctx,width-gaugeW-12,height-69,gaugeW,56,'УГОЛ НИТИ',`${metrics.angleDeg.toFixed(1)}°`);
      if(width>=600)digitalGauge(ctx,18,18,150,56,'ДЛИНА НИТИ',`${curParams.lengthM.toFixed(2)} м`);
      else {ctx.fillStyle='#3F5660';ctx.font='600 11px system-ui,sans-serif';ctx.textAlign='left';ctx.fillText(`l = ${curParams.lengthM.toFixed(2)} м`,14,20);}
      ctx.fillStyle='#455B65';ctx.font='500 11px system-ui,sans-serif';ctx.textAlign='center';
      ctx.fillText('Потяните груз, чтобы изменить угол',width/2,width<430?38:19,Math.min(225,width-16));

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      observer.disconnect();
      clearGrip();
    };
  }, []);

  function localPoint(event: React.PointerEvent<HTMLButtonElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) return null;
    return { x: (event.clientX - rect.left) * canvas.clientWidth / rect.width,
             y: (event.clientY - rect.top) * canvas.clientHeight / rect.height };
  }

  function handlePointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    if (gripRef.current || !event.isPrimary || event.button !== 0) return;
    const point = localPoint(event);
    if (!point) return;
    gripRef.current = gripPendulum(event.pointerId, point, geometry.current.bob);
    // Catching the moving bob stops it even if the finger does not move.
    simRef.current.angularVelRadS = 0;
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.setAttribute('data-grabbing', '');
    onDisturbance?.();
    labAudio.playClick();
  }

  function handlePointerMove(event: React.PointerEvent<HTMLButtonElement>) {
    const grip = gripRef.current;
    if (!grip || grip.pointerId !== event.pointerId) return;
    const point = localPoint(event);
    if (point) simRef.current.angleRad = draggedPendulumAngle(grip, point, geometry.current.pivot);
  }

  function handlePointerUp(event: React.PointerEvent<HTMLButtonElement>) {
    if (gripRef.current?.pointerId !== event.pointerId) return;
    clearGrip();
    onReleaseAmplitude?.(simRef.current.angleRad);
    labAudio.playPluck();
  }

  return (
    <div ref={containerRef} className="relative h-full min-h-[370px] w-full select-none overflow-hidden">
      <canvas role="img" aria-label="Колебания груза на нити с положением равновесия и векторами сил"
        ref={canvasRef} className="block h-full w-full touch-pan-y" />
      <button type="button" ref={handleRef}
        aria-label={`Груз маятника: отпустить с заданной амплитуды ${initialAngleDeg}°`} aria-describedby="pendulum-drag-help"
        onPointerDown={handlePointerDown} onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp} onLostPointerCapture={handlePointerUp} onPointerCancel={handlePointerUp}
        onClick={event => {
          if (event.detail !== 0 || gripRef.current) return;
          simRef.current = { ...simRef.current, angleRad: initialAngleDeg * Math.PI / 180, angularVelRadS: 0 };
          onDisturbance?.();
          onReleaseAmplitude?.(simRef.current.angleRad);
          labAudio.playPluck();
        }}
        className="absolute top-0 left-0 touch-none cursor-grab rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 data-[grabbing]:cursor-grabbing"
        style={{ visibility: 'hidden' }} />
    </div>
  );
};
