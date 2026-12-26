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

      // Neutral laboratory bench, with depth but no distraction from the measurement.
      const compact = width < 460;
      const bg = ctx.createLinearGradient(0, 0, 0, height);
      bg.addColorStop(0, '#e9eff3');
      bg.addColorStop(.72, '#f7fafb');
      bg.addColorStop(.73, '#dce5e9');
      bg.addColorStop(1, '#c7d4db');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);
      const light = ctx.createRadialGradient(width * .46, height * .26, 8, width * .46, height * .26, width * .65);
      light.addColorStop(0, 'rgba(255,255,255,.78)');
      light.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = light; ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = 'rgba(71,85,105,.13)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0,height*.73); ctx.lineTo(width,height*.73); ctx.stroke();

      // The vessel uses the same normalized liquid-level mapping as the physical model.
      const centerX = Math.round(width * 0.5);
      const vesselW = Math.min(232, Math.round(width * (compact ? .46 : .39)));
      const vesselLeft = centerX - vesselW / 2;
      const vesselRight = centerX + vesselW / 2;
      const vesselTop = 104;
      const vesselBottom = height - 28;
      const vesselH = vesselBottom - vesselTop;
      const glassTop = vesselTop + 20;
      const glassRadius = Math.min(11,vesselW*.055);

      // Stand: weighted steel foot, upright rod and a horizontal clamp.
      if (curParams.isSuspended) {
        const rodX = Math.max(20,vesselLeft-(compact?26:68));
        const footW = compact?47:86;
        const rodGrad = ctx.createLinearGradient(rodX-5,0,rodX+6,0);
        rodGrad.addColorStop(0,'#52616c');rodGrad.addColorStop(.38,'#f1f5f7');rodGrad.addColorStop(.7,'#acbac3');rodGrad.addColorStop(1,'#475762');
        ctx.fillStyle='rgba(36,50,60,.16)';ctx.beginPath();ctx.ellipse(rodX, vesselBottom+10,footW*.7,8,0,0,Math.PI*2);ctx.fill();
        const footGrad=ctx.createLinearGradient(0,vesselBottom-13,0,vesselBottom+8);
        footGrad.addColorStop(0,'#647783');footGrad.addColorStop(1,'#263943');
        ctx.fillStyle=footGrad;ctx.beginPath();ctx.roundRect(rodX-footW/2,vesselBottom-11,footW,17,5);ctx.fill();
        ctx.fillStyle=rodGrad;ctx.beginPath();ctx.roundRect(rodX-4,12,9,vesselBottom-17,4);ctx.fill();
        ctx.fillStyle='#526571';ctx.beginPath();ctx.roundRect(rodX-8,12,centerX-rodX+13,9,3);ctx.fill();
        ctx.fillStyle='#dce6eb';ctx.fillRect(rodX,14,centerX-rodX,2);
        ctx.fillStyle='#334856';ctx.beginPath();ctx.roundRect(rodX-11,8,23,20,4);ctx.fill();
        ctx.fillStyle='#96aab5';ctx.beginPath();ctx.arc(rodX-5,18,3,0,Math.PI*2);ctx.fill();
      }
      // Beaker back and foot shadow.
      ctx.fillStyle='rgba(34,62,79,.16)';ctx.beginPath();ctx.ellipse(centerX,vesselBottom+5,vesselW*.57,8,0,0,Math.PI*2);ctx.fill();
      const glass=ctx.createLinearGradient(vesselLeft,0,vesselRight,0);
      glass.addColorStop(0,'rgba(126,177,196,.26)');glass.addColorStop(.12,'rgba(255,255,255,.78)');
      glass.addColorStop(.3,'rgba(225,245,251,.23)');glass.addColorStop(.82,'rgba(237,248,250,.34)');glass.addColorStop(1,'rgba(100,153,177,.28)');
      ctx.fillStyle=glass;ctx.beginPath();ctx.roundRect(vesselLeft,glassTop,vesselW,vesselBottom-glassTop,[0,0,glassRadius,glassRadius]);ctx.fill();
      ctx.strokeStyle='rgba(65,108,129,.48)';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(centerX,glassTop,vesselW/2,7,0,0,Math.PI*2);ctx.stroke();

      const normToY = (n: number): number => vesselTop + n * vesselH;
      const surfaceY = normToY(stepRes.surfaceYNorm);

      // Liquid level stays horizontal and calibrated to the scale; depth is illustrative.
      ctx.save();
      ctx.beginPath();ctx.roundRect(vesselLeft+2,glassTop,vesselW-4,vesselBottom-glassTop-1,[0,0,glassRadius,glassRadius]);ctx.clip();
      const fluid=ctx.createLinearGradient(0,surfaceY,0,vesselBottom);
      fluid.addColorStop(0,curLiquid.color);fluid.addColorStop(1,curLiquid.surfaceColor);
      ctx.fillStyle=fluid;ctx.fillRect(vesselLeft+2,surfaceY,vesselW-4,vesselBottom-surfaceY);
      const glint=ctx.createLinearGradient(vesselLeft,0,vesselRight,0);
      glint.addColorStop(0,'rgba(255,255,255,.26)');glint.addColorStop(.19,'rgba(255,255,255,.02)');glint.addColorStop(.8,'rgba(255,255,255,.02)');glint.addColorStop(1,'rgba(15,70,100,.15)');
      ctx.fillStyle=glint;ctx.fillRect(vesselLeft+2,surfaceY,vesselW-4,vesselBottom-surfaceY);
      ctx.fillStyle=curLiquid.color;ctx.beginPath();ctx.ellipse(centerX,surfaceY,vesselW/2-3,4.5,0,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle=curLiquid.surfaceColor;ctx.lineWidth=1.7;ctx.beginPath();ctx.moveTo(vesselLeft+3,surfaceY);ctx.lineTo(vesselRight-3,surfaceY);ctx.stroke();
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

        // Handheld digital dynamometer, backlit instrument display.
        const housing=ctx.createLinearGradient(0,dynaY,0,dynaY+dynaH);
        housing.addColorStop(0,'#536776');housing.addColorStop(.28,'#354c59');housing.addColorStop(1,'#203540');
        ctx.fillStyle=housing;ctx.strokeStyle='#203641';ctx.lineWidth=1;
        ctx.beginPath();ctx.roundRect(centerX-dynaW/2,dynaY+5,dynaW,dynaH,8);ctx.fill();ctx.stroke();
        ctx.fillStyle='#c5d7dd';ctx.beginPath();ctx.roundRect(centerX-dynaW/2+7,dynaY+24,dynaW-14,27,4);ctx.fill();
        ctx.fillStyle='#d6e1e6';ctx.font='600 8.8px system-ui, sans-serif';ctx.textAlign='center';
        ctx.fillText('ДИНАМОМЕТР',centerX,dynaY+18);
        ctx.fillStyle='#173643';ctx.font='700 16px ui-monospace, Consolas, monospace';
        ctx.fillText(`${stepRes.forces.dynamometerN.toFixed(2)} Н`,centerX,dynaY+43);
        ctx.fillStyle='#7dbd92';ctx.beginPath();ctx.arc(centerX+dynaW/2-9,dynaY+13,2,0,Math.PI*2);ctx.fill();
        ctx.restore();
      }

      // Bevel and material tone make the body look like a physical specimen.
      ctx.save();
      const sample=ctx.createLinearGradient(bodyX,bodyY,bodyX+bodyW,bodyY+bodyH*.16);
      sample.addColorStop(0,curMaterial.strokeColor);sample.addColorStop(.18,curMaterial.fillColor);
      sample.addColorStop(.55,curMaterial.fillColor);sample.addColorStop(1,curMaterial.strokeColor);
      ctx.fillStyle=sample;ctx.strokeStyle=curMaterial.strokeColor;ctx.lineWidth=1.5;
      ctx.beginPath();ctx.roundRect(bodyX,bodyY,bodyW,bodyH,Math.min(5,bodyW*.2));ctx.fill();ctx.stroke();
      ctx.strokeStyle='rgba(255,255,255,.64)';ctx.lineWidth=1;ctx.beginPath();
      ctx.moveTo(bodyX+3,bodyY+bodyH-4);ctx.lineTo(bodyX+3,bodyY+4);ctx.lineTo(bodyX+bodyW-4,bodyY+4);ctx.stroke();
      // Visible water tint on the submerged portion of the specimen.
      if (surfaceY < bodyY+bodyH) {
        ctx.save();ctx.beginPath();ctx.roundRect(bodyX,bodyY,bodyW,bodyH,Math.min(5,bodyW*.2));ctx.clip();
        ctx.globalAlpha=.28;ctx.fillStyle=curLiquid.surfaceColor;
        ctx.fillRect(bodyX,Math.max(surfaceY,bodyY),bodyW,bodyY+bodyH-Math.max(surfaceY,bodyY));ctx.restore();
      }
      ctx.fillStyle='#20343e';ctx.font='700 11px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
      const labelY=bodyW>=85 ? bodyCenterY-8 : bodyY-22;
      const labelX=bodyW>=85 ? centerX : Math.min(vesselRight+44,width-49);
      const specimenInfoY=glassTop+29;
      const actualLabelY=bodyW>=85 ? labelY : (Math.abs(surfaceY-specimenInfoY)<37 ? specimenInfoY+52 : specimenInfoY);
      ctx.fillStyle='#20343e';ctx.fillText(curMaterial.name,labelX,actualLabelY,Math.max(68,Math.min(95,width-labelX+45)));
      ctx.font='600 10.5px ui-monospace, Consolas, monospace';
      ctx.fillText(`${curParams.bodyVolumeCm3} см³`,labelX,actualLabelY+15);
      ctx.restore();

      // 4. Glass vessel walls & graduated ml scale
      ctx.save();
      ctx.strokeStyle = '#587b8b';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(vesselLeft,glassTop);
      ctx.lineTo(vesselLeft,vesselBottom-glassRadius);
      ctx.quadraticCurveTo(vesselLeft,vesselBottom,vesselLeft+glassRadius,vesselBottom);
      ctx.lineTo(vesselRight-glassRadius,vesselBottom);
      ctx.quadraticCurveTo(vesselRight,vesselBottom,vesselRight,vesselBottom-glassRadius);
      ctx.lineTo(vesselRight,glassTop);ctx.stroke();
      ctx.strokeStyle='rgba(255,255,255,.88)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(vesselLeft+5,glassTop+10);ctx.lineTo(vesselLeft+5,vesselBottom-13);ctx.stroke();
      ctx.strokeStyle='rgba(68,117,140,.58)';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(centerX,glassTop,vesselW/2,7,0,0,Math.PI*2);ctx.stroke();
      // Pouring lip and glass reflection without changing measurement geometry.
      ctx.strokeStyle='rgba(255,255,255,.85)';ctx.beginPath();ctx.ellipse(centerX,glassTop,vesselW/2-3,4,0,0,Math.PI*2);ctx.stroke();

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
        ctx.moveTo(vesselLeft+8, y);
        ctx.lineTo(vesselLeft + (isMajor ? 21 : 15), y);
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
      ctx.fillText(`◄ ${liquidLevelMl.toFixed(0)} мл`, Math.min(vesselRight + 8,width-68), surfaceY);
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
          compact ? width - 105 : vesselRight + 12,
          compact ? 84 : Math.min(vesselBottom - 26, Math.max(surfaceY + 22, bodyCenterY + 12))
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
            compact ? 8 : Math.max(10, vesselLeft - 80 - faPillW),
            compact ? 84 : Math.max(vesselTop + 20, bodyCenterY - 24)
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
