import React, { useEffect, useRef } from 'react';
import { computeRefraction, type RefractionParams } from '../../physics/refraction';
import { labAudio } from '../../utils/sound';
import { drawRefractionScene, OPTICAL_Z } from './RefractionScene';
import type { Camera } from '../optical3d/project';

interface RefractionCanvasProps {
  params: RefractionParams;
  showAngles: boolean;
  spatial?: boolean;
  hideIndex?: boolean;
  onChangeAngle: (deg: number) => void;
}

function drawRayArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  lineWidth: number
): void {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  // A faint optical glow surrounds an exact, crisp geometric centreline.
  ctx.shadowColor = color; ctx.shadowBlur = 7;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Midpoint directional arrowhead
  const head = 9;
  ctx.beginPath();
  ctx.moveTo(mx + Math.cos(angle) * 4, my + Math.sin(angle) * 4);
  ctx.lineTo(mx - head * Math.cos(angle - Math.PI / 6), my - head * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(mx - head * Math.cos(angle + Math.PI / 6), my - head * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export const RefractionCanvas: React.FC<RefractionCanvasProps> = ({
  params,
  showAngles,
  spatial = true,
  hideIndex = false,
  onChangeAngle,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraRef = useRef<Camera|null>(null);

  const paramsRef = useRef(params);
  const showAngRef = useRef(showAngles);
  const hideIndexRef = useRef(hideIndex);
  const onChangeRef = useRef(onChangeAngle);

  useEffect(() => {
    paramsRef.current = params;
    showAngRef.current = showAngles;
    hideIndexRef.current = hideIndex;
    onChangeRef.current = onChangeAngle;
  }, [params, showAngles, hideIndex, onChangeAngle]);

  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    cx: number;
    cy: number;
  }>({ active: false, pointerId: null, cx: 0, cy: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = (): void => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(280, Math.floor(rect.width));
      const height = Math.max(350, Math.floor(heightOrDefault(rect.height)));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const cur = paramsRef.current;
      const res = computeRefraction(cur);
      if (spatial) {
        cameraRef.current=drawRefractionScene(ctx,width,height,cur,showAngRef.current,hideIndexRef.current);
        return;
      }
      cameraRef.current=null;

      const cx = Math.round(width * 0.5);
      const cy = Math.round(height * 0.5);
      dragRef.current.cx = cx;
      dragRef.current.cy = cy;

      // Overhead view of a dark optical worktable. Mounting holes are
      // deliberately subdued so light rays and angle marks stay dominant.
      const table = ctx.createRadialGradient(cx,cy,6,cx,cy,Math.max(width,height)*.66);
      table.addColorStop(0,'#243843');
      table.addColorStop(.72,'#142630');
      table.addColorStop(1,'#0F1D25');
      ctx.fillStyle=table;
      ctx.fillRect(0,0,width,height);
      for(let x=18;x<width-10;x+=28) for(let y=15;y<height-12;y+=28){
        ctx.fillStyle='rgba(5,13,18,.26)'; ctx.beginPath();ctx.arc(x,y,1.5,0,2*Math.PI);ctx.fill();
        ctx.fillStyle='rgba(211,230,234,.08)';ctx.beginPath();ctx.arc(x,y+1,1,0,Math.PI);ctx.fill();
      }
      const rDisk = Math.min(width, height) * 0.36;
      const outerR=rDisk+18;
      const ring=ctx.createLinearGradient(cx-outerR,cy-outerR,cx+outerR,cy+outerR);
      ring.addColorStop(0,'#607682');ring.addColorStop(.3,'#A0B0B8');ring.addColorStop(.48,'#435B67');
      ring.addColorStop(.8,'#859AA4');ring.addColorStop(1,'#304550');
      ctx.save();ctx.shadowColor='rgba(0,0,0,.6)';ctx.shadowBlur=12;ctx.shadowOffsetY=5;
      ctx.fillStyle=ring;ctx.beginPath();ctx.arc(cx,cy,outerR,0,2*Math.PI);ctx.fill();ctx.restore();
      ctx.strokeStyle='#A5B7C0';ctx.lineWidth=1.1;ctx.beginPath();ctx.arc(cx,cy,outerR-1,0,2*Math.PI);ctx.stroke();
      ctx.fillStyle='#192D39';ctx.beginPath();ctx.arc(cx,cy,rDisk+13,0,2*Math.PI);ctx.fill();
      ctx.strokeStyle='#58717E';ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(cx,cy,rDisk+13,0,2*Math.PI);ctx.stroke();
      // Engraved face below the glass; show the density difference only in
      // the actual sample, rather than painting an infinite block.
      const face=ctx.createRadialGradient(cx-12,cy-10,2,cx,cy,rDisk);
      face.addColorStop(0,'#2C4350');face.addColorStop(1,'#152A34');
      ctx.fillStyle=face;ctx.beginPath();ctx.arc(cx,cy,rDisk-2,0,2*Math.PI);ctx.fill();

      // Semicircular glass prism block (in denser medium side)
      ctx.save();
      const glass=ctx.createLinearGradient(cx-rDisk,cy-rDisk*.2,cx+rDisk,cy+rDisk*.5);
      glass.addColorStop(0,'rgba(139,214,236,.48)');
      glass.addColorStop(.13,'rgba(209,246,250,.35)');
      glass.addColorStop(.42,'rgba(86,181,215,.22)');
      glass.addColorStop(.78,'rgba(102,208,227,.28)');
      glass.addColorStop(1,'rgba(206,250,255,.48)');
      ctx.fillStyle=glass;
      ctx.strokeStyle='#88CADB';
      ctx.lineWidth=1.65;
      ctx.beginPath();
      if (cur.n2 !== cur.n1) {
        if (cur.n2 > cur.n1) {
          ctx.arc(cx, cy, rDisk * 0.86, 0, Math.PI, false);
        } else {
          ctx.arc(cx, cy, rDisk * 0.86, Math.PI, Math.PI * 2, false);
        }
        ctx.closePath();
        ctx.shadowColor='rgba(41,143,177,.25)';ctx.shadowBlur=4;
        ctx.fill();ctx.shadowBlur=0;ctx.stroke();
        ctx.strokeStyle='rgba(209,250,255,.55)';ctx.lineWidth=1.25;
        ctx.beginPath();
        ctx.arc(cx,cy,rDisk*.86-3,cur.n2>cur.n1?0:Math.PI,cur.n2>cur.n1?Math.PI:2*Math.PI);
        ctx.stroke();
      }
      ctx.restore();

      // Goniometer ring
      ctx.save();
      ctx.strokeStyle = 'rgba(182,207,216,.6)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, rDisk, 0, Math.PI * 2);
      ctx.stroke();

      ctx.font = '500 9.5px ui-monospace, Consolas, monospace';
      ctx.fillStyle = '#D0E2E8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let deg = 0; deg < 360; deg += 5) {
        const rad = (deg * Math.PI) / 180;
        const inner = deg % 30 === 0 ? rDisk - 10 : deg % 15 === 0 ? rDisk-6 : rDisk - 3;
        ctx.strokeStyle = deg % 30 === 0 ? '#ABCDD7' : 'rgba(185,210,219,.42)';
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(rad) * inner, cy + Math.sin(rad) * inner);
        ctx.lineTo(cx + Math.cos(rad) * rDisk, cy + Math.sin(rad) * rDisk);
        ctx.stroke();
        if (deg % 30 === 0) {
          const fromNormal = Math.abs(90 - (deg % 180));
          ctx.fillText(String(fromNormal), cx + Math.cos(rad) * (rDisk + 8), cy + Math.sin(rad) * (rDisk + 8));
        }
      }
      ctx.restore();

      // Interface & Normal
      ctx.strokeStyle = '#7AC5DA';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(cx-outerR, cy);
      ctx.lineTo(cx+outerR, cy);
      ctx.stroke();

      ctx.save();
      ctx.strokeStyle = '#94A3B8';
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy-outerR-2);
      ctx.lineTo(cx, cy+outerR+2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      const rayLen = Math.min(rDisk * 1.16, width/2-35, height/2-48);
      const aRad = (res.incidentDeg * Math.PI) / 180;
      const srcX = cx - Math.sin(aRad) * rayLen;
      const srcY = cy - Math.cos(aRad) * rayLen;

      // Incident ray
      drawRayArrow(ctx, srcX, srcY, cx, cy, '#FB7185', 3);

      // Cylindrical laser tube with ribbed adjustment ring and glass aperture.
      ctx.save();
      ctx.translate(srcX,srcY);
      ctx.rotate(Math.atan2(cy-srcY,cx-srcX));
      const tube=ctx.createLinearGradient(0,-9,0,9);
      tube.addColorStop(0,'#8DA3AE');tube.addColorStop(.18,'#A7B7BD');
      tube.addColorStop(.35,'#4C6470');tube.addColorStop(.72,'#344A56');tube.addColorStop(1,'#182A34');
      ctx.fillStyle=tube;ctx.strokeStyle='#617C89';ctx.lineWidth=.8;
      ctx.beginPath();ctx.roundRect(-29,-9,29,18,4);ctx.fill();ctx.stroke();
      ctx.fillStyle='#203744';ctx.fillRect(-28,-9,7,18);
      for(let i=-22;i<=-12;i+=3){
        ctx.fillStyle='rgba(11,25,34,.68)';ctx.fillRect(i,-8,1,16);
      }
      ctx.fillStyle='#63818F';ctx.fillRect(-6,-9,5,18);
      ctx.fillStyle='#172631';ctx.beginPath();ctx.ellipse(0,0,2.3,7,0,0,2*Math.PI);ctx.fill();
      ctx.fillStyle='#FF9BA9';ctx.shadowColor='#FB7185';ctx.shadowBlur=7;
      ctx.beginPath();ctx.ellipse(0,0,1.75,3.4,0,0,2*Math.PI);ctx.fill();ctx.shadowBlur=0;
      ctx.fillStyle='#D3E0E5';ctx.fillRect(-18,-5,7,2);
      ctx.restore();

      // Reflected ray
      const refX = cx + Math.sin(aRad) * rayLen;
      const refY = cy - Math.cos(aRad) * rayLen;
      if (Math.abs(cur.n1 - cur.n2) > 1e-9) drawRayArrow(
        ctx,
        cx,
        cy,
        refX,
        refY,
        res.isTotalInternalReflection ? '#FB7185' : '#FBBF24',
        res.isTotalInternalReflection ? 3 : 2
      );

      // Refracted ray
      if (res.refractedDeg !== null) {
        const bRad = (res.refractedDeg * Math.PI) / 180;
        const outX = cx + Math.sin(bRad) * rayLen;
        const outY = cy + Math.cos(bRad) * rayLen;
        drawRayArrow(ctx, cx, cy, outX, outY, '#34D399', 3);
      }

      // Angle arcs α & β
      if (showAngRef.current && res.incidentDeg > 2) {
        ctx.save();
        ctx.strokeStyle = '#FB7185';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(cx, cy, 42, -Math.PI / 2 - aRad, -Math.PI / 2);
        ctx.stroke();

        ctx.fillStyle = '#FDA4AF';
        ctx.font = '700 11.5px system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(`α = ${res.incidentDeg.toFixed(2)}°`, cx - 18, cy - 48);

        if (res.refractedDeg !== null && res.refractedDeg > 2) {
          const bRad = (res.refractedDeg * Math.PI) / 180;
          ctx.strokeStyle = '#34D399';
          ctx.beginPath();
          ctx.arc(cx, cy, 42, Math.PI / 2 - bRad, Math.PI / 2);
          ctx.stroke();

          ctx.fillStyle = '#6EE7B7';
          ctx.textAlign = 'left';
          ctx.fillText(`β = ${res.refractedDeg.toFixed(2)}°`, cx + 18, cy + 56);
        }
        ctx.restore();
      }

      // Medium labels & hint
      ctx.save();
      ctx.font = '700 11.5px system-ui, sans-serif';
      ctx.fillStyle = '#E2E8F0';
      ctx.textAlign = 'left';
      ctx.fillText(`Среда 1: n₁ = ${cur.n1.toFixed(2)}`, 16, 24);
      ctx.fillText(hideIndexRef.current ? 'Среда 2: n₂ = ?' : `Среда 2: n₂ = ${cur.n2.toFixed(2)}`, 16, height - 16);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 11px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(width < 315 ? 'Двигайте лазер' : 'Перемещайте лазер', width - 16, 24);

      if (res.isTotalInternalReflection) {
        ctx.fillStyle = '#FDA4AF';
        ctx.font = '700 12px system-ui, sans-serif';
        ctx.fillText('ПВО: луч отражается', width - 16, 43);
      } else if (res.refractedDeg !== null && Math.abs(res.refractedDeg - 90) < 1e-6) {
        ctx.fillText('Критический угол: β = 90°', width - 16, 43);
      }
      ctx.restore();
    };

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(container);
    return () => observer.disconnect();
  }, [params, showAngles, hideIndex, spatial]);

  const updateAngleFromPointer = (clientX: number, clientY: number): void => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const world=cameraRef.current?.plane(x,y,OPTICAL_Z);
    const dx=world?Math.max(0,-world[0]):Math.max(0,dragRef.current.cx-x);
    const dy=world?Math.max(.001,world[1]):Math.max(6,dragRef.current.cy-y);
    const deg = Math.min(89.9, Math.max(0, (Math.atan2(dx, dy) * 180) / Math.PI));
    onChangeRef.current(Number(deg.toFixed(1)));
  };

  const finishDrag=(e:React.PointerEvent<HTMLCanvasElement>)=>{
    if(dragRef.current.pointerId!==e.pointerId)return;
    dragRef.current.active=false;
    dragRef.current.pointerId=null;
    if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
  };

  return (
    <div ref={containerRef} className="relative h-full min-h-[370px] w-full select-none overflow-hidden">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={spatial?'3D-гониометр с лазером и объёмным полукруглым образцом. Перетащите лазер или измените угол в панели.':'Вид сверху: красный падающий, жёлтый отражённый и зелёный преломлённый луч.'}
        onPointerDown={(e) => {
          if(e.button!==0||!e.isPrimary||dragRef.current.active)return;
          const rect = e.currentTarget.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          if(cameraRef.current){
            const at=cameraRef.current.plane(x,y,OPTICAL_Z);
            if(!at || at[0]>.22 || at[1]<-.22 || Math.hypot(at[0],at[1])<.27)return;
          }else if (x > dragRef.current.cx + 14 || y > dragRef.current.cy + 14) return;
          dragRef.current.active = true;
          dragRef.current.pointerId = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          labAudio.playClick();
          updateAngleFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (dragRef.current.active && dragRef.current.pointerId === e.pointerId) {
            updateAngleFromPointer(e.clientX, e.clientY);
          }
        }}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onLostPointerCapture={finishDrag}
        className="block h-full w-full cursor-crosshair touch-none"
      />
    </div>
  );
};

function heightOrDefault(h: number): number {
  return h > 0 ? h : 380;
}
