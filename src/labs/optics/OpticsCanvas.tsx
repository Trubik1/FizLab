import React, { useEffect, useRef } from 'react';
import { computeOptics, type OpticsParams } from '../../physics/optics';
import { labAudio } from '../../utils/sound';

interface OpticsCanvasProps {
  params: OpticsParams;
  showRays: boolean;
  hideFocalMarkers?: boolean;
  onChangeObjectDist: (dCm: number) => void;
  onChangeScreenDist: (sCm: number) => void;
}

export const OpticsCanvas: React.FC<OpticsCanvasProps> = ({
  params,
  showRays,
  hideFocalMarkers = false,
  onChangeObjectDist,
  onChangeScreenDist,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const paramsRef = useRef(params);
  const showRaysRef = useRef(showRays);
  const hideFocalRef = useRef(hideFocalMarkers);
  const onObjRef = useRef(onChangeObjectDist);
  const onScreenRef = useRef(onChangeScreenDist);

  useEffect(() => {
    paramsRef.current = params;
    showRaysRef.current = showRays;
    hideFocalRef.current = hideFocalMarkers;
    onObjRef.current = onChangeObjectDist;
    onScreenRef.current = onChangeScreenDist;
  }, [params, showRays, hideFocalMarkers, onChangeObjectDist, onChangeScreenDist]);

  const dragRef = useRef<{
    target: 'object' | 'screen' | null;
    pointerId: number | null;
    lensX: number;
    pxPerCm: number;
    objX: number;
    screenX: number;
  }>({
    target: null,
    pointerId: null,
    lensX: 0,
    pxPerCm: 2.5,
    objX: 0,
    screenX: 0,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = (): void => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(280, Math.floor(rect.width));
      const height = Math.max(340, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const cur = paramsRef.current;
      const res = computeOptics(cur);

      // 1. Background + Grid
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

      const lensX = Math.round(width * 0.5);
      const axisY = Math.round(height * 0.52);
      const maxSpanCm = 165; // Full ±150 cm operating range with margins.
      const pxPerCm = (width * 0.45) / maxSpanCm;
      const imageHeight = Math.min(Math.abs(res.imageHeightCm ?? 0), 50);
      const pxPerCmY = Math.min(9, height * .27 / Math.max(12, cur.objectHeightCm, imageHeight));

      dragRef.current.lensX = lensX;
      dragRef.current.pxPerCm = pxPerCm;

      // 2. Optical Bench & Ruler
      const benchY = height - 34;
      ctx.save();
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(14, benchY, width - 28, 22, 4);
      ctx.fill();
      ctx.stroke();

      ctx.font = '500 9.5px ui-monospace, Consolas, monospace';
      ctx.fillStyle = '#475569';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (let cm = -150; cm <= 150; cm += 10) {
        const x = lensX + cm * pxPerCm;
        if (x < 22 || x > width - 22) continue;
        const isMajor = cm % (width < 460 ? 50 : 30) === 0;
        ctx.strokeStyle = '#64748B';
        ctx.lineWidth = isMajor ? 1.4 : 0.9;
        ctx.beginPath();
        ctx.moveTo(x, benchY);
        ctx.lineTo(x, benchY + (isMajor ? 8 : 5));
        ctx.stroke();
        if (isMajor) {
          ctx.fillText(`${Math.abs(cm)}`, x, benchY + 9);
        }
      }
      ctx.restore();

      // 3. Principal Optical Axis
      ctx.save();
      ctx.strokeStyle = '#64748B';
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(16, axisY);
      ctx.lineTo(width - 16, axisY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // 4. Focal points F and 2F
      if (!hideFocalRef.current) {
        const fAbs = cur.focalLengthAbsCm;
        [
          { cm: -fAbs, lbl: 'F' },
          { cm: fAbs, lbl: 'F' },
          { cm: -2 * fAbs, lbl: '2F' },
          { cm: 2 * fAbs, lbl: '2F' },
        ].forEach((pt) => {
          const x = lensX + pt.cm * pxPerCm;
          if (x > 20 && x < width - 20) {
            ctx.fillStyle = '#0284C7';
            ctx.beginPath();
            ctx.arc(x, axisY, 3.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.font = '700 11px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(pt.lbl, x, axisY - 12);
          }
        });
      }

      // 5. Thin Lens Symbol
      const lensHalfH = Math.min(130, height * 0.36);
      ctx.save();
      ctx.strokeStyle = '#0284C7';
      ctx.fillStyle = 'rgba(14, 165, 233, 0.14)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(lensX, axisY - lensHalfH);
      ctx.lineTo(lensX, axisY + lensHalfH);
      ctx.stroke();

      // Lens arrowheads
      const arrowSize = 10;
      const dir = cur.lensType === 'converging' ? 1 : -1;
      [axisY - lensHalfH, axisY + lensHalfH].forEach((yEnd, idx) => {
        const signY = idx === 0 ? 1 : -1;
        ctx.beginPath();
        ctx.moveTo(lensX - arrowSize * 0.7, yEnd + signY * arrowSize * dir);
        ctx.lineTo(lensX, yEnd);
        ctx.lineTo(lensX + arrowSize * 0.7, yEnd + signY * arrowSize * dir);
        ctx.stroke();
      });
      ctx.restore();

      // 6. Object Arrow
      const objX = lensX - cur.objectDistanceCm * pxPerCm;
      const objTipY = axisY - cur.objectHeightCm * pxPerCmY;
      dragRef.current.objX = objX;

      ctx.save();
      ctx.strokeStyle = '#DC2626';
      ctx.fillStyle = '#DC2626';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(objX, axisY);
      ctx.lineTo(objX, objTipY);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(objX, objTipY - 2);
      ctx.lineTo(objX - 5, objTipY + 8);
      ctx.lineTo(objX + 5, objTipY + 8);
      ctx.closePath();
      ctx.fill();
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Предмет: ${cur.objectDistanceCm} см`, Math.max(66, Math.min(width - 66, objX)), 45);
      ctx.restore();

      // 7. Screen (draggable)
      const screenX = lensX + cur.screenDistanceCm * pxPerCm;
      dragRef.current.screenX = screenX;
      ctx.save();
      ctx.strokeStyle = res.isFocusedOnScreen ? '#059669' : '#475569';
      ctx.lineWidth = res.isFocusedOnScreen ? 4 : 3;
      ctx.beginPath();
      ctx.moveTo(screenX, axisY - lensHalfH * 0.88);
      ctx.lineTo(screenX, axisY + lensHalfH * 0.88);
      ctx.stroke();
      ctx.fillStyle = res.isFocusedOnScreen ? '#059669' : '#475569';
      ctx.font = '700 10.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        res.isFocusedOnScreen ? 'Экран (резко!)' : `Экран: ${cur.screenDistanceCm} см`,
        Math.max(55, Math.min(width - 57, screenX)),
        62
      );
      ctx.restore();

      // 8. Rays & Image
      if (res.isAtFocus) {
        if (showRaysRef.current) {
          ctx.save();
          ctx.strokeStyle = '#D97706';
          ctx.lineWidth = 1.6;
          // Ray 1: parallel -> through right F
          const fX = lensX + cur.focalLengthAbsCm * pxPerCm;
          ctx.beginPath();
          ctx.moveTo(objX, objTipY);
          ctx.lineTo(lensX, objTipY);
          const slope1 = (axisY - objTipY) / (fX - lensX);
          ctx.lineTo(width - 14, objTipY + slope1 * (width - 14 - lensX));
          ctx.stroke();

          // Ray 2: through optical center
          const slope2 = (axisY - objTipY) / (lensX - objX);
          ctx.beginPath();
          ctx.moveTo(objX, objTipY);
          ctx.lineTo(width - 14, objTipY + slope2 * (width - 14 - objX));
          ctx.stroke();
          ctx.restore();
        }
        ctx.save();
        ctx.fillStyle = '#B45309';
        ctx.font = '700 12px system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText('d = F: выходят параллельные лучи', width - 14, 23);
        ctx.restore();
      } else if (res.imageDistanceCm !== null && res.imageHeightCm !== null) {
        const bCm = res.imageDistanceCm;
        const imgX = lensX + bCm * pxPerCm;
        const imgTipY = axisY - res.imageHeightCm * pxPerCmY;
        const isOffScreen = imgX < 18 || imgX > width - 18 || imgTipY < 78 || imgTipY > benchY - 20;

        if (showRaysRef.current) {
          ctx.save();
          ctx.lineWidth = 1.5;

          // Ray 1: Parallel to axis, then through F (or away from left F)
          ctx.strokeStyle = '#D97706';
          ctx.beginPath();
          ctx.moveTo(objX, objTipY);
          ctx.lineTo(lensX, objTipY);
          if (cur.lensType === 'converging') {
            const slope = (axisY - objTipY) / (cur.focalLengthAbsCm * pxPerCm);
            ctx.lineTo(width - 14, objTipY + slope * (width - 14 - lensX));
          } else {
            const leftFX = lensX - cur.focalLengthAbsCm * pxPerCm;
            const slope = (objTipY - axisY) / (lensX - leftFX);
            ctx.lineTo(width - 14, objTipY + slope * (width - 14 - lensX));
          }
          ctx.stroke();

          // Ray 2: Through optical center
          ctx.strokeStyle = '#0284C7';
          const slopeCenter = (axisY - objTipY) / (lensX - objX);
          ctx.beginPath();
          ctx.moveTo(objX, objTipY);
          ctx.lineTo(width - 14, objTipY + slopeCenter * (width - 14 - objX));
          ctx.stroke();

          // Virtual dashed extensions if virtual image (b < 0)
          if (!res.isReal && !hideFocalRef.current) {
            ctx.setLineDash([4, 4]);
            ctx.strokeStyle = '#059669';
            ctx.beginPath();
            ctx.moveTo(lensX, objTipY);
            ctx.lineTo(imgX, imgTipY);
            ctx.moveTo(lensX, axisY);
            ctx.lineTo(imgX, imgTipY);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          ctx.restore();
        }

        if (hideFocalRef.current) {
          // Only the actual screen is the measuring instrument in lab mode:
          // defocused real projections are blurred, no theoretical b marker.
          if (res.isReal) {
            ctx.save();
            const ray1Y = objTipY + (axisY - objTipY) / (cur.focalLengthAbsCm * pxPerCm) * (screenX - lensX);
            const ray2Y = axisY + (axisY - objTipY) / (lensX - objX) * (screenX - lensX);
            const projectionY = Math.min(axisY + lensHalfH * .83, (ray1Y + ray2Y) / 2);
            ctx.strokeStyle = res.isFocusedOnScreen ? '#059669' : 'rgba(5,150,105,.6)';
            ctx.lineWidth = res.isFocusedOnScreen ? 5 : 8;
            ctx.filter = res.isFocusedOnScreen ? 'none' : 'blur(3px)';
            ctx.beginPath();
            ctx.moveTo(screenX, axisY);
            ctx.lineTo(screenX, projectionY);
            ctx.stroke();
            ctx.restore();
          }
        } else if (isOffScreen) {
          ctx.save();
          ctx.fillStyle = '#0369A1';
          ctx.font = '700 11.5px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`За краем схемы: b = ${bCm.toFixed(1)} см`, lensX, 22);
          ctx.restore();
        } else {
          // Draw image arrow
          ctx.save();
          const imgColor = res.isReal ? '#059669' : '#0284C7';
          ctx.strokeStyle = imgColor;
          ctx.fillStyle = imgColor;
          ctx.lineWidth = res.isReal ? 3 : 2.2;
          if (!res.isReal) ctx.setLineDash([5, 3]);
          ctx.beginPath();
          ctx.moveTo(imgX, axisY);
          ctx.lineTo(imgX, imgTipY);
          ctx.stroke();
          ctx.setLineDash([]);

          const tipDir = res.imageHeightCm >= 0 ? 1 : -1;
          ctx.beginPath();
          ctx.moveTo(imgX, imgTipY);
          ctx.lineTo(imgX - 5, imgTipY + tipDir * 9);
          ctx.lineTo(imgX + 5, imgTipY + tipDir * 9);
          ctx.closePath();
          ctx.fill();

          ctx.font = '700 10.5px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(
            res.isReal ? `Действ. (b=${bCm.toFixed(0)} см)` : `Мнимое (b=${bCm.toFixed(0)} см)`,
            Math.max(64, Math.min(width - 64, imgX)),
            res.isInverted ? Math.min(benchY - 3, imgTipY + 16) : Math.max(75, imgTipY - 14)
          );
          ctx.restore();
        }
      }

      ctx.save();
      ctx.fillStyle = '#475569';
      ctx.font = '500 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Вертикальный масштаб отдельный', 14, height - 39);
      ctx.restore();
    };

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(container);
    return () => observer.disconnect();
  }, [params, showRays, hideFocalMarkers]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    if (Math.abs(x - dragRef.current.objX) < 28 && Math.abs(x - dragRef.current.objX) <= Math.abs(x - dragRef.current.screenX)) {
      dragRef.current.target = 'object';
      dragRef.current.pointerId = e.pointerId;
      canvas.setPointerCapture(e.pointerId);
      labAudio.playClick();
    } else if (Math.abs(x - dragRef.current.screenX) < 28) {
      dragRef.current.target = 'screen';
      dragRef.current.pointerId = e.pointerId;
      canvas.setPointerCapture(e.pointerId);
      labAudio.playClick();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    if (!dragRef.current.target || dragRef.current.pointerId !== e.pointerId) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const { lensX, pxPerCm } = dragRef.current;

    if (dragRef.current.target === 'object') {
      const d = Math.round(Math.min(150, Math.max(5, (lensX - x) / pxPerCm)));
      onObjRef.current(d);
    } else {
      const s = Math.round(Math.min(150, Math.max(10, (x - lensX) / pxPerCm)));
      onScreenRef.current(s);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    if (!dragRef.current.target || dragRef.current.pointerId !== e.pointerId) return;
    dragRef.current.target = null;
    dragRef.current.pointerId = null;
  };

  return (
    <div ref={containerRef} className="relative h-full min-h-[370px] w-full select-none overflow-hidden">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Оптическая скамья. Предмет и экран можно перемещать; те же параметры доступны в панели управления."
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="block h-full w-full cursor-ew-resize touch-none"
      />
    </div>
  );
};
