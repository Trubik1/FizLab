import React, { useEffect, useRef } from 'react';
import { PistonRig3D,thermoBackground } from '../thermoVisual';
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
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

function createInitialMolecules(): Molecule[] {
  // Seeded independent samples make the simulation reproducible without a line of particles.
  let seed = 84731;
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return Array.from({ length: 96 }, () => {
    const angle = random()*Math.PI*2,r=Math.sqrt(random())*.92;
    const theta=random()*Math.PI*2,vy=random()*2-1,radial=Math.sqrt(1-vy*vy);
    return { x:r*Math.cos(angle),z:r*Math.sin(angle),y:.04+.92*random(),vx:radial*Math.cos(theta),vz:radial*Math.sin(theta),vy };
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

    const rig=new PistonRig3D();
    let width = container.clientWidth;
    let height = container.clientHeight;

    const resize = (): void => {
      const rect = container.getBoundingClientRect();
      if(rect.width<1||rect.height<1)return;
      width = Math.floor(rect.width);
      height = Math.floor(rect.height);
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
          m.z += m.vz * dt;
          m.y += m.vy * dt;
          const radius=Math.hypot(m.x,m.z);
          if(radius>.96){
            const nx=m.x/radius,nz=m.z/radius,dot=m.vx*nx+m.vz*nz;
            m.x=.96*nx;m.z=.96*nz;
            if(dot>0){m.vx-=2*dot*nx;m.vz-=2*dot*nz;}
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

      thermoBackground(ctx,width,height);
      rig.render(ctx,width,height,{volumeL:cur.volumeL,maxVolumeL:displayRef.current.volumeScaleL,pressureKpa:cur.pressureKpa,temperatureK:cur.temperatureK,particles:moleculesRef.current.slice(0,Math.round(cur.moles/.08*moleculesRef.current.length)),showLabels:displayRef.current.showVectors});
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
