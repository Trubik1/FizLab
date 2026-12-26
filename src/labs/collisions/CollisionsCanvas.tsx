import React, { useEffect, useRef } from 'react';
import { type CollisionParams, stepCollision, COLLISION_CART_WIDTH_M, collisionRunId } from '../../physics/collisions';
import { labAudio } from '../../utils/sound';

export interface CollisionTelemetry {
  x1M: number;
  x2M: number;
  v1Ms: number;
  v2Ms: number;
  collided: boolean;
  runId: string;
}

interface CollisionsCanvasProps {
  params: CollisionParams;
  showVectors: boolean;
  timeScale: number;
  isPaused: boolean;
  resetSignal: number;
  onTelemetry?: (data: CollisionTelemetry) => void;
}

function drawMomentumArrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  p: number,
  color: string,
  label: string
): void {
  if (Math.abs(p) < 0.05) return;
  const dx = Math.sign(p) * Math.min(85, Math.max(16, Math.abs(p) * 24));
  const x2 = x + dx;
  const head = 8;
  const dir = Math.sign(dx);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x2, y);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y);
  ctx.lineTo(x2 - dir * head, y - 5);
  ctx.lineTo(x2 - dir * head, y + 5);
  ctx.closePath();
  ctx.fill();

  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + dx / 2, y - 10);
  ctx.restore();
}

export const CollisionsCanvas: React.FC<CollisionsCanvasProps> = ({
  params,
  showVectors,
  timeScale,
  isPaused,
  resetSignal,
  onTelemetry,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const paramsRef = useRef(params);
  const showVecRef = useRef(showVectors);
  const timeScaleRef = useRef(timeScale);
  const isPausedRef = useRef(isPaused);
  const onTelRef = useRef(onTelemetry);

  useEffect(() => {
    paramsRef.current = params;
    showVecRef.current = showVectors;
    timeScaleRef.current = timeScale;
    isPausedRef.current = isPaused;
    onTelRef.current = onTelemetry;
  }, [params, showVectors, timeScale, isPaused, onTelemetry]);

  const runId = useRef(collisionRunId(params, resetSignal));
  const afterTimeRef = useRef(0);
  const simRef = useRef({
    x1M: -1.4,
    x2M: 0.8,
    v1Ms: params.u1Ms,
    v2Ms: params.u2Ms,
    collided: false,
  });

  useEffect(() => {
    const nextRun = collisionRunId(paramsRef.current, resetSignal);
    if (nextRun === runId.current) return;
    runId.current = nextRun;
    afterTimeRef.current = 0;
    simRef.current = {
      x1M: -1.4,
      x2M: 0.8,
      v1Ms: paramsRef.current.u1Ms,
      v2Ms: paramsRef.current.u2Ms,
      collided: false,
    };
  }, [resetSignal, params.u1Ms, params.u2Ms, params.m1Kg, params.m2Kg, params.restitution]);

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
    let lastTel = 0;

    const render = (now: number): void => {
      const realDt = Math.min((now - lastTime) / 1000, 0.033);
      lastTime = now;

      const cur = paramsRef.current;
      const willCollide = cur.u1Ms > cur.u2Ms;
      let s = simRef.current;
      if (!isPausedRef.current && afterTimeRef.current < 0.8) {
        const dt = realDt * timeScaleRef.current;
        const next = stepCollision(s, cur, dt);
        if (!s.collided && next.collided) labAudio.playClick();
        if (next.collided || !willCollide) afterTimeRef.current += dt;
        simRef.current = s = next;
      }
      if (now - lastTel > 55 && onTelRef.current) {
        lastTel = now;
        onTelRef.current({ ...s, runId: runId.current });
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);

      const gridStep = 24;
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += gridStep) {
        ctx.strokeStyle = x % (gridStep * 4) === 0 ? 'rgba(148,163,184,0.22)' : 'rgba(148,163,184,0.1)';
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += gridStep) {
        ctx.strokeStyle = y % (gridStep * 4) === 0 ? 'rgba(148,163,184,0.22)' : 'rgba(148,163,184,0.1)';
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      const railY = Math.round(height * 0.65);
      const pxPerM = (width - 64) / Math.max(3.0, Math.abs(s.x2M - s.x1M) + 2.1);
      const centerM = (s.x1M + s.x2M) / 2;
      const originX = Math.round(width * 0.5) - centerM * pxPerM;
      const mToX = (m: number): number => originX + m * pxPerM;

      // Rail
      ctx.fillStyle = '#334155';
      ctx.fillRect(20, railY, width - 40, 8);

      // Draw carts
      const drawCart = (
        xM: number,
        massKg: number,
        velMs: number,
        fill: string,
        stroke: string,
        label: string
      ): void => {
        const cx = mToX(xM);
        const w = COLLISION_CART_WIDTH_M * pxPerM;
        const h = 38;
        const left = cx - w / 2;
        const top = railY - h - 8;

        ctx.save();
        ctx.fillStyle = fill;
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(left, top, w, h, 6);
        ctx.fill();
        ctx.stroke();

        // Wheels
        ctx.fillStyle = '#1E293B';
        ctx.beginPath();
        const wheelRadius = Math.min(5, w * 0.10);
        ctx.arc(left + w * 0.2, railY - 4, wheelRadius, 0, Math.PI * 2);
        ctx.arc(left + w * 0.8, railY - 4, wheelRadius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#0F172A';
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        if (w > 18) ctx.fillText(label, cx, top + 23);
        const laneX = label === 'Т1' ? width * 0.25 : width * 0.75;
        ctx.fillStyle = stroke;
        ctx.fillText(`${label}: m=${massKg.toFixed(1)} кг`, laneX, 63);
        ctx.font = '600 10.5px ui-monospace, Consolas, monospace';
        ctx.fillText(`v=${velMs.toFixed(2)} м/с`, laneX, 80);

        if (showVecRef.current) {
          drawMomentumArrow(
            ctx,
            cx,
            top - (label === "Т1" ? 24 : 53),
            massKg * velMs,
            stroke,
            `p=${(massKg * velMs).toFixed(2)}`
          );
        }
        ctx.restore();
      };

      drawCart(s.x1M, cur.m1Kg, s.v1Ms, '#E0F2FE', '#0284C7', 'Т1');
      drawCart(s.x2M, cur.m2Kg, s.v2Ms, '#D1FAE5', '#059669', 'Т2');

      ctx.save();
      ctx.fillStyle = s.collided ? '#059669' : '#475569';
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        s.collided ? 'Соударение произошло (после)' : willCollide ? 'Движение до столкновения' : 'Тележки не столкнутся',
        16,
        24
      );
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
    <div ref={containerRef} className="relative h-full min-h-[340px] w-full select-none overflow-hidden">
      <canvas role="img" aria-label="Две тележки на горизонтальной направляющей, их движение и столкновение" ref={canvasRef} className="block h-full w-full" />
    </div>
  );
};
