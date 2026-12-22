import React, { useEffect, useRef } from 'react';
import { CANVAS_PALETTES, type DesignThemeId } from '../types/theme';

interface LiveOscilloscopeProps {
  theme: DesignThemeId;
  samples: number[];
  equilibriumCm: number;
  amplitudeCm: number;
}

export const LiveOscilloscope: React.FC<LiveOscilloscopeProps> = ({
  theme,
  samples,
  equilibriumCm,
  amplitudeCm,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = container.getBoundingClientRect();
    const width = Math.max(220, Math.floor(rect.width));
    const height = 112;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const palette = CANVAS_PALETTES[theme];

    ctx.fillStyle = palette.background;
    ctx.fillRect(0, 0, width, height);

    const padLeft = 36;
    const padRight = 12;
    const padTop = 14;
    const padBottom = 16;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    // Grid lines
    ctx.strokeStyle = palette.gridLine;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = padTop + (i / 4) * plotH;
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(width - padRight, y);
      ctx.stroke();
    }

    const maxSpan = Math.max(20, Math.ceil((equilibriumCm + amplitudeCm + 4) / 5) * 5);

    // Y-axis labels
    ctx.fillStyle = palette.rulerText;
    ctx.font = '500 10px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('0', padLeft - 6, padTop);
    ctx.fillText(`${(maxSpan / 2).toFixed(0)}`, padLeft - 6, padTop + plotH / 2);
    ctx.fillText(`${maxSpan}`, padLeft - 6, padTop + plotH);

    // Equilibrium dashed line
    const eqNorm = Math.min(1, Math.max(0, equilibriumCm / maxSpan));
    const eqY = padTop + eqNorm * plotH;
    ctx.save();
    ctx.strokeStyle = palette.equilibriumLine;
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(padLeft, eqY);
    ctx.lineTo(width - padRight, eqY);
    ctx.stroke();
    ctx.restore();

    // Waveform
    if (samples.length > 1) {
      ctx.save();
      ctx.strokeStyle = palette.springStroke;
      ctx.lineWidth = 2.2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < samples.length; i++) {
        const x = padLeft + (i / Math.max(1, samples.length - 1)) * plotW;
        const norm = Math.min(1, Math.max(0, samples[i] / maxSpan));
        const y = padTop + norm * plotH;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }
  }, [theme, samples, equilibriumCm, amplitudeCm]);

  return (
    <div ref={containerRef} className="w-full overflow-hidden rounded-lg">
      <canvas ref={canvasRef} className="block w-full" />
    </div>
  );
};
