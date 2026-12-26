import React, { useEffect, useRef } from 'react';
import { bench, cable, flange, glass, glassHighlight, gradient, metal, metalBase, piston, readout, round } from '../thermoVisual';
import { type GasMetrics } from '../../physics/gasLaws';

interface GasLawsCanvasProps {
  metrics: GasMetrics;
  timeScale: number;
  isPaused: boolean;
  showVectors: boolean;
  volumeScaleL: number;
}

interface Molecule {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

function createInitialMolecules(): Molecule[] {
  // Seeded independent samples make the simulation reproducible without a line of particles.
  let seed = 84731;
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return Array.from({ length: 96 }, () => {
    const angle = random() * Math.PI * 2;
    return {
      x: random() * 0.9 + 0.05,
      y: random() * 0.9 + 0.05,
      vx: Math.cos(angle),
      vy: Math.sin(angle),
    };
  });
}

export const GasLawsCanvas: React.FC<GasLawsCanvasProps> = ({
  metrics,
  timeScale,
  isPaused, showVectors, volumeScaleL,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const metricsRef = useRef(metrics);
  const timeScaleRef = useRef(timeScale);
  const isPausedRef = useRef(isPaused);
  const displayRef = useRef({ showVectors, volumeScaleL });

  useEffect(() => {
    metricsRef.current = metrics;
    timeScaleRef.current = timeScale;
    isPausedRef.current = isPaused;
    displayRef.current = { showVectors, volumeScaleL };
  }, [metrics, timeScale, isPaused, showVectors, volumeScaleL]);

  const moleculesRef = useRef<Molecule[]>(createInitialMolecules());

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

      const cur = metricsRef.current;
      const speedFactor = Math.sqrt(cur.temperatureK / 300) * 0.65;

      if (!isPausedRef.current) {
        const dt = realDt * timeScaleRef.current * speedFactor;
        for (const m of moleculesRef.current) {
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

      bench(ctx, width, height, height - 72);
      const compact = width < 500;
      const assemblyW = compact ? Math.min(254, width-22) : Math.min(430, width-44);
      const left = (width-assemblyW)/2;
      const cylW = Math.round(assemblyW * .51);
      const cylLeft = left + (compact ? 21 : 32);
      const cylRight = cylLeft + cylW;
      const cylBottom = height-47;
      const tubeTop = 62;
      const maxCylH = cylBottom - tubeTop - 5;
      const volFrac = Math.min(1, Math.max(0.01, cur.volumeL / displayRef.current.volumeScaleL));
      const gasH = Math.max(2, Math.round(volFrac * maxCylH));
      const pistonY = cylBottom-gasH;
      const tNorm = Math.min(1, Math.max(0, (cur.temperatureK - 250)/350));
      const rCol = Math.round(18 + tNorm*205), gCol = Math.round(139-tNorm*76), bCol = Math.round(194-tNorm*160);
      const chamberHeight = cylBottom-tubeTop;

      // Base and threaded glass-cylinder flange, with graduated volume scale.
      metalBase(ctx,cylLeft-13,cylBottom+4,cylW+26,13);
      glass(ctx,cylLeft,tubeTop,cylW,chamberHeight,4);
      ctx.save();ctx.beginPath();ctx.rect(cylLeft+3,pistonY,cylW-6,gasH);ctx.clip();
      ctx.fillStyle=gradient(ctx,0,pistonY,0,cylBottom,[[0,`rgba(${rCol},${gCol},${bCol},.09)`],[1,`rgba(${rCol},${gCol},${bCol},.22)`]]);
      ctx.fillRect(cylLeft+3,pistonY,cylW-6,gasH);
      const activeMolecules = moleculesRef.current.slice(0,Math.round(cur.moles/.08 * moleculesRef.current.length));
      for(const m of activeMolecules) {
        const marginY=Math.min(8,gasH*.2), mx=cylLeft+8+m.x*(cylW-16), my=pistonY+marginY+m.y*(gasH-marginY*2);
        const radius=Math.min(2.9,gasH*.12);
        ctx.fillStyle=gradient(ctx,mx-radius,my-radius,mx+radius,my+radius,[[0,'#e9f7fb'],[.28,`rgb(${rCol}, ${gCol}, ${bCol})`],[1,`rgba(${rCol},${gCol},${bCol},.82)`]]);
        ctx.beginPath();ctx.arc(mx,my,radius,0,Math.PI*2);ctx.fill();
      }
      ctx.restore();

      piston(ctx,cylLeft+3,pistonY,cylW-6,26);
      flange(ctx,cylLeft-4,tubeTop-4,cylW+8,9);
      round(ctx,cylLeft+cylW/2-10,tubeTop-12,20,14,3,metal(ctx,cylLeft+cylW/2-10,20),'#78909b');
      flange(ctx,cylLeft-5,cylBottom-4,cylW+10,10);
      glassHighlight(ctx,cylLeft,tubeTop+5,cylW,chamberHeight-10);

      // A real volume scale on the cylinder wall: numbers refer to the same geometry as V.
      if(displayRef.current.showVectors) {
        ctx.font='600 9px ui-monospace, Consolas, monospace';ctx.textAlign='right';ctx.fillStyle='#304957';ctx.strokeStyle='#607983';ctx.lineWidth=1;
        for(let i=0;i<=10;i++) {
          const yy=cylBottom-i/10*maxCylH;
          ctx.beginPath();ctx.moveTo(cylLeft+2,yy);ctx.lineTo(cylLeft+(i%2===0?13:8),yy);ctx.stroke();
          if(i%2===0) ctx.fillText((i/10*displayRef.current.volumeScaleL).toFixed(displayRef.current.volumeScaleL<1?2:1),cylLeft-6,yy+3);
        }
        ctx.fillStyle='#456273';ctx.fillText('л',cylLeft-6,tubeTop-10);
      }
      // Pressure tap at base, plus separate electronic temperature probe.
      const gaugeW=compact?78:105, gaugeX=left+assemblyW-gaugeW+3, gaugeY=90;
      round(ctx,cylRight-2,cylBottom-27,12,8,2,metal(ctx,cylRight-2,12),'#6b8290');
      if(displayRef.current.showVectors && gaugeX+gaugeW<=width-4) {
        cable(ctx,cylRight+10,cylBottom-23,gaugeX+3,gaugeY+45);
        round(ctx,cylRight-3,cylBottom-9,11,6,2,metal(ctx,cylRight-3,11),'#879ba4',.7);
        cable(ctx,cylRight+8,cylBottom-6,gaugeX+3,gaugeY+110,'#a86e52');
        readout(ctx,gaugeX,gaugeY,gaugeW,'МАНОМЕТР',`${cur.pressureKpa.toFixed(1)} кПа`);
        readout(ctx,gaugeX,gaugeY+66,gaugeW,'ТЕРМОМЕТР',`${cur.temperatureK.toFixed(0)} K`,'#d7a16f');
      }
      if(displayRef.current.showVectors) {
        ctx.font='700 11.5px ui-monospace, Consolas, monospace';ctx.fillStyle='#213946';ctx.textAlign='center';
        ctx.fillText(`V = ${cur.volumeL.toFixed(2)} л`,cylLeft+cylW/2,cylBottom+33);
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
      <canvas ref={canvasRef} className="block h-full w-full" role="img" aria-label="Газовый цилиндр с подвижным поршнем, манометром и термометром" />
    </div>
  );
};
