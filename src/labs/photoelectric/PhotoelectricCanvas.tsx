import React, { useEffect, useRef } from 'react';
import { type PhotoelectricParams, type PhotoelectricResult } from '../../physics/photoelectric';

interface PhotoelectricCanvasProps {
  params: PhotoelectricParams;
  result: PhotoelectricResult;
  timeScale: number;
  isPaused: boolean;
  showLabels: boolean;
}

function wavelengthToColor(nm: number): string {
  if (nm < 380) return '#7C3AED'; // UV indicator
  if (nm < 450) return '#2563EB';
  if (nm < 495) return '#0284C7';
  if (nm < 570) return '#059669';
  if (nm < 620) return '#D97706';
  return '#DC2626';
}

export const PhotoelectricCanvas: React.FC<PhotoelectricCanvasProps> = ({
  params,
  result,
  timeScale,
  isPaused,
  showLabels,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const paramsRef = useRef(params);
  const resultRef = useRef(result);
  const timeScaleRef = useRef(timeScale);
  const isPausedRef = useRef(isPaused);
  const labelsRef = useRef(showLabels);

  useEffect(() => {
    paramsRef.current = params;
    resultRef.current = result;
    timeScaleRef.current = timeScale;
    isPausedRef.current = isPaused;
    labelsRef.current = showLabels;
  }, [params, result, timeScale, isPaused, showLabels]);

  const phaseRef = useRef(0);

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

      if (!isPausedRef.current) {
        phaseRef.current = (phaseRef.current + realDt * 0.75 * timeScaleRef.current) % 1;
      }

      const cur = paramsRef.current;
      const res = resultRef.current;
      const photonColor = wavelengthToColor(cur.wavelengthNm);

      // Lab bench backdrop and the glass body of the photoelectric cell.
      const tubeW = Math.min(440, width - 36);
      const tubeH = Math.min(186, height * .43);
      const tubeX = (width - tubeW) / 2;
      const tubeY = 92;
      const endY = tubeY + tubeH;
      const tableY = height - 95;
      const bg = ctx.createLinearGradient(0,0,0,height);
      bg.addColorStop(0,'#eaf0f5');bg.addColorStop(.68,'#f7f9fa');bg.addColorStop(1,'#d4dfe5');
      ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);
      const bench=ctx.createLinearGradient(0,tableY,0,height);
      bench.addColorStop(0,'#dae3e9');bench.addColorStop(1,'#bccdd6');
      ctx.fillStyle=bench;ctx.fillRect(0,tableY,width,height-tableY);
      ctx.strokeStyle='#bac8cf';ctx.beginPath();ctx.moveTo(0,tableY);ctx.lineTo(width,tableY);ctx.stroke();
      const cathX = tubeX + Math.min(55,tubeW*.18);
      const anodeX = tubeX + tubeW - Math.min(55,tubeW*.18);
      const plateTop = tubeY + 38, plateBot = endY - 44;
      const meterWidth=Math.min(tubeW+14,410);
      const meterX=(width-meterWidth)/2;
      const meterY=Math.min(height-101,endY+22);
      // Insulated leads run behind the transparent cell to instrument housing.
      for (const [x,lead] of [[cathX,'#465966'],[anodeX,'#9c553b']] as const) {
        ctx.lineCap='round';ctx.lineJoin='round';
        ctx.strokeStyle='#40515d';ctx.lineWidth=9;ctx.beginPath();ctx.moveTo(x,plateBot);ctx.lineTo(x,meterY+12);ctx.stroke();
        ctx.strokeStyle=lead;ctx.lineWidth=6;ctx.beginPath();ctx.moveTo(x,plateBot);ctx.lineTo(x,meterY+12);ctx.stroke();
        const boot=ctx.createLinearGradient(x-10,0,x+10,0);boot.addColorStop(0,'#455a67');boot.addColorStop(.45,'#a0b0b9');boot.addColorStop(1,'#3b4e5a');
        ctx.fillStyle=boot;ctx.beginPath();ctx.roundRect(x-11,endY-10,22,20,5);ctx.fill();
      }
      // Laminated glass, smooth clear center and darker ground rim.
      const glass=ctx.createLinearGradient(0,tubeY,0,endY);
      glass.addColorStop(0,'rgba(255,255,255,.98)');glass.addColorStop(.14,'rgba(196,219,227,.77)');glass.addColorStop(.43,'rgba(247,252,254,.67)');glass.addColorStop(.7,'rgba(229,244,249,.60)');glass.addColorStop(.93,'rgba(142,191,208,.61)');glass.addColorStop(1,'rgba(105,151,167,.75)');
      ctx.fillStyle=glass;ctx.strokeStyle='#62818f';ctx.lineWidth=1.5;
      ctx.beginPath();ctx.roundRect(tubeX,tubeY,tubeW,tubeH,tubeH*.43);ctx.fill();ctx.stroke();
      ctx.strokeStyle='rgba(255,255,255,.8)';ctx.lineWidth=2;
      ctx.beginPath();ctx.roundRect(tubeX+4,tubeY+4,tubeW-8,tubeH-8,tubeH*.41);ctx.stroke();
      const shine=ctx.createLinearGradient(tubeX,0,tubeX+tubeW,0);
      shine.addColorStop(0,'rgba(53,91,106,.22)');shine.addColorStop(.16,'rgba(255,255,255,.64)');shine.addColorStop(.3,'rgba(255,255,255,0)');shine.addColorStop(.77,'rgba(255,255,255,0)');shine.addColorStop(.87,'rgba(255,255,255,.52)');shine.addColorStop(1,'rgba(53,91,106,.18)');
      ctx.fillStyle=shine;ctx.beginPath();ctx.roundRect(tubeX+7,tubeY+8,tubeW-14,tubeH-16,tubeH*.39);ctx.fill();
      const drawPlate=(x:number,cathode:boolean)=>{
        const g=ctx.createLinearGradient(x-7,0,x+7,0);
        g.addColorStop(0,cathode?'#274b67':'#627681');g.addColorStop(.24,cathode?'#84bed3':'#f1f5f6');g.addColorStop(.58,cathode?'#4988a8':'#a4b6c0');g.addColorStop(1,'#334d5a');
        ctx.fillStyle=g;ctx.strokeStyle='#385461';ctx.lineWidth=1;
        ctx.beginPath();ctx.roundRect(x-6,plateTop,12,plateBot-plateTop,3);ctx.fill();ctx.stroke();
        ctx.fillStyle='#e9f8fa';ctx.fillRect(x-3,plateTop+4,1,plateBot-plateTop-8);
      };
      drawPlate(cathX,true);drawPlate(anodeX,false);
      if(labelsRef.current){
        ctx.fillStyle='#2e5266';ctx.font='700 11px system-ui,sans-serif';ctx.textAlign='center';
        ctx.fillText('Катод (К)',cathX,plateBot+21);ctx.fillText('Анод (А)',anodeX,plateBot+21);
      }
      // Source head and tapered ray cone, aimed at the photosensitive cathode.
      const sourceX=tubeX+tubeW*.26, sourceY=tubeY-20;
      const aimX=cathX,aimY=plateTop+28;
      const angle=Math.atan2(aimY-sourceY,aimX-sourceX);
      if(cur.intensityPct>0){
        ctx.save();ctx.globalAlpha=cur.intensityPct/100*.17;
        const beam=ctx.createLinearGradient(sourceX,sourceY,aimX,aimY);beam.addColorStop(0,photonColor);beam.addColorStop(1,'#bae6fd');
        ctx.fillStyle=beam;ctx.beginPath();ctx.moveTo(sourceX-8,sourceY+3);ctx.lineTo(sourceX+8,sourceY+3);ctx.lineTo(aimX+8,plateBot-9);ctx.lineTo(aimX-8,plateTop+8);ctx.closePath();ctx.fill();ctx.restore();
      }
      ctx.save();ctx.translate(sourceX,sourceY);ctx.rotate(angle);
      const lamp=ctx.createLinearGradient(0,-15,0,15);lamp.addColorStop(0,'#748f9b');lamp.addColorStop(.23,'#e1eaed');lamp.addColorStop(.57,'#78919c');lamp.addColorStop(1,'#314d5d');
      ctx.fillStyle=lamp;ctx.strokeStyle='#45606a';ctx.lineWidth=1;
      ctx.beginPath();ctx.roundRect(-29,-13,36,26,7);ctx.fill();ctx.stroke();
      ctx.fillStyle='#243b4a';ctx.beginPath();ctx.roundRect(2,-15,10,30,4);ctx.fill();
      ctx.fillStyle=cur.intensityPct?photonColor:'#718693';ctx.beginPath();ctx.roundRect(10,-10,4,20,2);ctx.fill();
      ctx.restore();
      if(labelsRef.current){ctx.font='600 10px system-ui,sans-serif';ctx.fillStyle='#3b5a69';ctx.textAlign='left';ctx.fillText(`λ = ${cur.wavelengthNm} нм${cur.wavelengthNm<380?' (УФ)':''}`, Math.max(12,sourceX+22),sourceY-4,Math.max(75,width-sourceX-30));}
      // Incident Photons hitting Cathode
      const photonCount = Math.max(1, Math.round((cur.intensityPct / 100) * 6));
      if (cur.intensityPct > 0) {
        ctx.save();
        ctx.fillStyle = photonColor;
        for (let i = 0; i < photonCount; i++) {
          const t = (phaseRef.current + i / photonCount) % 1;
          const startX = sourceX;
          const startY = sourceY+9;
          const endX = cathX + 4;
          const endY = plateTop + 12 + (i % 3) * (plateBot-plateTop-24)/2;
          const px = startX + (endX - startX) * t;
          const py = startY + (endY - startY) * t;
          ctx.shadowColor=photonColor;ctx.shadowBlur=5;
          ctx.beginPath();ctx.arc(px,py,3.4,0,Math.PI*2);ctx.fill();
          ctx.shadowBlur=0;ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(px-.7,py-.7,1.1,0,Math.PI*2);ctx.fill();ctx.fillStyle=photonColor;
        }
        ctx.restore();
      }

      // Emitted Electrons (if E_gamma >= A)
      if (res.hasEmission) {
        const electronCount = Math.max(4, Math.round((cur.intensityPct / 100) * 12));
        // Schematic trajectories: some electrons reach the anode even under a
        // retarding voltage, while the rest turn back toward the cathode.
        // Positive voltage accelerates all emitted electrons; finite collection
        // efficiency is built into the simplified current-vs-voltage curve.
        const collected = cur.voltageV >= 0 ? electronCount
          : res.collectionFraction > 0 ? Math.max(1, Math.min(electronCount - 1, Math.round(electronCount * res.collectionFraction))) : 0;
        ctx.save();
        ctx.fillStyle = '#059669';
        ctx.shadowColor='rgba(5,150,105,.35)';ctx.shadowBlur=3;
        for (let i = 0; i < electronCount; i++) {
          const t = (phaseRef.current + i / electronCount) % 1;
          const reachesAnode = i < collected;
          const turnFraction = Math.min(0.92, Math.max(0.04,
            res.stoppingVoltageV * (0.3 + 0.6 * (i + 1) / electronCount) / Math.max(0.05, -cur.voltageV)));
          const travel = reachesAnode ? t : turnFraction * (1 - (2 * t - 1) ** 2);
          const ex = cathX + 5 + (anodeX - cathX - 5) * travel;
          const ey = plateTop + 14 + ((i * 23) % (plateBot - plateTop - 28));
          ctx.beginPath();
          ctx.arc(ex, ey, 3.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur=0;ctx.fillStyle='#d1fae5';ctx.beginPath();ctx.arc(ex-.8,ey-.8,1.15,0,Math.PI*2);ctx.fill();ctx.fillStyle='#059669';ctx.shadowBlur=3;
        }
        ctx.restore();
      }

      // Integrated instrument case; numerals remain measured model values.
      ctx.save();
      ctx.fillStyle='rgba(53,73,83,.19)';ctx.beginPath();ctx.ellipse(width/2,meterY+87,meterWidth*.53,11,0,0,Math.PI*2);ctx.fill();
      const caseG=ctx.createLinearGradient(0,meterY,0,meterY+88);
      caseG.addColorStop(0,'#637d8b');caseG.addColorStop(.12,'#324d5c');caseG.addColorStop(1,'#243b48');
      ctx.fillStyle=caseG;ctx.strokeStyle='#28414f';ctx.lineWidth=1.3;
      ctx.beginPath();ctx.roundRect(meterX,meterY,meterWidth,82,12);ctx.fill();ctx.stroke();
      ctx.strokeStyle='rgba(255,255,255,.25)';ctx.beginPath();ctx.roundRect(meterX+3,meterY+3,meterWidth-6,76,9);ctx.stroke();
      const displayW=(meterWidth-38)/2;
      const instrument=(x:number,title:string,value:string,unit:string)=>{
        ctx.fillStyle='#c9dce3';ctx.font='700 9.5px system-ui,sans-serif';ctx.textAlign='center';
        ctx.fillText(title,x+displayW/2,meterY+15,displayW-4);
        const screen=ctx.createLinearGradient(0,meterY+21,0,meterY+58);screen.addColorStop(0,'#c6e8e4');screen.addColorStop(1,'#a9d0c5');
        ctx.fillStyle=screen;ctx.strokeStyle='#102c3b';ctx.lineWidth=1.5;ctx.beginPath();ctx.roundRect(x,meterY+22,displayW,31,5);ctx.fill();ctx.stroke();
        ctx.fillStyle='#173c42';ctx.font='700 18px ui-monospace,monospace';ctx.fillText(value,x+displayW/2,meterY+44,displayW-10);
        ctx.fillStyle='#d0dce0';ctx.font='600 10px system-ui,sans-serif';ctx.fillText(unit,x+displayW/2,meterY+68);
      };
      instrument(meterX+12,'ТОК',res.currentMa.toFixed(2),'мА');
      instrument(meterX+26+displayW,'НАПРЯЖЕНИЕ',cur.voltageV.toFixed(2),'В');
      ctx.restore();

      // Status caption distinguishes source off from insufficient photon energy.
      if (labelsRef.current) {
        ctx.save();
        ctx.font = '700 11.5px system-ui, sans-serif';
        ctx.fillStyle = res.hasEmission ? '#059669' : '#DC2626';
        ctx.textAlign = 'center';
        ctx.fillText(
          cur.intensityPct === 0 ? 'Источник света выключен'
            : !res.hasEmission ? 'Энергии фотона недостаточно'
            : res.currentMa === 0 ? (width < 380 ? 'Фотоэмиссия есть, ток равен 0' : 'Фотоэмиссия есть, анодный ток отсутствует')
            : (width < 380 ? 'Электроны достигают анода' : 'Фотоэмиссия есть, часть электронов достигает анода'),
          width / 2, 22, width - 24
        );
        ctx.restore();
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
      <canvas ref={canvasRef} className="block h-full w-full" role="img" aria-label="Фотоэлемент: фотоны падают на катод, электроны движутся к аноду" />
    </div>
  );
};
