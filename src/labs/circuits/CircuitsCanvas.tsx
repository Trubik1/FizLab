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

export const CircuitsCanvas: React.FC<CircuitsCanvasProps> = (props) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const state = useRef(props);
  useEffect(()=>{state.current=props;},[props]);
  const switchPos = useRef({ x: 0, y: 0 });
  const phase = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 1, height = 1;
    const resize = () => {
      width = Math.max(1, Math.floor(container.clientWidth));
      height = Math.max(1, Math.floor(container.clientHeight));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = width + 'px';
      canvas.style.height = height + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    let raf = 0, last = performance.now();

    const draw = (now: number) => {
      const { params: p, metrics: m, hideSourceLabels, showVectors } = state.current;
      const dt = Math.min(.033, (now - last) / 1000); last = now;
      if (p.isClosed && m.currentA > 0) phase.current = (phase.current + dt * Math.min(1.5, .18 + m.currentA * .13)) % 1;
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = '#e9eef4'; ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 24) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke(); }
      for (let y = 0; y < height; y += 24) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke(); }

      // Compact, scalable circuit: ideal V is connected to the real source terminals.
      // No branch crosses another component; both battery leads touch their plates.
      const left = Math.max(92, width * .30);
      const right = Math.min(width - 30, width * .81);
      const top = Math.max(65, height * .17), bottom = height - 51;
      const middle = (top + bottom) / 2;
      const voltX = Math.max(29, left - Math.min(90, width * .22));
      const amX = left + (right - left) * .59;
      const swX = (left + right) / 2;
      const w = right - left, h = bottom - top;
      switchPos.current = { x: swX, y: bottom };
      const stroke = m.isShortCircuit ? '#dc2626' : '#334155';
      const line = (points: number[][], color = stroke, lineWidth = 2.6) => {
        ctx.strokeStyle = color; ctx.lineWidth = lineWidth; ctx.beginPath();
        points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
      };
      const meter = (x: number, y: number, symbol: string, value: string, color: string) => {
        ctx.fillStyle = '#fff'; ctx.strokeStyle = color; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(x, y, 23, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
        ctx.textAlign = 'center'; ctx.fillStyle = color; ctx.font = '700 12px system-ui';
        ctx.fillText(symbol, x, y - 5);
        ctx.fillStyle = '#0f172a'; ctx.font = '700 10px system-ui'; ctx.fillText(value, x, y + 10);
      };
      const mask = (x: number, y: number, w: number, h: number) => {
        ctx.fillStyle = '#fff'; ctx.fillRect(x, y, w, h);
      };
      const label = (s: string, x: number, y: number, color = '#334155', align: CanvasTextAlign = 'center') => {
        ctx.textAlign = align; ctx.fillStyle = color; ctx.font = '600 11px system-ui'; ctx.fillText(s, x, y);
      };

      line([[left, middle-24], [left, top], [right, top], [right, bottom], [left, bottom], [left, middle+13]]);
      // Voltmeter branch taps above and below the entire real source (including r).
      const tapTop = middle-54, tapBottom = middle+56;
      line([[left, tapTop], [voltX, tapTop], [voltX, tapBottom], [left, tapBottom]], '#64748b', 1.8);
      for (const y of [tapTop, tapBottom]) { ctx.fillStyle = stroke; ctx.beginPath();ctx.arc(left,y,3.5,0,2*Math.PI);ctx.fill(); }

      if (showVectors && p.isClosed && m.currentA > 0) {
        const perimeter = 2 * (h + w);
        for (let k = 0; k < 14; k++) {
          const d = ((k / 14 + phase.current) % 1) * perimeter;
          const [x,y] = d < w ? [left+d,top] : d < w+h ? [right,top+d-w] : d < 2*w+h ? [right-(d-w-h),bottom] : [left,bottom-(d-2*w-h)];
          if ((Math.abs(x-left)<1 && y>middle-47 && y<middle+17) || (Math.abs(y-bottom)<1 && Math.abs(x-swX)<20)) continue;
          ctx.fillStyle = m.isShortCircuit ? '#ef4444':'#0284c7';ctx.beginPath();ctx.arc(x,y,3.3,0,2*Math.PI);ctx.fill();
        }
      }
      // Internal resistance in series with the ideal emf; both within the source.
      mask(left-11,middle-39,22,27);
      ctx.strokeStyle='#334155';ctx.fillStyle='#f1f5f9';ctx.lineWidth=1.8;
      ctx.fillRect(left-8,middle-39,16,22);ctx.strokeRect(left-8,middle-39,16,22);
      mask(left-19,middle-7,38,21);
      line([[left,middle-17],[left,middle-5]],stroke);
      line([[left-17,middle-5],[left+17,middle-5]],'#dc2626',3);
      line([[left-9,middle+13],[left+9,middle+13]],'#0f172a',4);
      label('+',left+25,middle-1,'#dc2626');
      // Connect internal resistor top and battery bottom to the real source leads.
      line([[left,tapTop],[left,middle-39]],stroke);
      const batteryLabelX = left+19;
      label(hideSourceLabels ? 'r = ?' : `r=${p.internalResistanceOhm} Ом`,batteryLabelX,middle-28,'#334155','left');
      label(hideSourceLabels ? 'ℰ = ?' : `ℰ=${p.emfV} В`,batteryLabelX,middle+31,'#334155','left');
      meter(voltX,middle,'V',`${m.terminalVoltageV.toFixed(2)}В`,'#047857');
      meter(amX,top,'A',`${m.currentA.toFixed(2)}А`,'#0369a1');

      // Load resistor and marked virtual short circuit.
      mask(right-15,middle-29,30,58);
      if (m.isShortCircuit) {
        line([[right,middle-29],[right,middle+29]],'#dc2626',3.5);
      } else {
        ctx.fillStyle='#f8fafc';ctx.strokeStyle=stroke;ctx.lineWidth=2;
        ctx.fillRect(right-12,middle-29,24,58);ctx.strokeRect(right-12,middle-29,24,58);
      }
      label(`R=${p.loadResistanceOhm.toFixed(1)} Ом`,right-13,middle+49,m.isShortCircuit?'#b91c1c':'#334155','right');

      mask(swX-21,bottom-24,42,35);
      for (const x of [swX-19,swX+19]) { ctx.fillStyle='#334155';ctx.beginPath();ctx.arc(x,bottom,3.6,0,2*Math.PI);ctx.fill(); }
      line([[swX-19,bottom],[p.isClosed?swX+19:swX+14,p.isClosed?bottom:bottom-19]],p.isClosed?'#059669':'#dc2626',2.9);
      label(p.isClosed?'Ключ замкнут':'Ключ разомкнут',swX,bottom+24,p.isClosed?'#047857':'#b91c1c');
      ctx.fillStyle='#334155';ctx.textAlign='center';ctx.font='600 11px system-ui';
      ctx.fillText('V измеряет напряжение на клеммах',width/2,22);
      raf=requestAnimationFrame(draw);
    };
    raf=requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); observer.disconnect(); };
  }, []);

  return (
    <div ref={containerRef} className="relative h-full min-h-[320px] w-full select-none overflow-hidden">
      <canvas ref={canvasRef} aria-label="Схема цепи с вольтметром на клеммах источника и амперметром в цепи"
        onPointerDown={e => {
          const rect=e.currentTarget.getBoundingClientRect();
          if (Math.hypot(e.clientX-rect.left-switchPos.current.x,e.clientY-rect.top-switchPos.current.y)<30) {
            labAudio.playClick(); state.current.onToggleSwitch();
          }
        }} className="block h-full w-full cursor-pointer touch-pan-y" />
    </div>
  );
};
