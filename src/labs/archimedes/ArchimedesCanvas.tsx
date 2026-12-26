import React, { useEffect, useRef } from 'react';
import {
  type ArchimedesForces,
  type ArchimedesParams,
  type ArchimedesState,
  BODY_HEIGHT_NORM,
  archimedesRunId,
  achievableSuspendedFraction,
  computeLiquidSurfaceYNorm,
  VOLUME_TO_NORM,
  type LiquidSpec,
  type MaterialSpec,
  stepArchimedes,
  VESSEL_BASE_ML,
  VESSEL_MAX_ML,
} from '../../physics/archimedes';
import { labAudio } from '../../utils/sound';

export interface ArchimedesTelemetry {
  forces: ArchimedesForces;
  liquidLevelMl: number;
  runId: string;
  stable: boolean;
}

interface ArchimedesCanvasProps {
  params: ArchimedesParams;
  liquid: LiquidSpec;
  material: MaterialSpec;
  showVectors: boolean;
  timeScale: number;
  isPaused: boolean;
  resetSignal: number;
  onTelemetry?: (data: ArchimedesTelemetry) => void;
}

function drawForceArrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y1: number,
  y2: number,
  color: string,
  label: string,
  pillX: number,
  pillY: number
): void {
  if (Math.abs(y2 - y1) < 6) return;
  const headLen = 9;
  const angle = Math.atan2(y2 - y1, 0);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y1);
  ctx.lineTo(x, y2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x, y2);
  ctx.lineTo(
    x - headLen * Math.cos(angle - Math.PI / 6),
    y2 - headLen * Math.sin(angle - Math.PI / 6)
  );
  ctx.lineTo(
    x - headLen * Math.cos(angle + Math.PI / 6),
    y2 - headLen * Math.sin(angle + Math.PI / 6)
  );
  ctx.closePath();
  ctx.fill();

  // Clean non-overlapping callout pill outside vessel/body
  ctx.font = '700 11.5px system-ui, -apple-system, sans-serif';
  const tw = ctx.measureText(label).width;
  const padX = 8;
  const pillW = tw + padX * 2;
  const pillH = 22;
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

export const ArchimedesCanvas: React.FC<ArchimedesCanvasProps> = ({
  params,
  liquid,
  material,
  showVectors,
  timeScale,
  isPaused,
  resetSignal,
  onTelemetry,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const paramsRef = useRef(params);
  const liquidRef = useRef(liquid);
  const materialRef = useRef(material);
  const showVectorsRef = useRef(showVectors);
  const timeScaleRef = useRef(timeScale);
  const isPausedRef = useRef(isPaused);
  const onTelemetryRef = useRef(onTelemetry);

  useEffect(() => {
    paramsRef.current = params;
    liquidRef.current = liquid;
    materialRef.current = material;
    showVectorsRef.current = showVectors;
    timeScaleRef.current = timeScale;
    isPausedRef.current = isPaused;
    onTelemetryRef.current = onTelemetry;
  }, [params, liquid, material, showVectors, timeScale, isPaused, onTelemetry]);

  const simRef = useRef<ArchimedesState>({
    yNorm: 0.25,
    velocityNorm: 0,
  });

  const prevSubmergedRef = useRef<number>(0);

  const lastReset = useRef(resetSignal);
  useEffect(() => {
    if (resetSignal !== lastReset.current) {
      lastReset.current = resetSignal;
      simRef.current = { yNorm: 0.24, velocityNorm: 0 };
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
      height = Math.max(350, Math.floor(rect.height));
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
      const curLiquid = liquidRef.current;
      const curMaterial = materialRef.current;

      const dt = isPausedRef.current ? 0 : realDt * timeScaleRef.current;
      const stepRes = stepArchimedes(simRef.current, curParams, dt);

      if (!isPausedRef.current) {
        simRef.current = stepRes.nextState;
      }

      if (
        !curParams.isSuspended &&
        prevSubmergedRef.current <= 0.02 &&
        stepRes.forces.submergedFraction > 0.05
      ) {
        labAudio.playSplash();
      }
      prevSubmergedRef.current = stepRes.forces.submergedFraction;

      const liquidLevelMl = VESSEL_BASE_ML + stepRes.forces.displacedMl;

      if (now - lastTelemetryTime > 60 && onTelemetryRef.current) {
        lastTelemetryTime = now;
        onTelemetryRef.current({
          forces: stepRes.forces,
          liquidLevelMl,
          runId: archimedesRunId(curParams),
          stable: curParams.isSuspended ? Math.abs(stepRes.forces.submergedFraction - achievableSuspendedFraction(curParams)) < 0.005 : Math.abs(stepRes.nextState.velocityNorm) < 0.003,
        });
      }

      // 1. Background
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);

      const gridStep = 24;
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += gridStep) {
        ctx.strokeStyle = 'rgba(148,163,184,0.14)';
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += gridStep) {
        ctx.strokeStyle = 'rgba(148,163,184,0.14)';
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Vessel geometry centered cleanly
      const centerX = Math.round(width * 0.5);
      const vesselW = Math.min(180, Math.round(width * 0.36));
      const vesselLeft = centerX - vesselW / 2;
      const vesselRight = centerX + vesselW / 2;
      const vesselTop = 104;
      const vesselBottom = height - 28;
      const vesselH = vesselBottom - vesselTop;

      const normToY = (n: number): number => vesselTop + n * vesselH;
      const surfaceY = normToY(stepRes.surfaceYNorm);

      // 2. Liquid inside vessel (cleanly clipped rectangle — no sticking corners!)
      ctx.save();
      ctx.fillStyle = curLiquid.color;
      ctx.fillRect(vesselLeft + 2, surfaceY, vesselW - 4, vesselBottom - surfaceY - 1);

      ctx.strokeStyle = curLiquid.surfaceColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(vesselLeft + 2, surfaceY);
      ctx.lineTo(vesselRight - 2, surfaceY);
      ctx.stroke();
      ctx.restore();

      // 3. Body
      const bodyW = Math.round((vesselW - 4) * curParams.bodyVolumeCm3 * VOLUME_TO_NORM / BODY_HEIGHT_NORM);
      const bodyH = Math.round(BODY_HEIGHT_NORM * vesselH);
      const bodyCenterY = normToY(simRef.current.yNorm);
      const bodyX = centerX - bodyW / 2;
      const bodyY = bodyCenterY - bodyH / 2;

      if (curParams.isSuspended) {
        const dynaY = 14;
        const dynaH = 54;
        const dynaW = 100;

        ctx.save();
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(centerX, dynaY + dynaH);
        if (stepRes.forces.dynamometerN < 0.01) {
          const midY = (dynaY + dynaH + bodyY) / 2;
          ctx.quadraticCurveTo(centerX + 22, midY, centerX, bodyY);
        } else ctx.lineTo(centerX, bodyY);
        ctx.stroke();

        ctx.fillStyle = '#F8FAFC';
        ctx.strokeStyle = '#0284C7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(centerX - dynaW / 2, dynaY, dynaW, dynaH, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#334155';
        ctx.font = '700 9.5px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('ДИНАМОМЕТР', centerX, dynaY + 15);

        ctx.fillStyle = '#0369A1';
        ctx.font = '700 15px ui-monospace, Consolas, monospace';
        ctx.fillText(`${stepRes.forces.dynamometerN.toFixed(2)} Н`, centerX, dynaY + 38);
        ctx.restore();
      }

      // Draw body block
      ctx.save();
      ctx.fillStyle = curMaterial.fillColor;
      ctx.strokeStyle = curMaterial.strokeColor;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(bodyX, bodyY, bodyW, bodyH, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0F172A';
      ctx.font = '700 11.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const labelY = bodyW >= 80 ? bodyCenterY - 8 : bodyY - 23;
      ctx.fillText(curMaterial.name, centerX, labelY);
      ctx.font = '600 10.5px ui-monospace, Consolas, monospace';
      ctx.fillText(`${curParams.bodyVolumeCm3} см³`, centerX, labelY + 16);
      ctx.restore();

      // 4. Glass vessel walls & graduated ml scale
      ctx.save();
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(vesselLeft, vesselTop + 20);
      ctx.lineTo(vesselLeft, vesselBottom);
      ctx.lineTo(vesselRight, vesselBottom);
      ctx.lineTo(vesselRight, vesselTop + 20);
      ctx.stroke();

      ctx.font = '600 10px ui-monospace, Consolas, monospace';
      ctx.fillStyle = '#334155';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (let ml = 200; ml <= VESSEL_MAX_ML; ml += 50) {
        const y = normToY(computeLiquidSurfaceYNorm(ml - VESSEL_BASE_ML));
        if (y < vesselTop + 24 || y > vesselBottom - 10) continue;
        const isMajor = ml % 100 === 0;
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = isMajor ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(vesselLeft, y);
        ctx.lineTo(vesselLeft + (isMajor ? 12 : 7), y);
        ctx.stroke();
        if (isMajor) {
          ctx.fillText(`${ml}`, vesselLeft - 6, y);
        }
      }
      ctx.fillText('мл', vesselLeft - 6, vesselTop + 16);

      // Liquid level badge cleanly at top-right of liquid surface
      ctx.fillStyle = '#0369A1';
      ctx.font = '700 11px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`◄ ${liquidLevelMl.toFixed(0)} мл`, vesselRight + 8, surfaceY);
      ctx.restore();

      // 5. Force Vectors — arrows start at top/bottom edge of body, labels sit cleanly OUTSIDE the vessel!
      if (showVectorsRef.current) {
        const scale = 14;
        const fgLen = Math.min(72, Math.max(18, stepRes.forces.gravityN * scale));
        const fgStart = vesselBottom - bodyY - bodyH < 12 ? bodyCenterY : bodyY + bodyH;
        const fgEnd = Math.min(vesselBottom - 6, fgStart + fgLen);

        drawForceArrow(
          ctx,
          centerX,
          fgStart,
          fgEnd,
          '#DC2626',
          `Fтяж = ${stepRes.forces.gravityN.toFixed(2)} Н`,
          vesselRight + 12,
          Math.min(vesselBottom - 26, Math.max(surfaceY + 22, bodyCenterY + 12))
        );

        const faLen = Math.min(72, stepRes.forces.buoyancyN * scale);
        if (faLen > 5) {
          const faStart = bodyY;
          const faEnd = Math.max(vesselTop + 14, faStart - faLen);
          const faLabel = `Fₐ = ${stepRes.forces.buoyancyN.toFixed(2)} Н`;
          ctx.font = '700 11.5px system-ui, -apple-system, sans-serif';
          const faPillW = ctx.measureText(faLabel).width + 16;

          drawForceArrow(
            ctx,
            centerX - 10,
            faStart,
            faEnd,
            '#059669',
            faLabel,
            Math.max(10, vesselLeft - 42 - faPillW),
            Math.max(vesselTop + 20, bodyCenterY - 24)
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

  return (
    <div ref={containerRef} className="relative h-full min-h-[370px] w-full select-none overflow-hidden">
      <canvas role="img" aria-label="Тело на динамометре в сосуде с жидкостью; показаны погружение, уровень жидкости и силы" ref={canvasRef} className="block h-full w-full" />
    </div>
  );
};
