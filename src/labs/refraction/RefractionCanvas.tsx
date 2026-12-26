import React, { useEffect, useRef } from 'react';
import { computeRefraction, type RefractionParams } from '../../physics/refraction';
import { labAudio } from '../../utils/sound';

interface RefractionCanvasProps {
  params: RefractionParams;
  showAngles: boolean;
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
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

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
  hideIndex = false,
  onChangeAngle,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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

      const cx = Math.round(width * 0.5);
      const cy = Math.round(height * 0.5);
      dragRef.current.cx = cx;
      dragRef.current.cy = cy;

      // Optical table background
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, width, height);

      // Medium 2 lower half-space tint
      ctx.fillStyle =
        cur.n2 > cur.n1 ? 'rgba(56, 189, 248, 0.12)' : 'rgba(148, 163, 184, 0.04)';
      ctx.fillRect(0, cy, width, height - cy);

      const rDisk = Math.min(width, height) * 0.36;

      // Semicircular glass prism block (in denser medium side)
      ctx.save();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (cur.n2 !== cur.n1) {
        if (cur.n2 > cur.n1) {
          ctx.arc(cx, cy, rDisk * 0.86, 0, Math.PI, false);
        } else {
          ctx.arc(cx, cy, rDisk * 0.86, Math.PI, Math.PI * 2, false);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();

      // Goniometer ring
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, rDisk, 0, Math.PI * 2);
      ctx.stroke();

      ctx.font = '500 9.5px ui-monospace, Consolas, monospace';
      ctx.fillStyle = '#94A3B8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let deg = 0; deg < 360; deg += 15) {
        const rad = (deg * Math.PI) / 180;
        const inner = deg % 30 === 0 ? rDisk - 10 : rDisk - 5;
        ctx.strokeStyle = deg % 90 === 0 ? '#64748B' : 'rgba(148, 163, 184, 0.35)';
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(rad) * inner, cy + Math.sin(rad) * inner);
        ctx.lineTo(cx + Math.cos(rad) * rDisk, cy + Math.sin(rad) * rDisk);
        ctx.stroke();
        if (deg % 30 === 0) {
          const fromNormal = Math.abs(90 - (deg % 180));
          ctx.fillText(String(fromNormal), cx + Math.cos(rad) * (rDisk + 10), cy + Math.sin(rad) * (rDisk + 10));
        }
      }
      ctx.restore();

      // Interface & Normal
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(24, cy);
      ctx.lineTo(width - 24, cy);
      ctx.stroke();

      ctx.save();
      ctx.strokeStyle = '#94A3B8';
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, 18);
      ctx.lineTo(cx, height - 18);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      const rayLen = rDisk * 1.15;
      const aRad = (res.incidentDeg * Math.PI) / 180;
      const srcX = cx - Math.sin(aRad) * rayLen;
      const srcY = cy - Math.cos(aRad) * rayLen;

      // Incident ray
      drawRayArrow(ctx, srcX, srcY, cx, cy, '#FB7185', 3);

      // Laser pointer body
      ctx.save();
      ctx.translate(srcX, srcY);
      ctx.rotate(Math.atan2(cy - srcY, cx - srcX));
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#FB7185';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-28, -9, 32, 18, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FB7185';
      ctx.beginPath();
      ctx.arc(4, 0, 4, 0, Math.PI * 2);
      ctx.fill();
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
      ctx.fillText('Перемещайте лазер', width - 16, 24);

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
  }, [params, showAngles, hideIndex]);

  const updateAngleFromPointer = (clientX: number, clientY: number): void => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const dx = Math.max(0, dragRef.current.cx - x);
    const dy = Math.max(6, dragRef.current.cy - y);
    const deg = Math.min(89.9, Math.max(0, (Math.atan2(dx, dy) * 180) / Math.PI));
    onChangeRef.current(Number(deg.toFixed(1)));
  };

  return (
    <div ref={containerRef} className="relative h-full min-h-[370px] w-full select-none overflow-hidden">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Оптический диск: красный падающий луч, жёлтый отражённый, зелёный преломлённый. Угол меняется перемещением лазера или через панель."
        onPointerDown={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          if (x > dragRef.current.cx + 14 || y > dragRef.current.cy + 14) return;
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
        onPointerUp={(e) => {
          if (dragRef.current.pointerId === e.pointerId) {
            dragRef.current.active = false;
            dragRef.current.pointerId = null;
          }
        }}
        onPointerCancel={(e) => {
          if (dragRef.current.pointerId === e.pointerId) {
            dragRef.current.active = false;
            dragRef.current.pointerId = null;
          }
        }}
        className="block h-full w-full cursor-crosshair touch-none"
      />
    </div>
  );
};

function heightOrDefault(h: number): number {
  return h > 0 ? h : 380;
}
