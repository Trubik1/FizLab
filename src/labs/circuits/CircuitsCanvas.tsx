import React, { useEffect, useRef } from 'react';
import { type CircuitMetrics, type CircuitParams } from '../../physics/circuits';
import { labAudio } from '../../utils/sound';

interface CircuitsCanvasProps {
  params: CircuitParams;
  metrics: CircuitMetrics;
  showVectors: boolean;
  hideSourceLabels?: boolean;
  onToggleSwitch: () => void;
}

export const CircuitsCanvas: React.FC<CircuitsCanvasProps> = ({
  params,
  metrics,
  showVectors,
  hideSourceLabels = false,
  onToggleSwitch,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const paramsRef = useRef(params);
  const metricsRef = useRef(metrics);
  const showVecRef = useRef(showVectors);
  const hideSrcRef = useRef(hideSourceLabels);
  const toggleRef = useRef(onToggleSwitch);

  useEffect(() => {
    paramsRef.current = params;
    metricsRef.current = metrics;
    showVecRef.current = showVectors;
    hideSrcRef.current = hideSourceLabels;
    toggleRef.current = onToggleSwitch;
  }, [params, metrics, showVectors, hideSourceLabels, onToggleSwitch]);

  const switchPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const phaseRef = useRef<number>(0);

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

    const render = (now: number): void => {
      const dt = Math.min((now - lastTime) / 1000, 0.033);
      lastTime = now;

      const cur = paramsRef.current;
      const met = metricsRef.current;

      if (cur.isClosed && met.currentA > 0) {
        phaseRef.current = (phaseRef.current + dt * Math.min(0.55, 0.08 + met.currentA * 0.055)) % 1;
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

      // Main circuit loop rectangle
      const padX = Math.max(54, Math.round(width * 0.16));
      const left = padX;
      const right = width - padX;
      const top = 68;
      const bottom = height - 64;
      const midX = Math.round((left + right) / 2);
      const midY = Math.round((top + bottom) / 2);

      // Wires
      ctx.save();
      ctx.strokeStyle = met.isShortCircuit ? '#ff7277' : '#b9c5d7';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(left, top);
      ctx.lineTo(right, top);
      ctx.lineTo(right, bottom);
      ctx.lineTo(left, bottom);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();

      // Animated current dots
      if (showVecRef.current && cur.isClosed && met.currentA > 0) {
        const perimeter = 2 * (right - left) + 2 * (bottom - top);
        const dotCount = 14;
        ctx.save();
        ctx.fillStyle = met.isShortCircuit ? '#EF4444' : '#61bbff';
        for (let i = 0; i < dotCount; i++) {
          const d = ((i / dotCount + phaseRef.current) % 1) * perimeter;
          let x = left;
          let y = top;
          const w = right - left;
          const h = bottom - top;
          if (d < w) {
            x = left + d;
            y = top;
          } else if (d < w + h) {
            x = right;
            y = top + (d - w);
          } else if (d < 2 * w + h) {
            x = right - (d - w - h);
            y = bottom;
          } else {
            x = left;
            y = bottom - (d - 2 * w - h);
          }
          ctx.beginPath();
          ctx.arc(x, y, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 2. Battery (left branch)
      ctx.save();
      ctx.fillStyle = '#283243';
      ctx.fillRect(left - 22, midY - 34, 44, 68);

      // Long positive plate, short negative plate
      ctx.strokeStyle = '#ff7277';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(left - 18, midY - 10);
      ctx.lineTo(left + 18, midY - 10);
      ctx.stroke();

      ctx.strokeStyle = '#ebeff7';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(left - 10, midY + 10);
      ctx.lineTo(left + 10, midY + 10);
      ctx.stroke();

      ctx.fillStyle = '#ff7277';
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('+', left - 24, midY - 10);

      ctx.fillStyle = '#ebeff7';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.fillText(
        hideSrcRef.current ? 'Источник (ℰ, r)' : `ℰ=${cur.emfV}В, r=${cur.internalResistanceOhm}Ом`,
        left + 44,
        midY - 22
      );
      ctx.restore();

      // 3. Switch (bottom branch)
      const swX = midX - 50;
      switchPosRef.current = { x: swX, y: bottom };
      ctx.save();
      ctx.fillStyle = '#283243';
      ctx.fillRect(swX - 24, bottom - 16, 48, 32);

      ctx.fillStyle = '#61bbff';
      ctx.beginPath();
      ctx.arc(swX - 18, bottom, 4, 0, Math.PI * 2);
      ctx.arc(swX + 18, bottom, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = cur.isClosed ? '#54d8af' : '#ff7277';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(swX - 18, bottom);
      if (cur.isClosed) {
        ctx.lineTo(swX + 18, bottom);
      } else {
        ctx.lineTo(swX + 14, bottom - 18);
      }
      ctx.stroke();

      ctx.fillStyle = '#b9c5d7';
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(cur.isClosed ? 'Ключ (замкнут)' : 'Ключ (разомкнут)', swX, bottom + 22);
      ctx.restore();

      // 4. Ammeter (top-left)
      const ammX = left + Math.round((right - left) * 0.35);
      ctx.save();
      ctx.fillStyle = '#222936';
      ctx.strokeStyle = '#61bbff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(ammX, top, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#83ccff';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('A', ammX, top - 6);
      ctx.font = '700 10.5px ui-monospace, Consolas, monospace';
      ctx.fillStyle = '#ebeff7';
      ctx.fillText(`${met.currentA.toFixed(2)}А`, ammX, top + 10);
      ctx.restore();

      // 5. Load Resistor + Lamp Indicator (right branch)
      const loadH = 68;
      const loadW = 30;
      ctx.save();
      ctx.fillStyle = met.isShortCircuit ? '#452930' : '#222936';
      ctx.strokeStyle = met.isShortCircuit ? '#ff7277' : '#b9c5d7';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(right - loadW / 2, midY - loadH / 2, loadW, loadH, 4);
      ctx.fill();
      ctx.stroke();

      // Thermal/Lamp glow indicator next to resistor
      const glowAlpha = met.isShortCircuit ? 0 : Math.min(1, met.loadPowerW / 12);
      ctx.fillStyle = met.isShortCircuit
        ? '#EF4444'
        : `rgba(245, 158, 11, ${0.15 + glowAlpha * 0.85})`;
      ctx.strokeStyle = met.isShortCircuit ? '#991B1B' : '#ffaf54';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(right + 34, midY, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ebeff7';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(
        met.isShortCircuit ? 'КЗ (R = 0 Ом)' : `R = ${cur.loadResistanceOhm.toFixed(1)} Ом`,
        right - 24,
        midY
      );
      ctx.restore();

      // 6. Voltmeter in parallel across load
      const voltX = right - 112;
      ctx.save();
      ctx.strokeStyle = '#a1aec1';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(right, midY - loadH / 2 - 18);
      ctx.lineTo(voltX, midY - loadH / 2 - 18);
      ctx.lineTo(voltX, midY + loadH / 2 + 18);
      ctx.lineTo(right, midY + loadH / 2 + 18);
      ctx.stroke();

      ctx.fillStyle = '#222936';
      ctx.strokeStyle = '#54d8af';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(voltX, midY, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#54d8af';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('V', voltX, midY - 6);
      ctx.font = '700 10.5px ui-monospace, Consolas, monospace';
      ctx.fillStyle = '#ebeff7';
      ctx.fillText(`${met.terminalVoltageV.toFixed(2)}В`, voltX, midY + 10);
      ctx.restore();

      // Hint
      ctx.save();
      ctx.fillStyle = '#b4c2d6';
      ctx.font = '500 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Нажмите на ключ внизу схемы, чтобы замкнуть/разомкнуть цепь', 14, 22);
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
    if (Math.hypot(x - switchPosRef.current.x, y - switchPosRef.current.y) < 36) {
      labAudio.playClick();
      toggleRef.current();
    }
  };

  return (
    <div ref={containerRef} className="relative h-full min-h-[370px] w-full select-none overflow-hidden">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        className="block h-full w-full cursor-pointer touch-none"
      />
    </div>
  );
};
