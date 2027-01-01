import React, { useEffect, useRef } from 'react';
import { computeOptics, diagramVerticalPixelsPerCm, screenProjection, OPTICS_LENS_RADIUS_CM, OPTICS_SCREEN_HALF_HEIGHT_CM, type OpticsParams } from '../../physics/optics';
import { labAudio } from '../../utils/sound';
import { draggedOpticsDistance, pickOpticsHolder, type HolderSegment, type OpticsHolder } from './opticsDrag';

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

  const hitRef = useRef<{ segments: Record<OpticsHolder, HolderSegment>; pixelsPerCm: number } | null>(null);
  const dragRef = useRef<{ target: OpticsHolder; pointerId: number; startX: number; startCm: number; pixelsPerCm: number } | null>(null);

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

      // The bench is a side elevation of a real optical instrument.
      const wall = ctx.createLinearGradient(0, 0, 0, height);
      wall.addColorStop(0, '#E9EEF1');
      wall.addColorStop(.66, '#FBFCFD');
      wall.addColorStop(1, '#E1E8EC');
      ctx.fillStyle = wall;
      ctx.fillRect(0, 0, width, height);
      const tableY = height - 74;
      const tabletop = ctx.createLinearGradient(0, tableY, 0, height);
      tabletop.addColorStop(0, '#B9C7CE');
      tabletop.addColorStop(.12, '#DBE3E7');
      tabletop.addColorStop(1, '#9EAFB9');
      ctx.fillStyle = tabletop;
      ctx.fillRect(0, tableY, width, height - tableY);
      ctx.fillStyle = '#A0B1BB';
      ctx.fillRect(0, tableY, width, 1.5);

      const lensX = Math.round(width * 0.5);
      const axisY = Math.round(height * 0.52);
      const maxSpanCm = 165; // Full ±150 cm operating range with margins.
      const pxPerCm = (width * 0.45) / maxSpanCm;
      const pxPerCmY = diagramVerticalPixelsPerCm(height);


      // 2. Optical Bench & Ruler
      const benchY = height - 34;
      ctx.save();
      // Machined aluminium rail and engraved ruler.
      ctx.fillStyle = 'rgba(22,37,48,.15)';
      ctx.beginPath();
      ctx.ellipse(width/2, benchY + 23, width*.47, 7, 0, 0, Math.PI*2);
      ctx.fill();
      const rail = ctx.createLinearGradient(0, benchY-5, 0, benchY+23);
      rail.addColorStop(0, '#F9FCFD');
      rail.addColorStop(.12, '#BCC9D0');
      rail.addColorStop(.28, '#EBF0F3');
      rail.addColorStop(.72, '#C5D0D6');
      rail.addColorStop(.8, '#889AA6');
      rail.addColorStop(1, '#5F737E');
      ctx.fillStyle = rail;
      ctx.strokeStyle = '#71838D';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(10, benchY-5, width - 20, 28, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#485C68';
      ctx.fillRect(15, benchY-2, width-30, 2);
      ctx.fillStyle = '#A6B6BF';
      ctx.fillRect(15, benchY+20, width-30, 1);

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
          ctx.fillText(cm<0?`−${Math.abs(cm)}`:String(cm), x, benchY + 9);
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

      // Optical components sit on sliding holders; the glass centre is
      // exactly the thin-lens plane used in the construction.
      const lensHalfH = OPTICS_LENS_RADIUS_CM*pxPerCmY;
      const drawStand = (x: number, startY: number, halfWidth: number) => {
        ctx.save();
        const post = ctx.createLinearGradient(x-3,0,x+3,0);
        post.addColorStop(0,'#677C88'); post.addColorStop(.35,'#EBF2F5'); post.addColorStop(1,'#718592');
        ctx.fillStyle=post;
        if (startY < benchY-5) ctx.fillRect(x-2.5,startY,5,benchY-startY-5);
        const foot = ctx.createLinearGradient(0,benchY-12,0,benchY+2);
        foot.addColorStop(0,'#4E6876'); foot.addColorStop(.3,'#77909A'); foot.addColorStop(1,'#233A46');
        ctx.fillStyle=foot;
        ctx.beginPath(); ctx.roundRect(x-halfWidth,benchY-12,2*halfWidth,14,3); ctx.fill();
        ctx.strokeStyle='#1E3440'; ctx.lineWidth=.8; ctx.stroke();
        if (halfWidth > 5) {
          ctx.fillStyle='#233B47'; ctx.beginPath(); ctx.arc(x+halfWidth-3,benchY-6,2.5,0,Math.PI*2); ctx.fill();
        }
        ctx.restore();
      };
      const lensTop = axisY-lensHalfH, lensBottom = axisY+lensHalfH;
      const objectSpacing = cur.objectDistanceCm*pxPerCm;
      const screenSpacing = cur.screenDistanceCm*pxPerCm;
      const lensThickness = Math.max(3.5,Math.min(14,objectSpacing*.44,screenSpacing*.44));
      drawStand(lensX,lensBottom,Math.min(15,Math.max(5,objectSpacing*.4),Math.max(5,screenSpacing*.4)));
      ctx.save();
      const lensGlass = ctx.createLinearGradient(lensX-lensThickness,axisY,lensX+lensThickness,axisY);
      lensGlass.addColorStop(0,'rgba(79,160,188,.40)');
      lensGlass.addColorStop(.22,'rgba(237,252,255,.92)');
      lensGlass.addColorStop(.58,'rgba(160,222,238,.35)');
      lensGlass.addColorStop(.86,'rgba(200,241,249,.75)');
      lensGlass.addColorStop(1,'rgba(76,143,175,.56)');
      ctx.fillStyle=lensGlass; ctx.strokeStyle='#5B9CB4'; ctx.lineWidth=1.25;
      ctx.beginPath();
      if(cur.lensType === 'converging') {
        ctx.moveTo(lensX,lensTop);
        ctx.bezierCurveTo(lensX+lensThickness*1.65,lensTop+28,lensX+lensThickness*1.65,lensBottom-28,lensX,lensBottom);
        ctx.bezierCurveTo(lensX-lensThickness*1.65,lensBottom-28,lensX-lensThickness*1.65,lensTop+28,lensX,lensTop);
      } else {
        ctx.moveTo(lensX-lensThickness,lensTop);
        ctx.bezierCurveTo(lensX-lensThickness*.23,lensTop+52,lensX-lensThickness*.23,lensBottom-52,lensX-lensThickness,lensBottom);
        ctx.lineTo(lensX+lensThickness,lensBottom);
        ctx.bezierCurveTo(lensX+lensThickness*.23,lensBottom-52,lensX+lensThickness*.23,lensTop+52,lensX+lensThickness,lensTop);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // Brackets at the very edges avoid blocking either ray.
      const mountW = Math.max(9,lensThickness*2+6);
      const mount = ctx.createLinearGradient(lensX-mountW/2,0,lensX+mountW/2,0);
      mount.addColorStop(0,'#253D4A'); mount.addColorStop(.45,'#78939E'); mount.addColorStop(1,'#29414D');
      ctx.fillStyle=mount;
      ctx.beginPath(); ctx.roundRect(lensX-mountW/2,lensTop-6,mountW,6,2); ctx.fill();
      ctx.beginPath(); ctx.roundRect(lensX-mountW/2,lensBottom,mountW,7,2); ctx.fill();
      // A subtle plane indicator makes the idealization explicit.
      ctx.strokeStyle='rgba(37,111,140,.55)'; ctx.lineWidth=1; ctx.setLineDash([3,4]);
      ctx.beginPath(); ctx.moveTo(lensX,lensTop+4); ctx.lineTo(lensX,lensBottom-4); ctx.stroke();
      ctx.restore();

      // 6. Object Arrow
      const objX = lensX - cur.objectDistanceCm * pxPerCm;
      const objTipY = axisY - cur.objectHeightCm * pxPerCmY;

      // Illuminated arrow target mounted on its sliding carriage.
      const targetHalfW = Math.max(2,Math.min(10,(lensX-objX)*.32));
      drawStand(objX,axisY+4,Math.min(13,Math.max(4,objectSpacing*.32)));
      ctx.save();
      ctx.fillStyle='#354D58';
      ctx.beginPath();
      ctx.roundRect(objX-targetHalfW,objTipY-5,targetHalfW*2,axisY-objTipY+9,2); ctx.fill();
      ctx.strokeStyle='#7D959E'; ctx.lineWidth=1; ctx.stroke();
      ctx.fillStyle='#E9F1F3';
      ctx.fillRect(objX-targetHalfW+1,objTipY-3,Math.max(2,2*targetHalfW-2),axisY-objTipY+6);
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
      const screenTop=axisY-OPTICS_SCREEN_HALF_HEIGHT_CM*pxPerCmY, screenBottom=axisY+OPTICS_SCREEN_HALF_HEIGHT_CM*pxPerCmY;
      hitRef.current = {
        pixelsPerCm: pxPerCm,
        segments: {
          object: [{ x: objX, y: objTipY - 5 }, { x: objX, y: benchY }],
          screen: [{ x: screenX, y: screenTop }, { x: screenX, y: benchY }],
        },
      };
      drawStand(screenX,screenBottom,Math.min(14,Math.max(4,screenSpacing*.33)));
      ctx.save();
      const plateW=Math.max(3,Math.min(13,screenSpacing*.42));
      ctx.fillStyle='#627782';
      ctx.beginPath();ctx.moveTo(screenX,screenTop);ctx.lineTo(screenX+plateW,screenTop+5);
      ctx.lineTo(screenX+plateW,screenBottom+5);ctx.lineTo(screenX,screenBottom);ctx.closePath();ctx.fill();
      const plate=ctx.createLinearGradient(screenX,0,screenX+plateW,0);
      plate.addColorStop(0,'#F5FAFA');plate.addColorStop(.55,'#C8D5D9');plate.addColorStop(1,'#9AACB5');
      ctx.fillStyle=plate;
      ctx.fillRect(screenX-1,screenTop+2,plateW-2,screenBottom-screenTop-4);
      ctx.strokeStyle=res.isFocusedOnScreen?'#0C936E':'#526975';
      ctx.lineWidth=res.isFocusedOnScreen?2.5:1.3;
      ctx.beginPath();ctx.moveTo(screenX,screenTop);ctx.lineTo(screenX,screenBottom);ctx.stroke();
      ctx.fillStyle = res.isFocusedOnScreen ? '#059669' : '#475569';
      ctx.font = '700 10.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        res.isFocusedOnScreen ? 'Экран (резко!)' : `Экран: ${cur.screenDistanceCm} см`,
        Math.max(55, Math.min(width - 57, screenX)),
        62
      );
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
            const markerY=axisY+15+(pt.lbl==='2F' && fAbs*pxPerCm<23?12:0);
            const labelW=ctx.measureText(pt.lbl).width+5;
            ctx.fillStyle='rgba(246,250,252,.94)';
            ctx.beginPath();ctx.roundRect(x-labelW/2,markerY-10,labelW,13,2);ctx.fill();
            ctx.fillStyle='#08678E';ctx.fillText(pt.lbl,x,markerY);
          }
        });
      }

      // Solid rays carry light as far as the screen if they hit it. In free
      // exploration, thin dashed continuations show the ideal construction
      // beyond the screen, never additional light.
      const drawOutgoing=(startY:number,slope:number,color:string)=>{
        const endX=width-14;
        const yAtScreen=startY+slope*(screenX-lensX);
        const intercepted=screenX<endX && yAtScreen>=screenTop && yAtScreen<=screenBottom;
        const stopX=intercepted?screenX:endX;
        ctx.strokeStyle=color;
        ctx.beginPath();ctx.moveTo(lensX,startY);ctx.lineTo(stopX,startY+slope*(stopX-lensX));ctx.stroke();
        if(intercepted&&!hideFocalRef.current&&!res.isFocusedOnScreen){
          ctx.save();ctx.globalAlpha=.55;ctx.setLineDash([5,4]);
          ctx.beginPath();ctx.moveTo(screenX,yAtScreen);ctx.lineTo(endX,startY+slope*(endX-lensX));ctx.stroke();ctx.restore();
        }
      };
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
          ctx.lineTo(lensX, objTipY);ctx.stroke();
          const slope1 = (axisY - objTipY) / (fX - lensX);
          drawOutgoing(objTipY,slope1,'#D97706');

          // Ray 2: through optical center
          const slope2 = (axisY - objTipY) / (lensX - objX);
          ctx.beginPath();
          ctx.moveTo(objX, objTipY);
          ctx.lineTo(lensX,axisY);ctx.stroke();
          drawOutgoing(axisY,slope2,'#D97706');
          ctx.restore();
        }
        ctx.save();
        ctx.fillStyle = '#B45309';
        ctx.font = '700 12px system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText('d = F: выходят параллельные лучи', width - 14, 29);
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
          ctx.lineTo(lensX, objTipY);ctx.stroke();
          const focalSlope=(cur.lensType==='converging'?1:-1)*(axisY-objTipY)/(cur.focalLengthAbsCm*pxPerCm);
          drawOutgoing(objTipY,focalSlope,'#D97706');

          // Ray 2: Through optical center
          ctx.strokeStyle = '#0284C7';
          const slopeCenter = (axisY - objTipY) / (lensX - objX);
          ctx.beginPath();
          ctx.moveTo(objX, objTipY);
          ctx.lineTo(lensX,axisY);ctx.stroke();
          drawOutgoing(axisY,slopeCenter,'#0284C7');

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
            const projection = screenProjection(cur,res);
            if(projection){
              const projectionY=axisY-projection.visibleTipCm*pxPerCmY;
              ctx.strokeStyle = res.isFocusedOnScreen ? '#059669' : 'rgba(5,150,105,.6)';
              ctx.lineWidth = res.isFocusedOnScreen ? 5 : 8;
              ctx.filter = res.isFocusedOnScreen ? 'none' : 'blur(3px)';
              ctx.beginPath();
              ctx.moveTo(screenX, axisY);
              ctx.lineTo(screenX, projectionY);
              ctx.stroke();
              // No arrowhead when the projected tip is outside the screen.
              if(!projection.clipped){
                const dir=Math.sign(projection.visibleTipCm);
                ctx.fillStyle=ctx.strokeStyle;
                ctx.beginPath();ctx.moveTo(screenX,projectionY);ctx.lineTo(screenX-5,projectionY+dir*8);ctx.lineTo(screenX+5,projectionY+dir*8);ctx.closePath();ctx.fill();
              }
            }
            ctx.restore();
          }
        } else if (isOffScreen) {
          ctx.save();
          ctx.fillStyle = '#0369A1';
          ctx.font = '700 11.5px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`За краем схемы: b = ${bCm.toFixed(1)} см`, lensX, 29);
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
          const imageLabel=res.isReal ? `Действ. (b=${bCm.toFixed(0)} см)` : `Мнимое (b=${bCm.toFixed(0)} см)`;
          const labelX=Math.max(64,Math.min(width-64,imgX));
          const labelY=res.isInverted?Math.min(benchY-16,Math.max(imgTipY+18,axisY+55)):Math.max(75,Math.min(imgTipY-14,axisY-27));
          const labelW=ctx.measureText(imageLabel).width+8;
          ctx.fillStyle='rgba(245,250,252,.93)';
          ctx.beginPath();ctx.roundRect(labelX-labelW/2,labelY-11,labelW,15,3);ctx.fill();
          ctx.fillStyle=imgColor;ctx.fillText(imageLabel,labelX,labelY);
          ctx.restore();
        }
      }

      ctx.save();
      ctx.fillStyle = '#475569';
      ctx.font = '500 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.font = '500 10px system-ui, sans-serif';
      ctx.fillText('Рейка: см · масштаб по вертикали отдельный', 14, 15,width-22);
      // A fixed 5 cm height marker makes the independent vertical scale readable.
      ctx.strokeStyle='#475569';ctx.lineWidth=1.15;
      ctx.beginPath();ctx.moveTo(12,axisY);ctx.lineTo(12,axisY-5*pxPerCmY);
      ctx.moveTo(9,axisY);ctx.lineTo(15,axisY);ctx.moveTo(9,axisY-5*pxPerCmY);ctx.lineTo(15,axisY-5*pxPerCmY);ctx.stroke();
      ctx.fillText('5 см',8,axisY-5*pxPerCmY-5);
      ctx.restore();
    };

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(container);
    return () => observer.disconnect();
  }, [params, showRays, hideFocalMarkers]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    const hit = hitRef.current;
    if (!hit || dragRef.current || !e.isPrimary || e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const target = pickOpticsHolder({ x: e.clientX - rect.left, y: e.clientY - rect.top }, hit.segments, 24);
    if (!target) return;
    // Capture the initial grasp, not the centre of the holder: a finger
    // near the side of the object must not make it jump on the first move.
    const cur = paramsRef.current;
    dragRef.current = { target, pointerId: e.pointerId, startX: e.clientX, startCm: target === 'object' ? cur.objectDistanceCm : cur.screenDistanceCm, pixelsPerCm: hit.pixelsPerCm };
    e.currentTarget.setPointerCapture(e.pointerId);
    labAudio.playClick();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const value = draggedOpticsDistance(drag.target, drag.startCm, e.clientX - drag.startX, drag.pixelsPerCm);
    if (drag.target === 'object') onObjRef.current(value);
    else onScreenRef.current(value);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    if (dragRef.current?.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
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
        onLostPointerCapture={handlePointerUp}
        className="block h-full w-full cursor-ew-resize touch-pan-y"
      />
    </div>
  );
};
