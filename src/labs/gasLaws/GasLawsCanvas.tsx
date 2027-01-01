import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PistonRig3D,thermoBackground } from '../thermoVisual';
import { GAS_VOLUME_RANGE, snapGasSetting, type GasMetrics } from '../../physics/gasLaws';
import { advanceMolecule, type Molecule } from './moleculeMotion';

interface GasLawsCanvasProps {
  metrics: GasMetrics;
  timeScale: number;
  isPaused: boolean;
  showVectors: boolean;
  volumeScaleL: number;
  onChangeVolume?: (volumeL:number)=>void;
  /** Mode, series, preset and reset identify independent apparatus gestures. */
  interactionKey: string;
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
  isPaused, showVectors, volumeScaleL, onChangeVolume, interactionKey,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const pistonRef=useRef<HTMLDivElement|null>(null);
  const scaleRef=useRef(0);
  const dragRef=useRef<{id:number;y:number;volume:number;litresPerPixel:number;element:HTMLDivElement}|null>(null);
  const [dragging,setDragging]=useState(false);
  const cancelDrag=()=>{
    const drag=dragRef.current;
    if(!drag)return;
    // Clear ownership before release; a queued lostpointercapture must not
    // finish a replacement gesture. Keep the last reading, not the old drag.
    dragRef.current=null;setDragging(false);
    if(drag.element.hasPointerCapture(drag.id))drag.element.releasePointerCapture(drag.id);
  };
  const finish=(e:React.PointerEvent<HTMLDivElement>)=>{
    if(dragRef.current?.id!==e.pointerId)return;
    if(e.type==='lostpointercapture'&&e.currentTarget.hasPointerCapture(e.pointerId))return;
    cancelDrag();
  };
  useLayoutEffect(()=>{
    // This also runs when the laboratory becomes hidden by React Activity.
    const onVisibility=()=>{if(document.hidden)cancelDrag();};
    document.addEventListener('visibilitychange',onVisibility);
    window.addEventListener('pagehide',cancelDrag);
    return ()=>{document.removeEventListener('visibilitychange',onVisibility);window.removeEventListener('pagehide',cancelDrag);cancelDrag();};
  },[interactionKey]);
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
        const fill = cur.volumeL / displayRef.current.volumeScaleL;
        for (const m of moleculesRef.current) advanceMolecule(m, dt, fill);
      }

      thermoBackground(ctx,width,height);
      const piston=rig.render(ctx,width,height,{volumeL:cur.volumeL,maxVolumeL:displayRef.current.volumeScaleL,pressureKpa:cur.pressureKpa,temperatureK:cur.temperatureK,particles:moleculesRef.current.slice(0,Math.round(cur.moles/.08*moleculesRef.current.length)),showLabels:displayRef.current.showVectors});
      if(piston&&pistonRef.current){
        const el=pistonRef.current;
        scaleRef.current=displayRef.current.volumeScaleL/(piston.min.y-piston.max.y);
        el.style.left=`${Math.max(22,Math.min(width-22,piston.center.x))}px`;
        el.style.top=`${Math.max(22,Math.min(height-22,piston.center.y))}px`;
        el.style.visibility='visible';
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
      {onChangeVolume&&<div ref={pistonRef} role="slider" tabIndex={0} aria-label="Поршень — объём газа" aria-describedby="piston-drag-tip" aria-orientation="vertical" aria-valuemin={GAS_VOLUME_RANGE.min} aria-valuemax={GAS_VOLUME_RANGE.max} aria-valuenow={metrics.volumeL} aria-valuetext={`${metrics.volumeL.toFixed(2)} л`}
        className={`absolute grid size-11 -translate-x-1/2 -translate-y-1/2 touch-none select-none place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-sky-400 ${dragging?'cursor-grabbing':'cursor-ns-resize'}`} style={{visibility:'hidden'}}
        onPointerDown={e=>{if(dragRef.current||e.button!==0||!(scaleRef.current>0))return;dragRef.current={id:e.pointerId,y:e.clientY,volume:metrics.volumeL,litresPerPixel:scaleRef.current,element:e.currentTarget};e.currentTarget.setPointerCapture(e.pointerId);setDragging(true);}}
        onPointerMove={e=>{const d=dragRef.current;if(!d||d.id!==e.pointerId)return;onChangeVolume(snapGasSetting(d.volume+(d.y-e.clientY)*d.litresPerPixel,GAS_VOLUME_RANGE));}}
        onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}
        onKeyDown={e=>{const v=e.key==='Home'?GAS_VOLUME_RANGE.min:e.key==='End'?GAS_VOLUME_RANGE.max:e.key==='ArrowUp'||e.key==='ArrowRight'?metrics.volumeL+GAS_VOLUME_RANGE.step:e.key==='ArrowDown'||e.key==='ArrowLeft'?metrics.volumeL-GAS_VOLUME_RANGE.step:null;if(v===null)return;e.preventDefault();cancelDrag();onChangeVolume(snapGasSetting(v,GAS_VOLUME_RANGE));}}>
        <span aria-hidden="true" className={`grid size-7 place-items-center rounded-full border-2 border-white text-sm font-bold text-white shadow-md ${dragging?'bg-sky-800':'bg-sky-600'}`}>↕</span>
      </div>}
    </div>
  );
};
