import React, { useEffect, useRef } from 'react';
import { type GasMetrics } from '../../physics/gasLaws';

interface GasLawsCanvasProps {
  metrics: GasMetrics;
  timeScale: number;
  isPaused: boolean;
  showOverlay: boolean;
}

interface Molecule {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

function createInitialMolecules(): Molecule[] {
  return Array.from({ length: 85 }, () => {
    const ang = Math.random() * Math.PI * 2;
    return {
      x: 0.04 + Math.random() * 0.92,
      y: 0.04 + Math.random() * 0.92,
      vx: Math.cos(ang),
      vy: Math.sin(ang),
    };
  });
}

export const GasLawsCanvas: React.FC<GasLawsCanvasProps> = ({
  metrics,
  timeScale,
  isPaused,
  showOverlay,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const metricsRef = useRef(metrics);
  const timeScaleRef = useRef(timeScale);
  const overlayRef = useRef(showOverlay);
  const isPausedRef = useRef(isPaused);

  useEffect(() => {
    metricsRef.current = metrics;
    timeScaleRef.current = timeScale;
    isPausedRef.current = isPaused;
    overlayRef.current = showOverlay;
  }, [metrics, timeScale, isPaused, showOverlay]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const molecules = createInitialMolecules();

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

    const render = (now: number): void => {
      const realDt = Math.min((now - lastTime) / 1000, 0.033);
      lastTime = now;

      const cur = metricsRef.current;
      const speedFactor = Math.sqrt(cur.temperatureK / 300) * 0.65;

      if (!isPausedRef.current) {
        const dt = realDt * timeScaleRef.current * speedFactor;
        for (const m of molecules) {
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          if (m.x < 0.02) {
            m.x = 0.02;
            m.vx = Math.abs(m.vx);
          } else if (m.x > 0.98) {
            m.x = 0.98;
            m.vx = -Math.abs(m.vx);
          }
          if (m.y < 0.02) {
            m.y = 0.02;
            m.vy = Math.abs(m.vy);
          } else if (m.y > 0.98) {
            m.y = 0.98;
            m.vy = -Math.abs(m.vy);
          }
        }
      }

      // 1. Background + Grid
      ctx.fillStyle = '#12161e';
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

      // 2. Cylinder Geometry
      const cylW = Math.min(220, Math.round(width * 0.44));
      const cylLeft = Math.round(width * 0.44 - cylW / 2);
      const cylRight = cylLeft + cylW;
      const cylBottom = height - 42;
      const maxCylH = height - 104;

      const volFrac = Math.min(1, Math.max(0.12, cur.volumeL / 3.0));
      const gasH = Math.round(volFrac * maxCylH);
      const pistonY = cylBottom - gasH;

      // Thermal tint (blue at 250K -> red-orange at 600K)
      const tNorm = Math.min(1, Math.max(0, (cur.temperatureK - 250) / 350));
      const rCol = Math.round(14 + tNorm * 220);
      const gCol = Math.round(165 - tNorm * 80);
      const bCol = Math.round(233 - tNorm * 190);

      // Gas chamber fill
      ctx.save();
      ctx.fillStyle = `rgba(${rCol}, ${gCol}, ${bCol}, 0.12)`;
      ctx.fillRect(cylLeft + 3, pistonY, cylW - 6, gasH);

      // Molecules
      ctx.fillStyle = `rgb(${rCol}, ${gCol}, ${bCol})`;
      for (const [index,m] of molecules.entries()) {
        const mx = cylLeft + 8 + m.x * (cylW - 16);
        const my = pistonY + 8 + m.y * Math.max(12, gasH - 16);
        ctx.beginPath();
        ctx.arc(mx, my, 3.2, 0, Math.PI * 2);
        ctx.fill();
        if (overlayRef.current && index < 12) {
          const direction = Math.atan2(m.vy * Math.max(12,gasH-16), m.vx * (cylW-16));
          const length = 17;
          ctx.save();
          ctx.translate(mx,my);
          ctx.rotate(direction);
          ctx.beginPath();
          ctx.moveTo(0,0);
          ctx.lineTo(length,0);
          ctx.lineTo(length-5,-3);
          ctx.moveTo(length,0);
          ctx.lineTo(length-5,3);
          ctx.strokeStyle = '#cbdcf6';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();

      // Piston head + rod
      ctx.save();
      ctx.fillStyle = '#b4c2d6';
      ctx.fillRect(cylLeft + 3, pistonY - 14, cylW - 6, 14);
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(cylLeft + cylW / 2 - 6, 26, 12, pistonY - 40);
      ctx.restore();

      // Cylinder walls
      ctx.save();
      ctx.strokeStyle = '#b9c5d7';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cylLeft, cylBottom - maxCylH - 14);
      ctx.lineTo(cylLeft, cylBottom);
      ctx.lineTo(cylRight, cylBottom);
      ctx.lineTo(cylRight, cylBottom - maxCylH - 14);
      ctx.stroke();
      ctx.restore();

      // 3. Manometer & Thermometer on the right
      const gaugeX = cylRight + Math.min(82, Math.round((width - cylRight) * 0.52));
      if (gaugeX + 38 < width) {
        // Manometer
        const manoY = 95;
        ctx.save();
        ctx.fillStyle = '#222936';
        ctx.strokeStyle = '#61bbff';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(gaugeX, manoY, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#a1aec1';
        ctx.font = '700 9.5px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('МАНОМЕТР', gaugeX, manoY - 12);
        ctx.fillStyle = '#83ccff';
        ctx.font = '700 12px ui-monospace, Consolas, monospace';
        ctx.fillText(`${cur.pressureKpa.toFixed(1)}`, gaugeX, manoY + 4);
        ctx.font = '600 9.5px system-ui, sans-serif';
        ctx.fillText('кПа', gaugeX, manoY + 18);

        // Thermometer
        const thermY = 195;
        ctx.fillStyle = '#222936';
        ctx.strokeStyle = '#ff7277';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(gaugeX - 34, thermY - 24, 68, 48, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#a1aec1';
        ctx.font = '700 9.5px system-ui, sans-serif';
        ctx.fillText('ТЕРМОМЕТР', gaugeX, thermY - 10);
        ctx.fillStyle = '#ff7277';
        ctx.font = '700 12px ui-monospace, Consolas, monospace';
        ctx.fillText(`${cur.temperatureK.toFixed(0)} K`, gaugeX, thermY + 8);
        ctx.restore();
      }

      // Volume label
      ctx.save();
      ctx.fillStyle = '#ebeff7';
      ctx.font = '700 11.5px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`V = ${cur.volumeL.toFixed(2)} л`, cylLeft + cylW / 2, cylBottom + 20);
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
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
};
