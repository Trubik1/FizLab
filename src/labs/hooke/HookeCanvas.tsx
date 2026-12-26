import React, { useEffect, useRef } from 'react';
import {
  computeHookeForces,
  type HookeForces,
  type HookeParams,
  type HookeState,
  stepHooke,
} from '../../physics/hooke';
import { labAudio } from '../../utils/sound';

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
  const headLen = 9;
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
  const radiusX = 16;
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
  ctx.lineTo(centerX, topY + lead);
  ctx.stroke();

  for (const passFront of [false, true]) {
    for (let i = 0; i < samples; i++) {
      const t0 = i / samples;
      const t1 = (i + 1) / samples;
      const a0 = t0 * coils * Math.PI * 2;
      const a1 = t1 * coils * Math.PI * 2;
      const isFront = Math.cos((a0 + a1) * 0.5) >= 0;
      if (isFront !== passFront) continue;

      const x0 = centerX + Math.sin(a0) * radiusX;
      const y0 = topY + lead + t0 * bodyLen;
      const x1 = centerX + Math.sin(a1) * radiusX;
      const y1 = topY + lead + t1 * bodyLen;

      ctx.globalAlpha = passFront ? 1 : 0.42;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = passFront ? 3.2 : 2.5;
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
  ctx.moveTo(centerX, topY + lead + bodyLen);
  ctx.lineTo(centerX, bottomY);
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
    massCenterX: number;
    massCenterY: number;
  }>({
    active: false,
    pointerId: null,
    startY: 0,
    startExtM: 0,
    pixelsPerMeter: STANDARD_PIXELS_PER_METER,
    massCenterX: 0,
    massCenterY: 0,
  });

  const lastPluck = useRef(pluckSignal);
  useEffect(() => {
    if (pluckSignal === lastPluck.current) return;
    lastPluck.current = pluckSignal;
    if (!simRef.current.isBroken) {
      const eq = (paramsRef.current.massKg * 9.81) / paramsRef.current.stiffnessNm;
      simRef.current.extensionM = eq + simRef.current.plasticOffsetM + amplitudeRef.current / 100;
      simRef.current.velocityMs = 0;
      labAudio.playPluck();
    }
  }, [pluckSignal]);

  const lastReset = useRef(resetSignal);
  useEffect(() => {
    if (resetSignal !== lastReset.current) {
      lastReset.current = resetSignal;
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

      const centerX = Math.round(width * 0.5);
      const standRodX = Math.round(centerX - Math.min(132, width * 0.27));
      const topClampY = 44;
      const baseY = height - 26;
      const springTopY = topClampY + 14;
      const zeroExtensionY = springTopY + NATURAL_SPRING_PX;

      const maxExtPx = Math.max(90, baseY - zeroExtensionY - 76);
      const rangeM = Math.max(0.25, forces.equilibriumExtensionM * 2 + amplitudeRef.current / 100 + 0.05, state.extensionM * 1.12);
      const pixelsPerMeter = Math.min(STANDARD_PIXELS_PER_METER, maxExtPx / rangeM);
      pixelsPerMeterRef.current = pixelsPerMeter;
      const clampedExtPx = state.extensionM * pixelsPerMeter;
      const springBottomY = state.isBroken ? baseY - 62 : zeroExtensionY + clampedExtPx;

      // Stand
      ctx.save();
      ctx.fillStyle = 'rgba(15,23,42,0.12)';
      ctx.beginPath();
      ctx.roundRect(standRodX - 36, baseY + 4, 170, 12, 5);
      ctx.fill();

      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.roundRect(standRodX - 36, baseY, 166, 12, 4);
      ctx.fill();

      ctx.fillRect(standRodX - 6, topClampY - 18, 12, baseY - topClampY + 20);
      ctx.beginPath();
      ctx.roundRect(standRodX - 12, topClampY - 7, centerX - standRodX + 26, 14, 4);
      ctx.fill();
      ctx.restore();

      // Millimeter ruler
      const rulerX = centerX - 78;
      const rulerTop = zeroExtensionY - 14;
      const rulerHeight = baseY - rulerTop - 16;
      const maxCm = Math.floor((rulerHeight - 22) / (pixelsPerMeter / 100));

      ctx.save();
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(rulerX - 40, rulerTop, 40, rulerHeight, 6);
      ctx.fill();
      ctx.stroke();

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
        ctx.strokeStyle = '#94A3B8';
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
        ? '#DC2626'
        : '#0284C7';
      const springHighlight = springColor === '#DC2626' ? '#FCA5A5' : '#7DD3FC';

      drawSpring(ctx, centerX, springTopY, springBottomY, springColor, springHighlight, state.isBroken);

      // Weight block
      const massW = Math.min(82, 44 + Math.round(curParams.massKg * 26));
      const massH = Math.round(massW * 0.82);
      const massX = centerX - massW / 2;
      const massY = springBottomY + 10;

      dragRef.current.massCenterX = centerX;
      dragRef.current.massCenterY = massY + massH / 2;

      ctx.save();
      if (!state.isBroken) {
        ctx.strokeStyle = '#64748B';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(centerX, springBottomY);
        ctx.lineTo(centerX, massY);
        ctx.stroke();
      }

      ctx.fillStyle = '#E2E8F0';
      ctx.strokeStyle = state.isBroken ? '#DC2626' : '#0369A1';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(massX, massY, massW, massH, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0F172A';
      ctx.font = '700 12.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${Math.round(curParams.massKg * 1000)} г`, centerX, massY + massH * 0.54);
      ctx.restore();

      // Force Vectors — start cleanly at weight edges, pills placed outside ruler & weight
      if (showVectorsRef.current) {
        const scale = 11;
        const fgLen = Math.min(72, Math.max(18, forces.gravityN * scale));
        const fgStart = massY + massH;
        const fgEnd = Math.min(baseY - 6, fgStart + fgLen);
        drawArrow(
          ctx,
          centerX,
          fgStart,
          centerX,
          fgEnd,
          '#DC2626',
          `Fтяж = ${forces.gravityN.toFixed(2)} Н`,
          centerX + massW / 2 + 12,
          Math.min(baseY - 26, fgStart + 8)
        );
        if (!state.isBroken && forces.elasticN > 0.1) {
          const feLen = Math.min(72, forces.elasticN * scale);
          const feStart = massY;
          const feEnd = Math.max(springTopY + 12, feStart - feLen);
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
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    if (simRef.current.isBroken) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (Math.hypot(x - dragRef.current.massCenterX, y - dragRef.current.massCenterY) < 72) {
      dragRef.current.active = true;
      dragRef.current.pointerId = e.pointerId;
      dragRef.current.startY = y;
      dragRef.current.startExtM = simRef.current.extensionM;
      dragRef.current.pixelsPerMeter = pixelsPerMeterRef.current;
      canvas.setPointerCapture(e.pointerId);
      labAudio.playClick();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const deltaM = (y - dragRef.current.startY) / dragRef.current.pixelsPerMeter;
    simRef.current.extensionM = Math.max(dragRef.current.startExtM + deltaM, -0.01);
    simRef.current.velocityMs = 0;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    dragRef.current.active = false;
    dragRef.current.pointerId = null;
    labAudio.playPluck();
  };

  return (
    <div ref={containerRef} className="relative h-full min-h-[370px] w-full select-none overflow-hidden">
      <canvas role="img" aria-label="Груз на пружине, линейка удлинения и векторы сил"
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
