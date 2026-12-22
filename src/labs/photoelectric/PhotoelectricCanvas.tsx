import React, { useEffect, useRef } from 'react';
import { type PhotoelectricParams, type PhotoelectricResult } from '../../physics/photoelectric';

interface PhotoelectricCanvasProps {
  params: PhotoelectricParams;
  result: PhotoelectricResult;
  timeScale: number;
  isPaused: boolean;
}

function wavelengthToColor(nm: number): string {
  if (nm < 380) return '#7C3AED'; // UV indicator
  if (nm < 450) return '#2563EB';
  if (nm < 495) return '#0284C7';
  if (nm < 570) return '#059669';
  if (nm < 620) return '#D97706';
  return '#DC2626';
}

export const PhotoelectricCanvas: React.FC<PhotoelectricCanvasProps> = ({
  params,
  result,
  timeScale,
  isPaused,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const paramsRef = useRef(params);
  const resultRef = useRef(result);
  const timeScaleRef = useRef(timeScale);
  const isPausedRef = useRef(isPaused);

  useEffect(() => {
    paramsRef.current = params;
    resultRef.current = result;
    timeScaleRef.current = timeScale;
    isPausedRef.current = isPaused;
  }, [params, result, timeScale, isPaused]);

  const phaseRef = useRef(0);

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
      const realDt = Math.min((now - lastTime) / 1000, 0.033);
      lastTime = now;

      if (!isPausedRef.current) {
        phaseRef.current = (phaseRef.current + realDt * 0.75 * timeScaleRef.current) % 1;
      }

      const cur = paramsRef.current;
      const res = resultRef.current;
      const photonColor = wavelengthToColor(cur.wavelengthNm);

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

      // Vacuum Tube
      const tubeW = Math.min(340, width - 64);
      const tubeH = 170;
      const tubeX = Math.round((width - tubeW) / 2);
      const tubeY = 76;

      ctx.save();
      ctx.fillStyle = 'rgba(241, 245, 249, 0.65)';
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(tubeX, tubeY, tubeW, tubeH, 70);
      ctx.fill();
      ctx.stroke();

      // Cathode (left) & Anode (right)
      const cathX = tubeX + 54;
      const anodeX = tubeX + tubeW - 54;
      const plateTop = tubeY + 34;
      const plateBot = tubeY + tubeH - 34;

      ctx.strokeStyle = '#0284C7';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(cathX, plateTop);
      ctx.lineTo(cathX, plateBot);
      ctx.stroke();

      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(anodeX, plateTop);
      ctx.lineTo(anodeX, plateBot);
      ctx.stroke();

      ctx.fillStyle = '#0F172A';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Катод (К)', cathX, plateBot + 18);
      ctx.fillText('Анод (А)', anodeX, plateBot + 18);
      ctx.restore();

      // Incident Photons hitting Cathode
      const photonCount = Math.max(1, Math.round((cur.intensityPct / 100) * 6));
      if (cur.intensityPct > 0) {
        ctx.save();
        ctx.fillStyle = photonColor;
        for (let i = 0; i < photonCount; i++) {
          const t = (phaseRef.current + i / photonCount) % 1;
          const startX = tubeX + tubeW * 0.45;
          const startY = 20;
          const endX = cathX + 4;
          const endY = plateTop + 18 + (i % 3) * 26;
          const px = startX + (endX - startX) * t;
          const py = startY + (endY - startY) * t;
          ctx.beginPath();
          ctx.arc(px, py, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Emitted Electrons (if E_gamma >= A)
      if (res.hasEmission) {
        const reachFrac =
          cur.voltageV <= -res.stoppingVoltageV
            ? 0.08
            : cur.voltageV < 0
              ? Math.max(0.15, 1 + cur.voltageV / Math.max(0.1, res.stoppingVoltageV))
              : 1.0;

        const electronCount = Math.max(2, Math.round((cur.intensityPct / 100) * 8));
        ctx.save();
        ctx.fillStyle = '#059669';
        for (let i = 0; i < electronCount; i++) {
          const t = (phaseRef.current + i / electronCount) % 1;
          const travel = t <= 0.5 ? t * 2 : reachFrac < 1 ? (1 - t) * 2 : t;
          const ex = cathX + 6 + (anodeX - cathX - 12) * Math.min(1, travel * reachFrac);
          const ey = plateTop + 14 + ((i * 23) % (plateBot - plateTop - 28));
          ctx.beginPath();
          ctx.arc(ex, ey, 3.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Bottom Ammeter & Voltage readout
      const meterY = tubeY + tubeH + 56;
      ctx.save();
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#0284C7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(width / 2 - 115, meterY - 22, 105, 44, 8);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#059669';
      ctx.beginPath();
      ctx.roundRect(width / 2 + 10, meterY - 22, 105, 44, 8);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#64748B';
      ctx.font = '700 9.5px system-ui, sans-serif';
      ctx.fillText('ТОК (мА)', width / 2 - 62, meterY - 7);
      ctx.fillText('НАПРЯЖЕНИЕ (В)', width / 2 + 62, meterY - 7);

      ctx.font = '700 13px ui-monospace, Consolas, monospace';
      ctx.fillStyle = '#0369A1';
      ctx.fillText(`${res.currentMa.toFixed(2)}`, width / 2 - 62, meterY + 11);
      ctx.fillStyle = '#059669';
      ctx.fillText(`${cur.voltageV.toFixed(2)}`, width / 2 + 62, meterY + 11);
      ctx.restore();

      // Status caption
      ctx.save();
      ctx.font = '700 11.5px system-ui, sans-serif';
      ctx.fillStyle = res.hasEmission ? '#059669' : '#DC2626';
      ctx.textAlign = 'left';
      ctx.fillText(
        res.hasEmission
          ? `Фотоэффект активен (Eγ = ${res.photonEnergyEv.toFixed(2)} эВ ≥ A)`
          : `Нет фотоэффекта (Eγ = ${res.photonEnergyEv.toFixed(2)} эВ < A)`,
        14,
        22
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
    <div ref={containerRef} className="relative h-full min-h-[370px] w-full select-none overflow-hidden">
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
};
