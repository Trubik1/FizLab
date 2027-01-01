import React, { useEffect, useRef } from 'react';
import {
  computeHookeForces,
  hookeVectorLengths,
  type HookeForces,
  type HookeParams,
  type HookeState,
  stepHooke,
} from '../../physics/hooke';
import { labAudio } from '../../utils/sound';
import { laboratoryBench, footedStand, digitalGauge, engravedWeight, finishPlate, darkFinish, screwHead } from '../mechanicsScene';

export interface HookeTelemetry {
  extensionCm: number;
  simTimeS: number;
  dragging: boolean;
  velocityMs: number;
  stiffnessNm: number;
  forces: HookeForces;
  isDeformed: boolean;
  isBroken: boolean;
}

interface HookeCanvasProps {
  params: HookeParams;
  amplitudeCm: number;
  timeScale: number;
  isPaused: boolean;
  showVectors: boolean;
  pluckSignal: number;
  resetSignal: number;
  onTelemetry?: (data: HookeTelemetry, sampleCm: number) => void;
}

const STANDARD_PIXELS_PER_METER = 740;
const NATURAL_SPRING_PX = 82;

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  label: string,
  pillX: number,
  pillY: number
): void {
  if (Math.abs(y2 - y1) < 5) return;
  const headLen = Math.min(9, Math.abs(y2-y1)*0.62);
  const angle = Math.atan2(y2 - y1, x2 - x1);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3;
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

  ctx.font = '700 11.5px system-ui, -apple-system, sans-serif';
  const tw = ctx.measureText(label).width;
  const padX = 7;
  const pillW = tw + padX * 2;
  const pillH = 21;
  const logicalWidth = ctx.canvas.width / ctx.getTransform().a;
  pillX = Math.max(4, Math.min(pillX, logicalWidth - pillW - 4));

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(label, pillX + padX, pillY + pillH / 2 + 0.5);
  ctx.restore();
}

function drawSpring(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  topY: number,
  bottomY: number,
  strokeColor: string,
  highlightColor: string,
  isBroken: boolean
): void {
  const coils = 11;
  const radiusX = 15;
  const radiusZ = 10;
  const lead = 12;

  if (isBroken) {
    // Draw snapped upper fragment
    ctx.save();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(centerX, topY);
    ctx.lineTo(centerX, topY + 12);
    for (let i = 0; i < 4; i++) {
      const y = topY + 14 + i * 11;
      ctx.lineTo(centerX + (i % 2 === 0 ? 14 : -14), y);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  const totalLen = Math.max(30, bottomY - topY);
  const bodyLen = totalLen - lead * 2;
  const samples = coils * 16;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(centerX, topY);
  ctx.lineTo(centerX,topY+lead-4);
  ctx.lineTo(centerX+radiusZ*.62,topY+lead-radiusZ*.38);
  ctx.stroke();

  for (const passFront of [false, true]) {
    for (let i = 0; i < samples; i++) {
      const t0 = i / samples;
      const t1 = (i + 1) / samples;
      const a0 = t0 * coils * Math.PI * 2;
      const a1 = t1 * coils * Math.PI * 2;
      const isFront = Math.cos((a0 + a1) * 0.5) <= 0;
      if (isFront !== passFront) continue;

      const z0=Math.cos(a0)*radiusZ,z1=Math.cos(a1)*radiusZ;
      const x0=centerX+Math.sin(a0)*radiusX+.62*z0;
      const y0=topY+lead+t0*bodyLen-.38*z0;
      const x1=centerX+Math.sin(a1)*radiusX+.62*z1;
      const y1=topY+lead+t1*bodyLen-.38*z1;

      ctx.globalAlpha = passFront ? 1 : 0.72;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = passFront ? 3.3 : 2.2;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      if (passFront) {
        ctx.strokeStyle = highlightColor;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(x0, y0 - 0.8);
        ctx.lineTo(x1, y1 - 0.8);
        ctx.stroke();
      }
    }
  }

  ctx.globalAlpha = 1;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(centerX+radiusZ*.62,topY+lead+bodyLen-radiusZ*.38);
  ctx.lineTo(centerX,bottomY-8);
  ctx.lineTo(centerX,bottomY);
  ctx.stroke();
  ctx.restore();
}

export const HookeCanvas: React.FC<HookeCanvasProps> = ({
  params,
  amplitudeCm,
  timeScale,
  isPaused,
  showVectors,
  pluckSignal,
  resetSignal,
  onTelemetry,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const handleRef = useRef<HTMLButtonElement | null>(null);

  const paramsRef = useRef(params);
  const amplitudeRef = useRef(amplitudeCm);
  const timeScaleRef = useRef(timeScale);
  const isPausedRef = useRef(isPaused);
  const showVectorsRef = useRef(showVectors);
  const onTelemetryRef = useRef(onTelemetry);

  useEffect(() => {
    paramsRef.current = params;
    amplitudeRef.current = amplitudeCm;
    timeScaleRef.current = timeScale;
    isPausedRef.current = isPaused;
    showVectorsRef.current = showVectors;
    onTelemetryRef.current = onTelemetry;
  }, [params, amplitudeCm, timeScale, isPaused, showVectors, onTelemetry]);

  const simRef = useRef<HookeState>({
    extensionM: (params.massKg * 9.81) / params.stiffnessNm,
    velocityMs: 0,
    isDeformed: false,
    isBroken: false,
    plasticOffsetM: 0,
  });

  const timeRef = useRef(0);
  const pixelsPerMeterRef = useRef(STANDARD_PIXELS_PER_METER);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startY: number;
    startExtM: number;
    pixelsPerMeter: number;
    maxExtM: number;
    maxExtensionPx: number;
  }>({
    active: false,
    pointerId: null,
    startY: 0,
    startExtM: 0,
    pixelsPerMeter: STANDARD_PIXELS_PER_METER,
    maxExtM: 0,
    maxExtensionPx: 0,
  });

  const releaseGesture = (): void => {
    const drag = dragRef.current;
    if (!drag.active) return;
    const pointerId = drag.pointerId;
    drag.active = false;
    drag.pointerId = null;
    const handle = handleRef.current;
    if (pointerId !== null && handle?.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId);
    handle?.removeAttribute('data-grabbing');
  };
  const pluck = (): void => {
    if (simRef.current.isBroken) return;
    const eq = computeHookeForces(simRef.current, paramsRef.current).equilibriumExtensionM;
    simRef.current.extensionM = eq + amplitudeRef.current / 100;
    simRef.current.velocityMs = 0;
    labAudio.playPluck();
  };
  const lastPluck = useRef(pluckSignal);
  useEffect(() => {
    if (pluckSignal === lastPluck.current) return;
    lastPluck.current = pluckSignal;
    releaseGesture();
    pluck();
  }, [pluckSignal]);

  const lastReset = useRef(resetSignal);
  useEffect(() => {
    if (resetSignal !== lastReset.current) {
      lastReset.current = resetSignal;
      releaseGesture();
      timeRef.current = 0;
      const eq = (paramsRef.current.massKg * 9.81) / paramsRef.current.stiffnessNm;
      simRef.current = {
        extensionM: eq,
        velocityMs: 0,
        isDeformed: false,
        isBroken: false,
        plasticOffsetM: 0,
      };
    }
  }, [resetSignal]);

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
          timeRef.current += scaledDt;
          const stepRes = stepHooke(simRef.current, curParams, scaledDt);
          simRef.current = stepRes.nextState;
          if (stepRes.justBroken) labAudio.playSnap();
          else if (stepRes.justDeformed) labAudio.playPluck();
        }
      }

      const state = simRef.current;
      const forces = computeHookeForces(state, curParams);

      if (now - lastTelemetryTime > 45 && onTelemetryRef.current) {
        lastTelemetryTime = now;
        const extCm = state.extensionM * 100;
        onTelemetryRef.current(
          {
            extensionCm: extCm,
            simTimeS: timeRef.current,
            dragging: dragRef.current.active,
            velocityMs: state.velocityMs,
            stiffnessNm: curParams.stiffnessNm,
            forces,
            isDeformed: state.isDeformed,
            isBroken: state.isBroken,
          },
          extCm
        );
      }

      laboratoryBench(ctx,width,height);

      const centerX = Math.round(width * 0.5);
      const standRodX = Math.round(centerX - Math.min(132, width * 0.27));
      const topClampY = 44;
      const baseY = height - 26;
      const springTopY = topClampY + 14;
      const zeroExtensionY = springTopY + NATURAL_SPRING_PX;

      const massW = Math.min(82, 44 + Math.round(curParams.massKg * 26));
      const massH = Math.round(massW * 0.82);
      const maxExtPx = Math.max(50, baseY - zeroExtensionY - 16 - massH - 10);
      const rangeM = Math.max(0.25, forces.equilibriumExtensionM * 2 + amplitudeRef.current / 100 + 0.05, state.extensionM);
      // A ruler cannot change its length while a hand is pulling on the same spring.
      // Reserve enough room for the weight and clamp the gesture at the stand's base.
      const pixelsPerMeter = dragRef.current.active ? dragRef.current.pixelsPerMeter
        : Math.min(STANDARD_PIXELS_PER_METER, maxExtPx / rangeM);
      dragRef.current.maxExtensionPx = maxExtPx;
      pixelsPerMeterRef.current = pixelsPerMeter;
      const clampedExtPx = state.extensionM * pixelsPerMeter;
      const springBottomY = state.isBroken ? baseY - 62 : zeroExtensionY + clampedExtPx;

      // Heavy cast-metal foot, polished rod and a clamped crossbar.
      footedStand(ctx,standRodX,topClampY-2,baseY+2,centerX+5,Math.min(156,width*.45));
      finishPlate(ctx,centerX-7,topClampY-10,14,24,darkFinish,3,'#425661',true,7);
      screwHead(ctx,centerX,topClampY-2,3);
      if (width >= 680) {
        digitalGauge(ctx,width-180,24,158,56,'УДЛИНЕНИЕ',`${(state.extensionM*100).toFixed(2)} см`);
      }

      // Millimeter ruler
      const rulerX = centerX - 78;
      const rulerTop = zeroExtensionY - 14;
      const rulerHeight = baseY - rulerTop - 16;
      const maxCm = Math.floor((rulerHeight - 22) / (pixelsPerMeter / 100));

      ctx.save();
      finishPlate(ctx,rulerX-40,rulerTop,40,rulerHeight,['#E7D8B4','#F8F0D7','#DECC9E'],3,'#928868',false,5);
      screwHead(ctx,rulerX-31,rulerTop+6,2.5);
      screwHead(ctx,rulerX-31,rulerTop+rulerHeight-6,2.5);

      ctx.strokeStyle = '#64748B';
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(rulerX, zeroExtensionY);
      ctx.lineTo(centerX + 86, zeroExtensionY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '600 10px system-ui, sans-serif';
      ctx.fillStyle = '#475569';
      ctx.textAlign = 'left';
      ctx.fillText('0 (без груза)', centerX + 32, zeroExtensionY - 6);

      ctx.font = '600 10px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      const neededMajorCm = Math.max(2, 16 / pixelsPerMeter * 100);
      const power = 10 ** Math.floor(Math.log10(neededMajorCm));
      const majorCm = ([1, 2, 5, 10].find(n => n * power >= neededMajorCm) ?? 10) * power;
      const majorMm = majorCm * 10;
      const stepMm = majorMm / 10;
      for (let index = 0; index * stepMm <= maxCm * 10; index++) {
        const mm = index * stepMm;
        const y = zeroExtensionY + (mm / 1000) * pixelsPerMeter;
        if (y > rulerTop + rulerHeight - 10) break;
        const major = index % 10 === 0;
        ctx.strokeStyle = '#64716E';
        ctx.lineWidth = major ? 1.5 : 0.9;
        ctx.beginPath();
        ctx.moveTo(rulerX, y);
        ctx.lineTo(rulerX - (major ? 13 : index % 5 === 0 ? 8.5 : 4.5), y);
        ctx.stroke();
        if (major) ctx.fillText(String(Math.round(mm) / 10), rulerX - 16, y);
      }
      ctx.textBaseline = 'bottom';
      ctx.fillText('см', rulerX - 12, rulerTop - 3);
      ctx.restore();

      // Δx bracket
      if (!state.isBroken && springBottomY - zeroExtensionY > 8) {
        const bx = Math.min(width - 104, centerX + 85);
        ctx.save();
        ctx.strokeStyle = state.isDeformed ? '#DC2626' : '#0284C7';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(bx, zeroExtensionY);
        ctx.lineTo(bx, springBottomY);
        ctx.moveTo(bx - 5, zeroExtensionY);
        ctx.lineTo(bx + 5, zeroExtensionY);
        ctx.moveTo(bx - 5, springBottomY);
        ctx.lineTo(bx + 5, springBottomY);
        ctx.stroke();

        const label = `Δx = ${Math.max(0, state.extensionM * 100).toFixed(1)} см`;
        ctx.font = '700 11px system-ui, sans-serif';
        const tw = ctx.measureText(label).width;
        if (bx + tw + 20 < width) {
          const ly = (zeroExtensionY + springBottomY) / 2 - 11;
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.roundRect(bx + 8, ly, tw + 12, 22, 5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = state.isDeformed ? '#DC2626' : '#0284C7';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, bx + 14, ly + 11);
        }
        ctx.restore();
      }

      // Spring color reflects stress
      const springColor = state.isBroken || state.isDeformed || (curParams.extremeEnabled && forces.stressRatio > 0.85)
        ? '#A94C43'
        : '#4C606B';
      const springHighlight = springColor === '#A94C43' ? '#F2A79C' : '#F2F8FC';

      drawSpring(ctx, centerX, springTopY, springBottomY, springColor, springHighlight, state.isBroken);

      // Weight block
      const massX = centerX - massW / 2;
      const massY = state.isBroken ? baseY - massH - 2 : springBottomY + 10;

      // Exactly overlay the visible block; only this handle has touch-action:none.
      // The laboratory background can still be scrolled vertically on a phone.
      const handle = handleRef.current;
      if (handle) {
        const padX = Math.max(5, (44 - massW) / 2);
        const padY = Math.max(5, (44 - massH) / 2);
        handle.style.left = `${massX - padX}px`;
        handle.style.top = `${massY - padY - 7}px`;
        handle.style.width = `${massW + 2 * padX + 6}px`;
        handle.style.height = `${massH + 2 * padY + 7}px`;
        handle.style.visibility = state.isBroken ? 'hidden' : 'visible';
      }

      ctx.save();
      if (!state.isBroken) {
        ctx.strokeStyle = '#64748B';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(centerX, springBottomY);
        ctx.lineTo(centerX, massY);
        ctx.stroke();
      }

      engravedWeight(ctx,massX,massY,massW,massH,`${Math.round(curParams.massKg*1000)} г`,'cool');
      ctx.restore();

      // Force Vectors — start cleanly at weight edges, pills placed outside ruler & weight
      if (showVectorsRef.current) {
        const floorLimit = baseY - 6;
        const { gravityPx: fgLen, elasticPx: feLen } = hookeVectorLengths(
          forces.gravityN, forces.elasticN, floorLimit - massY, massY - springTopY - 12);
        // Near the floor, place the gravity vector beside the weight instead
        // of clipping its end upwards through its origin.
        const fgStart = Math.min(massY + massH, floorLimit - fgLen);
        const fgX = fgStart < massY + massH - 1 ? massX + massW + 7 : centerX;
        const fgEnd = fgStart + fgLen;
        drawArrow(
          ctx,
          fgX,
          fgStart,
          fgX,
          fgEnd,
          '#DC2626',
          `Fтяж = ${forces.gravityN.toFixed(2)} Н`,
          centerX + massW / 2 + 12,
          Math.min(baseY - 26, fgStart + 8)
        );
        if (!state.isBroken && forces.elasticN > 0.1) {
          const feStart = massY;
          const feEnd = feStart - feLen;
          const feLabel = `Fупр = ${forces.elasticN.toFixed(2)} Н`;
          ctx.font = '700 11.5px system-ui, -apple-system, sans-serif';
          const feW = ctx.measureText(feLabel).width + 14;
          drawArrow(
            ctx,
            centerX - 10,
            feStart,
            centerX - 10,
            feEnd,
            '#059669',
            feLabel,
            width < 480 ? Math.min(width - feW - 5, centerX + massW / 2 + 12) : Math.max(10, rulerX - 46 - feW),
            width < 480 ? Math.max(springTopY + 20, Math.min(baseY - 26, fgStart + 8) - 27) : Math.max(springTopY + 20, massY - 26)
          );
        }
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      observer.disconnect();
      releaseGesture();
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>): void => {
    if (simRef.current.isBroken || !e.isPrimary || e.button !== 0 || dragRef.current.active) return;
    const drag = dragRef.current;
    drag.active = true;
    drag.pointerId = e.pointerId;
    drag.startY = e.clientY;
    drag.startExtM = simRef.current.extensionM;
    drag.pixelsPerMeter = pixelsPerMeterRef.current;
    drag.maxExtM = Math.max(drag.startExtM, drag.maxExtensionPx / drag.pixelsPerMeter);
    simRef.current.velocityMs = 0;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.setAttribute('data-grabbing','');
    labAudio.playClick();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>): void => {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;
    const deltaM = (e.clientY - drag.startY) / drag.pixelsPerMeter;
    simRef.current.extensionM = Math.max(-0.02, Math.min(drag.maxExtM, drag.startExtM + deltaM));
    simRef.current.velocityMs = 0;
    // During a held displacement the spring can still reach its real stress limit.
    // dt=0 checks material failure without advancing time or changing the imposed position.
    const checked = stepHooke(simRef.current, paramsRef.current, 0);
    simRef.current = checked.nextState;
    if (checked.justBroken) { releaseGesture(); labAudio.playSnap(); }
    else if (checked.justDeformed) labAudio.playPluck();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>): void => {
    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    releaseGesture();
    labAudio.playPluck();
  };

  return (
    <div ref={containerRef} className="relative h-full min-h-[370px] w-full select-none overflow-hidden">
      <canvas role="img" aria-label="Груз на пружине, линейка удлинения и векторы сил"
        ref={canvasRef} className="block h-full w-full touch-pan-y" />
      <button ref={handleRef} type="button" aria-label={`Груз на пружине — оттянуть на ${amplitudeCm} см и отпустить`}
        aria-describedby="hooke-drag-help"
        onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp} onLostPointerCapture={handlePointerUp}
        onClick={e=>{ if(e.detail===0)pluck(); }}
        className="absolute touch-none cursor-grab rounded-lg outline-offset-2 hover:ring-2 hover:ring-sky-500/60 focus-visible:outline-2 focus-visible:outline-sky-600 data-[grabbing]:cursor-grabbing data-[grabbing]:ring-2 data-[grabbing]:ring-sky-500/80"
        style={{visibility:'hidden'}} />
    </div>
  );
};
