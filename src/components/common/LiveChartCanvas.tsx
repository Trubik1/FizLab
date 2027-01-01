import React, { useEffect, useRef, useState } from 'react';
import { axisRange, niceAxis, chartFormat, finitePoints, mapPoint, type ChartPoint } from './chartMath';

interface WaveformChartProps {
  mode: 'waveform';
  samples: number[];
  /** Simulation timestamps (not real-world frame time). When omitted, x is sample index. */
  times?: number[];
  xLabel?: string;
  referenceLine?: number;
  minVal?: number;
  maxVal?: number;
  unitLabel: string;
  color?: string;
}

interface ScatterLineChartProps {
  mode: 'scatter-line';
  points: ChartPoint[];
  /** Most measurement tables append at the front; sorted charts pass their newest observation explicitly. */
  latestPoint?: ChartPoint;
  slope?: number;
  intercept?: number;
  showTheory?: boolean;
  theoryPoints?: ChartPoint[];
  connectPoints?: boolean;
  minX?: number;
  minY?: number;
  maxX?: number;
  maxY?: number;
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
const FONT = '500 11px ui-monospace, Consolas, monospace';
const BAR_H = 168;
const LINE_H = 186;

function lineEnabled(props: ScatterLineChartProps): boolean {
  return props.showTheory ?? (Boolean(props.theoryPoints?.length) || (props.slope ?? 0) !== 0 || (props.intercept ?? 0) !== 0);
}

function chartDescription(props: LiveChartProps): string {
  if (props.mode === 'waveform') {
    const last = props.samples.at(-1);
    const lastTime = props.times?.at(-1);
    return `График ${props.unitLabel || 'величины'} по ${props.times && props.times.length === props.samples.length ? 'времени' : 'отсчётам'}. ${last === undefined ? 'Нет данных.' : `Последнее значение: ${chartFormat(last)} ${props.unitLabel}.`}${lastTime === undefined ? '' : ` Время: ${chartFormat(lastTime)} с.`}`;
  }
  if (props.mode === 'scatter-line') {
    const points = finitePoints(props.points);
    const last = props.latestPoint ?? points[0];
    return `График ${props.yLabel} от ${props.xLabel}. ${points.length} замеров. ${last ? `Последняя точка: ${chartFormat(last.x)}; ${chartFormat(last.y)}.` : 'Добавьте замер для построения точек.'}`;
  }
  return `Диаграмма: ${(props.labels ?? ['Потенциальная', 'Кинетическая', 'Полная']).map((label,i) => `${label}: ${chartFormat([props.potentialJ, props.kineticJ, props.totalJ][i])} ${props.unit || 'Дж'}`).join('; ')}.`;
}

export const LiveChartCanvas: React.FC<LiveChartProps> = (props) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [width, setWidth] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const resize = () => {
      // CSS-disclosed charts remain mounted. A zero-width/hidden chart must
      // not paint on every physics frame, even though its samples still change.
      setWidth(Math.floor(container.clientWidth));
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    const intersection = new IntersectionObserver(([entry])=>{
      setVisible(entry.isIntersecting && entry.intersectionRect.width>0 && entry.intersectionRect.height>0);
    });
    intersection.observe(container);
    return () => {observer.disconnect();intersection.disconnect();};
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canvas.isConnected || width===0 || !visible || !canvas.getClientRects().length) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const height = props.mode === 'energy-bars' ? BAR_H : LINE_H;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.floor(width * dpr), pixelHeight = Math.floor(height * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth; canvas.height = pixelHeight;
    }
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    if (props.mode === 'energy-bars') {
      const bars = [
        { label: props.labels?.[0] ?? 'Eп (потенц.)', val: props.potentialJ, color: '#0284C7' },
        { label: props.labels?.[1] ?? 'Eк (кинет.)', val: props.kineticJ, color: '#059669' },
        { label: props.labels?.[2] ?? 'Eполн', val: props.totalJ, color: '#334155' },
      ];
      const extent = axisRange(bars.map(b => b.val), 0, 0);
      const length = width - 24;
      const zeroX = 12 + ((0 - extent.min) / (extent.max - extent.min)) * length;
      bars.forEach((b, idx) => {
        const y = 11 + idx * 52;
        ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#334155';
        ctx.fillText(b.label,12,y+8,Math.max(20,width*.62-14));
        ctx.font = '600 11px ui-monospace, Consolas, monospace'; ctx.textAlign = 'right'; ctx.fillStyle = '#0F172A';
        ctx.fillText(`${chartFormat(b.val)} ${props.unit ?? 'Дж'}`,width-12,y+8,Math.max(20,width*.38-10));
        ctx.fillStyle='#E2E8F0'; ctx.fillRect(12,y+23,length,14);
        if (Number.isFinite(b.val)) {
          const valueX = 12 + ((b.val - extent.min) / (extent.max - extent.min)) * length;
          ctx.fillStyle=b.color; ctx.fillRect(Math.min(zeroX,valueX),y+23,Math.abs(valueX-zeroX),14);
        }
        ctx.fillStyle='#475569';ctx.fillRect(zeroX,y+21,1,18);
      });
      return;
    }

    const waveform = props.mode === 'waveform';
    const hasTimes = waveform && props.times?.length === props.samples.length;
    const dataPoints = waveform ? finitePoints(props.samples.map((y,i) => ({x: hasTimes ? props.times![i] : i,y}))) : finitePoints(props.points);
    const reference = !waveform && lineEnabled(props);
    const theory = !waveform && reference ? finitePoints(props.theoryPoints ?? []) : [];
    const xs = dataPoints.map(p => p.x).concat(theory.map(p=>p.x));
    const ys = dataPoints.map(p => p.y).concat(theory.map(p=>p.y));
    if (waveform && props.referenceLine !== undefined) ys.push(props.referenceLine);
    const xBounds = waveform ? axisRange(xs, hasTimes && xs.length ? Math.min(...xs) : 0, hasTimes && xs.length ? Math.max(...xs) : Math.max(1,xs.length-1)) : axisRange(xs,props.minX,props.maxX);
    const yBounds = waveform ? axisRange(ys,props.minVal,props.maxVal) : axisRange(ys,props.minY,props.maxY);
    const xLabel = waveform ? props.xLabel ?? (hasTimes ? 't, с' : '№ отсчёта') : props.xLabel;
    const yLabel = waveform ? props.unitLabel || 'N' : props.yLabel;

    const {range:xRange, ticks:xTicks} = niceAxis(xBounds, width < 330 ? 2 : 4, !waveform);
    const {range:yRange, ticks:yTicks} = niceAxis(yBounds, 3);
    ctx.font=FONT;
    const yTickWidth = Math.max(...yTicks.map(y=>ctx.measureText(chartFormat(y)).width));
    const left=Math.max(42,Math.ceil(yTickWidth)+12);
    const right=Math.max(10,Math.ceil(ctx.measureText(chartFormat(xRange.max)).width*.5)+4);
    const plot={left,top:23,width:Math.max(4,width-left-right),height:height-65};
    const map=(p:ChartPoint)=>mapPoint(p,xRange,yRange,plot);

    ctx.font=FONT;ctx.fillStyle='#334155';ctx.textBaseline='top';ctx.textAlign='left';
    ctx.fillText(yLabel,8,4,width-16);
    ctx.strokeStyle='#E2E8F0';ctx.lineWidth=1;ctx.textBaseline='middle';
    for (const tick of yTicks) {
      const y=map({x:xRange.min,y:tick}).y;
      ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(left+plot.width,y);ctx.stroke();
      ctx.textAlign='right';ctx.fillText(chartFormat(tick),left-6,y);
    }
    for (const tick of xTicks) {
      const x=map({x:tick,y:yRange.min}).x;
      ctx.beginPath();ctx.moveTo(x,plot.top);ctx.lineTo(x,plot.top+plot.height);ctx.stroke();
      ctx.textAlign='center';ctx.textBaseline='top';ctx.fillText(chartFormat(tick),x,plot.top+plot.height+6);
    }
    // Distinguish zero even when evenly spaced marks do not happen to land on it.
    ctx.strokeStyle='#94A3B8';ctx.lineWidth=1.3;ctx.fillStyle='#334155';
    if (yRange.min<0 && yRange.max>0) {
      const y=map({x:xRange.min,y:0}).y;
      ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(left+plot.width,y);ctx.stroke();
      if (yTicks.every(t=>Math.abs(map({x:0,y:t}).y-y)>14)) {
        ctx.textAlign='right';ctx.textBaseline='middle';ctx.fillText('0',left-6,y);
      }
    }
    if (xRange.min<0 && xRange.max>0) {
      const x=map({x:0,y:yRange.min}).x;
      ctx.beginPath();ctx.moveTo(x,plot.top);ctx.lineTo(x,plot.top+plot.height);ctx.stroke();
      if (xTicks.every(t=>Math.abs(map({x:t,y:0}).x-x)>25)) {
        ctx.textAlign='center';ctx.textBaseline='top';ctx.fillText('0',x,plot.top+plot.height+6);
      }
    }
    ctx.strokeStyle='#64748B';ctx.strokeRect(left,plot.top,plot.width,plot.height);
    ctx.fillStyle='#334155';ctx.textBaseline='top';ctx.textAlign='right';ctx.fillText(xLabel,width-6,height-16,width-12);
    const drawLine=(points:ChartPoint[],color:string,dashed=false)=>{
      if (points.length<2) return;
      ctx.save();ctx.strokeStyle=color;ctx.setLineDash(dashed?[5,4]:[]);ctx.lineWidth=dashed?1.5:2.2;
      ctx.beginPath();
      points.forEach((point,i)=>{const p=map(point);if(i===0)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);});
      ctx.stroke();ctx.restore();
    };
    ctx.save();
    ctx.beginPath();ctx.rect(left,plot.top,plot.width,plot.height);ctx.clip();
    if (waveform && props.referenceLine !== undefined && Number.isFinite(props.referenceLine)) {
      drawLine([{x:xRange.min,y:props.referenceLine},{x:xRange.max,y:props.referenceLine}],'#059669',true);
    }
    if (!waveform && reference) {
      const slope=props.slope ?? 0,intercept=props.intercept ?? 0;
      drawLine(theory.length ? theory : [{x:xRange.min,y:xRange.min*slope+intercept},{x:xRange.max,y:xRange.max*slope+intercept}],'#0284C7',true);
    }
    if (waveform || (!waveform && props.connectPoints)) drawLine(dataPoints,waveform?(props.color??'#0284C7'):'#0369A1');
    ctx.restore();
    // Points at a domain boundary remain fully visible, never clamped or hidden.
    if (!waveform || dataPoints.length===1) for (const point of dataPoints) {
      const pos=map(point);
      ctx.beginPath();ctx.arc(pos.x,pos.y,3.5,0,Math.PI*2);ctx.fillStyle='#B91C1C';ctx.fill();
      ctx.strokeStyle='#FFFFFF';ctx.lineWidth=1;ctx.stroke();
    }
  }, [props, width, visible]);

  const hasTheory = props.mode === 'scatter-line' && lineEnabled(props);
  return (
    <div ref={containerRef} data-fizlab-chart className="min-w-0 w-full rounded-lg border border-slate-200 bg-white">
      <canvas ref={canvasRef} className="block w-full rounded-lg" style={{height:props.mode === 'energy-bars' ? BAR_H : LINE_H}} role="img" aria-label={chartDescription(props)} />
      {props.mode === 'scatter-line' && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-slate-100 px-2 py-1.5 text-[11px] text-slate-700">
          <span><span aria-hidden="true" className="mr-1.5 inline-block size-2 rounded-full bg-red-700" />Замеры</span>
          {hasTheory && <span><span aria-hidden="true" className="mr-1.5 inline-block w-5 -translate-y-0.5 border-t-2 border-dashed border-sky-600" />Теория</span>}
          {!props.points.length && <span>Добавьте замер для построения точек.</span>}
        </div>
      )}
    </div>
  );
};
