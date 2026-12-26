import React, { useEffect, useRef } from 'react';
import { type PhotoelectricParams, type PhotoelectricResult } from '../../physics/photoelectric';

interface PhotoelectricCanvasProps {
  params: PhotoelectricParams;
  result: PhotoelectricResult;
  timeScale: number;
  isPaused: boolean;
  showLabels: boolean;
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
  showLabels,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const paramsRef = useRef(params);
  const resultRef = useRef(result);
  const timeScaleRef = useRef(timeScale);
  const isPausedRef = useRef(isPaused);
  const labelsRef = useRef(showLabels);

  useEffect(() => {
    paramsRef.current = params;
    resultRef.current = result;
    timeScaleRef.current = timeScale;
    isPausedRef.current = isPaused;
    labelsRef.current = showLabels;
  }, [params, result, timeScale, isPaused, showLabels]);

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
      if (labelsRef.current) {
        ctx.fillText('Катод (К)', cathX, plateBot + 18);
        ctx.fillText('Анод (А)', anodeX, plateBot + 18);
      }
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
        const electronCount = Math.max(4, Math.round((cur.intensityPct / 100) * 12));
        // Schematic trajectories: some electrons reach the anode even under a
        // retarding voltage, while the rest turn back toward the cathode.
        // Positive voltage accelerates all emitted electrons; finite collection
        // efficiency is built into the simplified current-vs-voltage curve.
        const collected = cur.voltageV >= 0 ? electronCount
          : res.collectionFraction > 0 ? Math.max(1, Math.min(electronCount - 1, Math.round(electronCount * res.collectionFraction))) : 0;
        ctx.save();
        ctx.fillStyle = '#059669';
        for (let i = 0; i < electronCount; i++) {
          const t = (phaseRef.current + i / electronCount) % 1;
          const reachesAnode = i < collected;
          const turnFraction = Math.min(0.92, Math.max(0.04,
            res.stoppingVoltageV * (0.3 + 0.6 * (i + 1) / electronCount) / Math.max(0.05, -cur.voltageV)));
          const travel = reachesAnode ? t : turnFraction * (1 - (2 * t - 1) ** 2);
          const ex = cathX + 5 + (anodeX - cathX - 5) * travel;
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

      // Status caption distinguishes source off from insufficient photon energy.
      if (labelsRef.current) {
        ctx.save();
        ctx.font = '700 11.5px system-ui, sans-serif';
        ctx.fillStyle = res.hasEmission ? '#059669' : '#DC2626';
        ctx.textAlign = 'center';
        ctx.fillText(
          cur.intensityPct === 0 ? 'Источник света выключен'
            : !res.hasEmission ? 'Энергии фотона недостаточно'
            : res.currentMa === 0 ? (width < 380 ? 'Фотоэмиссия есть, ток равен 0' : 'Фотоэмиссия есть, анодный ток отсутствует')
            : (width < 380 ? 'Электроны достигают анода' : 'Фотоэмиссия есть, часть электронов достигает анода'),
          width / 2, 22, width - 24
        );
        ctx.restore();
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
      <canvas ref={canvasRef} className="block h-full w-full" role="img" aria-label="Фотоэлемент: фотоны падают на катод, электроны движутся к аноду" />
    </div>
  );
};
