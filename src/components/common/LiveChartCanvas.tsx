import React, { useEffect, useRef, useState } from 'react';

interface WaveformChartProps {
  mode: 'waveform';
  samples: number[];
  referenceLine?: number;
  minVal: number;
  maxVal: number;
  unitLabel: string;
  color?: string;
}

interface ScatterPoint {
  x: number;
  y: number;
}

interface ScatterLineChartProps {
  mode: 'scatter-line';
  points: ScatterPoint[];
  slope: number;
  maxX: number;
  maxY: number;
  xLabel: string;
  yLabel: string;
}

interface EnergyBarsChartProps {
  mode: 'energy-bars';
  potentialJ: number;
  kineticJ: number;
  totalJ: number;
  labels?: [string, string, string];
  unit?: string;
}

export type LiveChartProps = WaveformChartProps | ScatterLineChartProps | EnergyBarsChartProps;

export const LiveChartCanvas: React.FC<LiveChartProps> = (props) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [width, setWidth] = useState(220);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const resize = () => setWidth(Math.max(1, Math.floor(container.clientWidth)));
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const height = 128;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const pixelWidth = Math.floor(width * dpr);
    const pixelHeight = Math.floor(height * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    const padLeft = 40;
    const padRight = 14;
    const padTop = 14;
    const padBottom = 22;
    const plotW = Math.max(1, width - padLeft - padRight);
    const plotH = height - padTop - padBottom;

    // Grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = padTop + (i / 4) * plotH;
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(width - padRight, y);
      ctx.stroke();
    }

    if (props.mode === 'waveform') {
      const { samples, referenceLine, minVal, maxVal, color = '#0284C7' } = props;
      const span = Math.max(0.001, maxVal - minVal);

      ctx.fillStyle = '#64748B';
      ctx.font = '500 10px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(maxVal.toFixed(0), padLeft - 6, padTop);
      ctx.fillText(((maxVal + minVal) / 2).toFixed(0), padLeft - 6, padTop + plotH / 2);
      ctx.fillText(minVal.toFixed(0), padLeft - 6, padTop + plotH);

      if (referenceLine !== undefined) {
        const refNorm = Math.min(1, Math.max(0, (referenceLine - minVal) / span));
        const refY = padTop + (1 - refNorm) * plotH;
        ctx.save();
        ctx.strokeStyle = '#059669';
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(padLeft, refY);
        ctx.lineTo(width - padRight, refY);
        ctx.stroke();
        ctx.restore();
      }

      if (samples.length > 1) {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.2;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let i = 0; i < samples.length; i++) {
          const x = padLeft + (i / Math.max(1, samples.length - 1)) * plotW;
          const norm = Math.min(1, Math.max(0, (samples[i] - minVal) / span));
          const y = padTop + (1 - norm) * plotH;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }
      return;
    }

    if (props.mode === 'scatter-line') {
      const { points, slope, maxX, maxY, xLabel, yLabel } = props;
      // Axes
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(padLeft, padTop);
      ctx.lineTo(padLeft, padTop + plotH);
      ctx.lineTo(width - padRight, padTop + plotH);
      ctx.stroke();

      ctx.fillStyle = '#64748B';
      ctx.font = '500 10px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(maxY.toFixed(1), padLeft - 6, padTop);
      ctx.fillText('0', padLeft - 6, padTop + plotH);

      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(`${xLabel} (${maxX.toFixed(0)})`, width - padRight, padTop + plotH + 5);
      ctx.textAlign = 'left';
      ctx.fillText(yLabel, padLeft + 4, padTop);

      // Theoretical line F = k * dx
      const endX = Math.min(maxX, maxY / Math.max(0.01, slope));
      const x1 = padLeft;
      const y1 = padTop + plotH;
      const x2 = padLeft + (endX / maxX) * plotW;
      const y2 = padTop + plotH - ((endX * slope) / maxY) * plotH;

      ctx.save();
      ctx.strokeStyle = 'rgba(2, 132, 199, 0.5)';
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.restore();

      // Measured points
      points.forEach((pt) => {
        const px = padLeft + Math.min(1, Math.max(0, pt.x / maxX)) * plotW;
        const py = padTop + plotH - Math.min(1, Math.max(0, pt.y / maxY)) * plotH;
        ctx.fillStyle = '#DC2626';
        ctx.beginPath();
        ctx.arc(px, py, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      });
      return;
    }

    if (props.mode === 'energy-bars') {
      const { potentialJ, kineticJ, totalJ, labels, unit = 'Дж' } = props;
      const scaleMax = Math.max(0.01, totalJ);
      const bars = [
        { label: labels?.[0] ?? 'Eп (потенц.)', val: potentialJ, color: '#0284C7' },
        { label: labels?.[1] ?? 'Eк (кинет.)', val: kineticJ, color: '#059669' },
        { label: labels?.[2] ?? 'Eполн', val: totalJ, color: '#334155' },
      ];
      const barH = 20;
      const gap = 14;
      const barStartX = padLeft + 84;
      const barMaxW = Math.max(1, width - barStartX - 72);
      bars.forEach((b, idx) => {
        const y = padTop + idx * (barH + gap);
        const w = Math.min(1, Math.max(0, b.val / scaleMax)) * barMaxW;

        ctx.fillStyle = '#475569';
        ctx.font = '600 11px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.label, 8, y + barH / 2);

        ctx.fillStyle = '#F1F5F9';
        ctx.beginPath();
        ctx.roundRect(barStartX, y, barMaxW, barH, 5);
        ctx.fill();

        ctx.fillStyle = b.color;
        if (w > 2) {
          ctx.beginPath();
          ctx.roundRect(barStartX, y, w, barH, 5);
          ctx.fill();
        }

        ctx.fillStyle = '#0F172A';
        ctx.font = '600 10.5px ui-monospace, Consolas, monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`${b.val.toFixed(2)} ${unit}`, width - 6, y + barH / 2);
      });
    }
  }, [props, width]);

  return (
    <div ref={containerRef} className="min-w-0 w-full overflow-hidden rounded-lg border border-slate-100">
      <canvas ref={canvasRef} className="block w-full" role="img" aria-label={props.mode === 'waveform' ? `График (${props.unitLabel})` : props.mode === 'scatter-line' ? `График ${props.yLabel} от ${props.xLabel}` : 'Диаграмма величин'} />
    </div>
  );
};
