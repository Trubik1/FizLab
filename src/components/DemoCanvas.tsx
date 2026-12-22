import React, { useEffect, useRef } from 'react';
import {
  computeSpringForces,
  type SpringDemoParams,
  type SpringDemoState,
  stepSpringDemo,
} from '../physics/springDemo';
import { CANVAS_PALETTES, type DesignThemeId } from '../types/theme';
import { labAudio } from '../utils/sound';

export interface LiveTelemetry {
  extensionCm: number;
  forceGravityN: number;
  forceElasticN: number;
  velocityMs: number;
  equilibriumCm: number;
  periodS: number;
}

interface DemoCanvasProps {
  theme: DesignThemeId;
  params: SpringDemoParams;
  amplitudeCm: number;
  timeScale: number;
  isPaused: boolean;
  showVectors: boolean;
  pluckSignal: number;
  resetSignal: number;
  onTelemetry?: (data: LiveTelemetry, sampleCm: number) => void;
}

const PIXELS_PER_METER = 760; // 10 cm = 76 px
const NATURAL_SPRING_PX = 84;

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  label: string,
  labelBg: string,
  labelText: string,
  side: 'left' | 'right',
  glow: boolean
): void {
  const dy = y2 - y1;
  if (Math.abs(dy) < 5) return;

  const headLen = 10;
  const angle = Math.atan2(y2 - y1, x2 - x1);

  ctx.save();
  if (glow) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
  }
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
  ctx.lineTo(
    x2 - headLen * Math.cos(angle - Math.PI / 6),
    y2 - headLen * Math.sin(angle - Math.PI / 6)
  );
  ctx.lineTo(
    x2 - headLen * Math.cos(angle + Math.PI / 6),
    y2 - headLen * Math.sin(angle + Math.PI / 6)
  );
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.font = '600 11.5px system-ui, -apple-system, sans-serif';
  const metrics = ctx.measureText(label);
  const padX = 8;
  const pillW = metrics.width + padX * 2;
  const pillH = 22;
  const offset = 12;
  const pillX = side === 'right' ? x1 + offset : x1 - pillW - offset;
  const pillY = (y1 + y2) / 2 - pillH / 2;

  ctx.fillStyle = labelBg;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = labelText;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(label, pillX + padX, pillY + pillH / 2 + 0.5);
  ctx.restore();
}

function drawHelicalSpring(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  topY: number,
  bottomY: number,
  strokeColor: string,
  highlightColor: string
): void {
  const coils = 11;
  const radiusX = 16;
  const lead = 12;
  const totalLen = Math.max(30, bottomY - topY);
  const bodyLen = totalLen - lead * 2;
  const samplesPerCoil = 16;
  const totalSamples = coils * samplesPerCoil;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(centerX, topY);
  ctx.lineTo(centerX, topY + lead);
  ctx.stroke();

  for (let i = 0; i < totalSamples; i++) {
    const t0 = i / totalSamples;
    const t1 = (i + 1) / totalSamples;
    const a0 = t0 * coils * Math.PI * 2;
    const a1 = t1 * coils * Math.PI * 2;
    const isFront = Math.cos((a0 + a1) * 0.5) >= 0;

    if (!isFront) {
      const x0 = centerX + Math.sin(a0) * radiusX;
      const y0 = topY + lead + t0 * bodyLen;
      const x1 = centerX + Math.sin(a1) * radiusX;
      const y1 = topY + lead + t1 * bodyLen;

      ctx.strokeStyle = strokeColor;
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
  }

  for (let i = 0; i < totalSamples; i++) {
    const t0 = i / totalSamples;
    const t1 = (i + 1) / totalSamples;
    const a0 = t0 * coils * Math.PI * 2;
    const a1 = t1 * coils * Math.PI * 2;
    const isFront = Math.cos((a0 + a1) * 0.5) >= 0;

    if (isFront) {
      const x0 = centerX + Math.sin(a0) * radiusX;
      const y0 = topY + lead + t0 * bodyLen;
      const x1 = centerX + Math.sin(a1) * radiusX;
      const y1 = topY + lead + t1 * bodyLen;

      ctx.globalAlpha = 1;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      ctx.strokeStyle = highlightColor;
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x0, y0 - 0.8);
      ctx.lineTo(x1, y1 - 0.8);
      ctx.stroke();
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

export const DemoCanvas: React.FC<DemoCanvasProps> = ({
  theme,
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

  const paramsRef = useRef<SpringDemoParams>(params);
  const themeRef = useRef<DesignThemeId>(theme);
  const showVectorsRef = useRef<boolean>(showVectors);
  const timeScaleRef = useRef<number>(timeScale);
  const isPausedRef = useRef<boolean>(isPaused);
  const amplitudeCmRef = useRef<number>(amplitudeCm);
  const onTelemetryRef = useRef(onTelemetry);

  useEffect(() => {
    paramsRef.current = params;
    themeRef.current = theme;
    showVectorsRef.current = showVectors;
    timeScaleRef.current = timeScale;
    isPausedRef.current = isPaused;
    amplitudeCmRef.current = amplitudeCm;
    onTelemetryRef.current = onTelemetry;
  }, [params, theme, showVectors, timeScale, isPaused, amplitudeCm, onTelemetry]);

  const simRef = useRef<SpringDemoState>({
    extensionM: (params.massKg * params.gravityMs2) / params.stiffnessNm,
    velocityMs: 0,
  });

  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startY: number;
    startExtM: number;
    massCenterX: number;
    massCenterY: number;
  }>({
    active: false,
    pointerId: null,
    startY: 0,
    startExtM: 0,
    massCenterX: 0,
    massCenterY: 0,
  });

  // Pull down by exact user-specified amplitude A (cm) from equilibrium
  useEffect(() => {
    if (pluckSignal > 0) {
      const eqM =
        (paramsRef.current.massKg * paramsRef.current.gravityMs2) /
        paramsRef.current.stiffnessNm;
      simRef.current = {
        extensionM: eqM + amplitudeCmRef.current / 100,
        velocityMs: 0,
      };
      labAudio.playPluck();
    }
  }, [pluckSignal]);

  // Reset to static equilibrium
  useEffect(() => {
    if (resetSignal > 0) {
      const eq =
        (paramsRef.current.massKg * paramsRef.current.gravityMs2) /
        paramsRef.current.stiffnessNm;
      simRef.current = { extensionM: eq, velocityMs: 0 };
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
    let lastTelemetryTime = 0;

    const render = (now: number): void => {
      const realDt = Math.min((now - lastTime) / 1000, 0.033);
      lastTime = now;

      const currentParams = paramsRef.current;
      const currentTheme = themeRef.current;
      const palette = CANVAS_PALETTES[currentTheme];
      const isDark = currentTheme === 'dark-lab';

      if (!dragRef.current.active && !isPausedRef.current) {
        const scaledDt = realDt * timeScaleRef.current;
        if (scaledDt > 0.0002) {
          simRef.current = stepSpringDemo(simRef.current, currentParams, scaledDt);
        }
      }

      const state = simRef.current;
      const forces = computeSpringForces(state, currentParams);

      if (now - lastTelemetryTime > 45 && onTelemetryRef.current) {
        lastTelemetryTime = now;
        const extCm = Math.max(0, state.extensionM * 100);
        onTelemetryRef.current(
          {
            extensionCm: extCm,
            forceGravityN: forces.gravityN,
            forceElasticN: forces.elasticN,
            velocityMs: state.velocityMs,
            equilibriumCm: forces.equilibriumExtensionM * 100,
            periodS: forces.periodS,
          },
          extCm
        );
      }

      // 1. Background
      ctx.fillStyle = palette.background;
      ctx.fillRect(0, 0, width, height);

      // 2. Grid
      const gridStep = 24;
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += gridStep) {
        ctx.strokeStyle = x % (gridStep * 4) === 0 ? palette.gridMajorLine : palette.gridLine;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += gridStep) {
        ctx.strokeStyle = y % (gridStep * 4) === 0 ? palette.gridMajorLine : palette.gridLine;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Geometry layout
      const centerX = Math.round(width * 0.52);
      const standRodX = Math.round(centerX - Math.min(134, width * 0.27));
      const topClampY = 46;
      const baseY = height - 26;
      const springTopY = topClampY + 14;
      const zeroExtensionY = springTopY + NATURAL_SPRING_PX;

      const maxExtensionPx = Math.max(90, baseY - zeroExtensionY - 82);
      const clampedExtPx = Math.min(
        Math.max(state.extensionM * PIXELS_PER_METER, -12),
        maxExtensionPx
      );
      const springBottomY = zeroExtensionY + clampedExtPx;

      // 3. Laboratory Stand
      ctx.save();
      ctx.fillStyle = isDark ? 'rgba(0,0,0,0.45)' : 'rgba(15,23,42,0.12)';
      ctx.beginPath();
      ctx.roundRect(standRodX - 36, baseY + 4, 170, 12, 5);
      ctx.fill();

      const baseGrad = ctx.createLinearGradient(standRodX - 36, baseY, standRodX - 36, baseY + 12);
      baseGrad.addColorStop(0, palette.standHighlight);
      baseGrad.addColorStop(1, palette.standColor);
      ctx.fillStyle = baseGrad;
      ctx.beginPath();
      ctx.roundRect(standRodX - 36, baseY, 166, 12, 4);
      ctx.fill();

      const rodGrad = ctx.createLinearGradient(standRodX - 6, 0, standRodX + 6, 0);
      rodGrad.addColorStop(0, palette.standColor);
      rodGrad.addColorStop(0.4, palette.standHighlight);
      rodGrad.addColorStop(1, palette.standColor);
      ctx.fillStyle = rodGrad;
      ctx.fillRect(standRodX - 6, topClampY - 18, 12, baseY - topClampY + 20);

      ctx.fillStyle = palette.standColor;
      ctx.beginPath();
      ctx.roundRect(standRodX - 12, topClampY - 7, centerX - standRodX + 26, 14, 4);
      ctx.fill();

      ctx.fillStyle = palette.standHighlight;
      ctx.beginPath();
      ctx.roundRect(standRodX - 11, topClampY - 11, 22, 22, 4);
      ctx.fill();
      ctx.fillStyle = palette.springStroke;
      ctx.beginPath();
      ctx.arc(standRodX - 14, topClampY, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = palette.standHighlight;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(centerX, springTopY - 4, 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 4. Precision Millimeter Ruler
      const rulerX = centerX - 78;
      const rulerTop = zeroExtensionY - 14;
      const rulerHeight = Math.min(255, baseY - rulerTop - 16);
      const maxCm = Math.floor((rulerHeight - 22) / (PIXELS_PER_METER / 100));

      ctx.save();
      ctx.fillStyle = palette.rulerBg;
      ctx.strokeStyle = palette.rulerTick;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(rulerX - 40, rulerTop, 40, rulerHeight, 6);
      ctx.fill();
      ctx.stroke();

      // Zero datum line (0 cm — нерастянутая пружина)
      ctx.strokeStyle = palette.rulerText;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(rulerX, zeroExtensionY);
      ctx.lineTo(centerX + 90, zeroExtensionY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '600 10px system-ui, sans-serif';
      ctx.fillStyle = palette.rulerText;
      ctx.textAlign = 'left';
      ctx.fillText('0 (без груза)', centerX + 34, zeroExtensionY - 6);

      ctx.font = '600 10px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';

      for (let mm = 0; mm <= maxCm * 10; mm += 2) {
        const y = zeroExtensionY + (mm / 1000) * PIXELS_PER_METER;
        if (y > rulerTop + rulerHeight - 10) break;
        const isCm = mm % 10 === 0;
        const isHalfCm = mm % 5 === 0;
        const tickLen = isCm ? 13 : isHalfCm ? 8.5 : 4.5;

        ctx.strokeStyle = palette.rulerTick;
        ctx.lineWidth = isCm ? 1.5 : 0.9;
        ctx.beginPath();
        ctx.moveTo(rulerX, y);
        ctx.lineTo(rulerX - tickLen, y);
        ctx.stroke();

        if (isCm && (mm / 10) % 2 === 0) {
          ctx.fillText(`${mm / 10}`, rulerX - 16, y);
        }
      }
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.fillText('см', rulerX - 10, rulerTop + 10);
      ctx.restore();

      // 5. Equilibrium dashed line
      const eqY =
        zeroExtensionY + Math.min(forces.equilibriumExtensionM * PIXELS_PER_METER, maxExtensionPx);
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = palette.equilibriumLine;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(rulerX + 4, eqY);
      ctx.lineTo(centerX + 90, eqY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = palette.equilibriumLine;
      ctx.font = '600 10.5px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`Δx₀ = ${(forces.equilibriumExtensionM * 100).toFixed(1)} см`, centerX + 34, eqY - 7);
      ctx.restore();

      // 6. Clear Δx dimension bracket (from 0 to current springBottomY)
      if (springBottomY - zeroExtensionY > 8) {
        const bracketX = centerX + 115;
        ctx.save();
        ctx.strokeStyle = palette.springStroke;
        ctx.fillStyle = palette.springStroke;
        ctx.lineWidth = 1.5;

        ctx.beginPath();
        ctx.moveTo(bracketX, zeroExtensionY);
        ctx.lineTo(bracketX, springBottomY);
        ctx.moveTo(bracketX - 5, zeroExtensionY);
        ctx.lineTo(bracketX + 5, zeroExtensionY);
        ctx.moveTo(bracketX - 5, springBottomY);
        ctx.lineTo(bracketX + 5, springBottomY);
        ctx.stroke();

        const dxLabel = `Δx = ${Math.max(0, state.extensionM * 100).toFixed(1)} см`;
        ctx.font = '700 11px system-ui, sans-serif';
        const tw = ctx.measureText(dxLabel).width;
        const bx = bracketX + 8;
        const by = (zeroExtensionY + springBottomY) / 2 - 11;
        if (bx + tw + 12 < width) {
          ctx.fillStyle = palette.labelBg;
          ctx.beginPath();
          ctx.roundRect(bx, by, tw + 12, 22, 5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = palette.springStroke;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(dxLabel, bx + 6, by + 11);
        }
        ctx.restore();
      }

      // 7. 3D Helical Spring
      drawHelicalSpring(
        ctx,
        centerX,
        springTopY,
        springBottomY,
        palette.springStroke,
        palette.springHighlight
      );

      // Sliding pointer needle to ruler
      ctx.save();
      ctx.strokeStyle = palette.gravityVector;
      ctx.fillStyle = palette.gravityVector;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(centerX - 4, springBottomY);
      ctx.lineTo(rulerX + 4, springBottomY);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(rulerX + 1, springBottomY);
      ctx.lineTo(rulerX + 8, springBottomY - 4);
      ctx.lineTo(rulerX + 8, springBottomY + 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 8. Realistic Slotted Weight
      const massW = Math.min(84, 44 + Math.round(currentParams.massKg * 32));
      const massH = Math.round(massW * 0.84);
      const massX = centerX - massW / 2;
      const massY = springBottomY + 10;

      dragRef.current.massCenterX = centerX;
      dragRef.current.massCenterY = massY + massH / 2;

      ctx.save();
      ctx.strokeStyle = palette.standHighlight;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(centerX, springBottomY);
      ctx.lineTo(centerX, massY);
      ctx.stroke();

      ctx.fillStyle = isDark ? 'rgba(0,0,0,0.45)' : 'rgba(15,23,42,0.14)';
      ctx.beginPath();
      ctx.roundRect(massX + 3, massY + 4, massW, massH, 8);
      ctx.fill();

      const massGrad = ctx.createLinearGradient(massX, massY, massX + massW, massY);
      massGrad.addColorStop(0, palette.massFill);
      massGrad.addColorStop(0.35, isDark ? '#334155' : '#FFFFFF');
      massGrad.addColorStop(1, palette.massFill);

      ctx.fillStyle = massGrad;
      ctx.strokeStyle = palette.massStroke;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(massX, massY, massW, massH, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = palette.massText;
      ctx.font = '700 12.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${Math.round(currentParams.massKg * 1000)} г`, centerX, massY + massH * 0.54);
      ctx.restore();

      // 9. Force Vectors
      if (showVectorsRef.current) {
        const vectorScale = 14;
        const originY = massY + massH * 0.52;

        const fgLen = Math.min(115, Math.max(16, forces.gravityN * vectorScale));
        drawArrow(
          ctx,
          centerX,
          originY,
          centerX,
          originY + fgLen,
          palette.gravityVector,
          `Fтяж = ${forces.gravityN.toFixed(2)} Н`,
          palette.labelBg,
          palette.labelText,
          'right',
          isDark
        );

        const feLen = Math.min(115, forces.elasticN * vectorScale);
        if (feLen > 5) {
          drawArrow(
            ctx,
            centerX,
            originY,
            centerX,
            originY - feLen,
            palette.elasticVector,
            `Fупр = ${forces.elasticN.toFixed(2)} Н`,
            palette.labelBg,
            palette.labelText,
            'left',
            isDark
          );
        }
      }

      // Interactive hint + time scale indicator
      ctx.save();
      ctx.font = '500 11px system-ui, sans-serif';
      ctx.fillStyle = palette.rulerText;
      ctx.textAlign = 'left';
      const speedBadge = isPausedRef.current
        ? 'Пауза'
        : timeScaleRef.current < 1
          ? `Замедление ${timeScaleRef.current}×`
          : '1× (реальное время)';
      ctx.fillText(`Потяните груз • ${speedBadge}`, 14, 22);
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

    const dx = x - dragRef.current.massCenterX;
    const dy = y - dragRef.current.massCenterY;
    if (Math.hypot(dx, dy) < 72) {
      dragRef.current.active = true;
      dragRef.current.pointerId = e.pointerId;
      dragRef.current.startY = y;
      dragRef.current.startExtM = simRef.current.extensionM;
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
    const deltaM = (y - dragRef.current.startY) / PIXELS_PER_METER;
    simRef.current.extensionM = Math.min(Math.max(dragRef.current.startExtM + deltaM, -0.012), 0.35);
    simRef.current.velocityMs = 0;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    dragRef.current.active = false;
    dragRef.current.pointerId = null;
    labAudio.playPluck();
  };

  return (
    <div ref={containerRef} className="relative h-full min-h-[360px] w-full select-none overflow-hidden">
      <canvas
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
