import { useSavedLabState } from '../../utils/useSavedLabState';
import { eclipses as draftSchemas } from '../../utils/generatedDraftSchemas';
import React, { useEffect, useRef, useState } from 'react';
import { Moon } from 'lucide-react';
import { drawCorona, makeSky } from '../astronomy/skyVisuals';
import { drawSphere, projector, starHalo, ECLIPSE_CAMERA, type Vec3, type Camera, type ScreenPoint } from '../astronomy/planetarium';
import { PlanetariumCameraControls } from '../astronomy/PlanetariumCameraControls';
import { LabWorkPanel } from '../../components/common/LabWorkPanel';
import { LabWorkspaceToolbar } from '../../components/common/LabWorkspaceToolbar';
import { LiveFormulaCard } from '../../components/common/LiveFormulaCard';
import { computeEclipse, measuredContact } from '../../physics/eclipses';
import { labAudio } from '../../utils/sound';
import type { LabMode, LabPreset } from '../types';

const ECLIPSE_PRESETS: LabPreset[] = [
  {
    id: 'total',
    label: 'Полное затмение',
    description: 'Новолуние, θL=0.28° > θS=0.266°, смещение δ=0°',
  },
  {
    id: 'annular',
    label: 'Кольцеобразное',
    description: 'Луна дальше от Земли (θL=0.24° < θS=0.266°): видно огненное кольцо',
  },
  {
    id: 'full-moon',
    label: 'Полнолуние (180°)',
    description: 'Освещённость диска Луны 100%',
  },
];

export const EclipsesLab: React.FC = () => {
  const [mode, setMode] = useSavedLabState<LabMode>('eclipses','mode','free',draftSchemas.mode);
  const [phaseDeg, setPhaseDeg] = useSavedLabState<number>('eclipses','phaseDeg',0,draftSchemas.phaseDeg);
  const [moonRadiusDeg, setMoonRadiusDeg] = useSavedLabState<number>('eclipses','moonRadiusDeg',0.28,draftSchemas.moonRadiusDeg);
  const [sunRadiusDeg] = useState<number>(0.266);
  const [offsetDeg, setOffsetDeg] = useSavedLabState<number>('eclipses','offsetDeg',0,draftSchemas.offsetDeg);
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [inside,setInside]=useSavedLabState<number|null>('eclipses','inside',null,draftSchemas.inside);
  const [outside,setOutside]=useSavedLabState<number|null>('eclipses','outside',null,draftSchemas.outside);
  const working=mode==='labwork';
  const [camera,setCamera] = useState<Camera>(ECLIPSE_CAMERA);

  const res = computeEclipse({ phaseDeg, moonRadiusDeg, sunRadiusDeg, offsetDeg });
  const newMoon=Math.abs(res.longitudeOffsetDeg)<.00001;
  const recordedContact=measuredContact(inside,outside);
  const contactValid=working&&newMoon&&recordedContact!==null;
  const clearContact=()=>{setInside(null);setOutside(null);};
  const resetWork=()=>{setPhaseDeg(0);setMoonRadiusDeg(.28);setOffsetDeg(0);setCamera({...ECLIPSE_CAMERA,top:true});clearContact();};


  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // The observer image and the spatial view are separate cameras of the
    // same phase/offset state. Angular overlap is not inferred from the
    // pedagogically exaggerated distances in the spatial overview.
    const draw=()=>{
      const rect=container.getBoundingClientRect();
      const width=Math.max(280,Math.floor(rect.width)),height=Math.max(340,Math.floor(rect.height));
      const dpr=Math.min(window.devicePixelRatio||1,2);
      canvas.width=Math.floor(width*dpr);canvas.height=Math.floor(height*dpr);
      canvas.style.width=`${width}px`;canvas.style.height=`${height}px`;
      ctx.setTransform(dpr,0,0,dpr,0,0);
      ctx.drawImage(makeSky(width,height),0,0,width,height);
      const f=res.illuminatedFraction;
      const phaseRad=phaseDeg*Math.PI/180, offsetRad=offsetDeg*Math.PI/180;
      // View basis: right follows increasing longitude from conjunction,
      // up follows celestial north, z points from the Moon to the observer.
      // light.z = -cos(phase) cos(offset), matching illuminatedFraction.
      const moonLight:Vec3=[Math.sin(phaseRad),-Math.sin(offsetRad)*Math.cos(phaseRad),-Math.cos(offsetRad)*Math.cos(phaseRad)];
      const phaseText=`${(f*100).toFixed(1)}% освещено`;
      const wrappedStatus=res.eclipseType==='none'?['Затмения нет']:res.eclipseType==='total'?['Полное','солнечное затмение']:res.eclipseType==='annular'?['Кольцеобразное','затмение']:['Частичное','солнечное затмение'];
      function aperture(cx:number,cy:number,halfWidth:number,halfHeight:number,rSun:number,id:string) {
        // One exact angular scale in the observer aperture. Projected
        // longitudinal and transverse offsets define the SAME overlap as physics.
        const scale=rSun/sunRadiusDeg;
        const rMoon=moonRadiusDeg*scale;
        ctx!.save();ctx!.beginPath();ctx!.rect(cx-halfWidth,cy-halfHeight,halfWidth*2,halfHeight*2);ctx!.clip();
        if(res.eclipseType==='total')drawCorona(ctx!,cx,cy,rSun);
        else starHalo(ctx!,cx,cy,rSun);
        drawSphere(ctx!,cx,cy,rSun,{material:'sun',light:[0,0,1]},id+'-sun');
        if(res.centerSeparationDeg<1.25){
          const x=cx+res.diskOffset.eastDeg*scale,y=cy-res.diskOffset.northDeg*scale;
          ctx!.fillStyle='#050b12';ctx!.beginPath();ctx!.arc(x,y,rMoon,0,2*Math.PI);ctx!.fill();
          ctx!.strokeStyle='rgba(174,189,199,.35)';ctx!.lineWidth=.65;ctx!.stroke();
        }
        ctx!.restore();
      }
      if(camera.top){
        // Precise apparent view, with spherical shading for the Moon and a
        // common angular scale for both solar/lunar disks in the right panel.
        const cx1=width*.25,cx2=width*.75,cy=height*.44;
        const r=Math.min(width*.16,height*.23,105);
        ctx.strokeStyle='rgba(142,184,207,.31)';ctx.lineWidth=1;
        ctx.beginPath();ctx.moveTo(width/2,45);ctx.lineTo(width/2,height-15);ctx.stroke();
        ctx.font='700 11px system-ui,sans-serif';ctx.fillStyle='#ccdeea';ctx.textAlign='center';ctx.fillText('НАБЛЮДАТЕЛЬ НА ЗЕМЛЕ',width/2,21);
        ctx.font='600 12px system-ui,sans-serif';ctx.fillText('Лунный диск',cx1,50,width/2-20);ctx.fillText('Солнечные диски',cx2,50,width/2-20);
        drawSphere(ctx,cx1,cy,r,{material:'moon',light:moonLight,ambient:.10},'phase-large');
        const sunDisplayR=Math.min(r*.78,(width/4-10)/2.1,height*.15);
        aperture(cx2,cy,width/4-7,height*.36,sunDisplayR,'aperture-large');
        if(showLabels){
          ctx.fillStyle='#d4e8f3';ctx.font='600 12px ui-monospace,monospace';ctx.fillText(phaseText,cx1,cy+r+26,width/2-18);
          ctx.font='500 10px system-ui,sans-serif';ctx.fillStyle='#9eb9c9';ctx.fillText(`φ = ${phaseDeg.toFixed(2)}°`,cx1,cy+r+43);
          ctx.font='700 11px system-ui,sans-serif';ctx.fillStyle='#e6eef5';wrappedStatus.forEach((line,i)=>ctx.fillText(line,cx2,cy+r+27+15*i,width/2-14));
          const scalePx=.5*sunDisplayR/sunRadiusDeg,scaleY=height-33,scaleX=cx2-scalePx/2;
          ctx.strokeStyle='#b9d4e4';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(scaleX,scaleY);ctx.lineTo(scaleX+scalePx,scaleY);ctx.moveTo(scaleX,scaleY-4);ctx.lineTo(scaleX,scaleY+4);ctx.moveTo(scaleX+scalePx,scaleY-4);ctx.lineTo(scaleX+scalePx,scaleY+4);ctx.stroke();
          ctx.fillStyle='#c9deea';ctx.font='600 10px ui-monospace,monospace';ctx.fillText('0,5°',cx2,scaleY-8);
        }
      }else{
        // Spatial scene. Moon uses true model longitude and transverse
        // angular offset. Visual Sun distance and body sizes are schematic.
        const wide=width>=680;
        const sceneW=wide?width*.71:width;
        const sceneH=wide?height:height-110;
        const sceneCx=sceneW/2,sceneCy=sceneH*.52;
        const phi=phaseDeg*Math.PI/180,beta=offsetDeg*Math.PI/180;
        const earth:Vec3=[0,0,0],moon:Vec3=[Math.cos(phi)*Math.cos(beta),Math.sin(phi)*Math.cos(beta),Math.sin(beta)],sun:Vec3=[1.85,0,0];
        const ring:Vec3[]=Array.from({length:121},(_,i)=>[Math.cos(i*2*Math.PI/120),Math.sin(i*2*Math.PI/120),0]);
        const p=projector(camera,[...ring,sun],{width:sceneW,height:sceneH,centerX:sceneCx,centerY:sceneCy,paddingX:wide?62:44,paddingY:46});
        const {project}=p;
        const path=(points:readonly Vec3[],close=false)=>{
          ctx!.beginPath();points.forEach((v,i)=>{const q=project(v);if(i===0)ctx!.moveTo(q.x,q.y);else ctx!.lineTo(q.x,q.y);});if(close)ctx!.closePath();
        };
        ctx.save();ctx.beginPath();ctx.rect(0,0,sceneW,sceneH);ctx.clip();
        path(ring,true);ctx.fillStyle='rgba(36,96,127,.13)';ctx.fill();ctx.strokeStyle='#739aae';ctx.lineWidth=1;ctx.stroke();
        ctx.strokeStyle='rgba(130,185,207,.30)';ctx.setLineDash([4,4]);
        path([[-1.06,0,0],sun]);ctx.stroke();path([[0,-1.06,0],[0,1.06,0]]);ctx.stroke();ctx.setLineDash([]);
        // Parallel solar rays emphasize propagation direction, not a false
        // oversized shadow cone that would imply a universal eclipse.
        for(const yy of [-.48,-.24,.24,.48]){
          const q0=project([1.58,yy,0]),q1=project([-.98,yy,0]);
          ctx.strokeStyle='rgba(240,200,120,.23)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(q0.x,q0.y);ctx.lineTo(q1.x,q1.y);ctx.stroke();
          const angle=Math.atan2(q1.y-q0.y,q1.x-q0.x);ctx.fillStyle='rgba(240,200,120,.38)';ctx.beginPath();ctx.moveTo(q1.x,q1.y);ctx.lineTo(q1.x-7*Math.cos(angle-.44),q1.y-7*Math.sin(angle-.44));ctx.lineTo(q1.x-7*Math.cos(angle+.44),q1.y-7*Math.sin(angle+.44));ctx.closePath();ctx.fill();
        }
        const ep=project(earth),mp=project(moon),sp=project(sun);
        const light=p.viewVector([1,0,0]);
        path([earth,moon]);ctx.strokeStyle='rgba(194,227,241,.55)';ctx.setLineDash([3,4]);ctx.stroke();ctx.setLineDash([]);
        const arc:Vec3[]=[];for(let i=0;i<=Math.max(1,Math.ceil(phaseDeg/5));i++){const angle=phi*i/Math.max(1,Math.ceil(phaseDeg/5));arc.push([.43*Math.cos(angle),.43*Math.sin(angle),0]);}
        path(arc);ctx.strokeStyle='#96d7f0';ctx.lineWidth=1.5;ctx.stroke();
        const earthR=Math.max(16,Math.min(wide?36:22,p.pxPerUnit*.225))*ep.magnification;
        const moonR=Math.max(9,Math.min(wide?19:12,p.pxPerUnit*.112))*mp.magnification;
        const sunR=Math.max(20,Math.min(wide?43:24,p.pxPerUnit*.30))*sp.magnification;
        const body=(point:ScreenPoint,radius:number,which:'earth'|'moon'|'sun',name:string)=>{
          if(which==='sun')starHalo(ctx!,point.x,point.y,radius);
          drawSphere(ctx!,point.x,point.y,radius,{material:which,light:which==='sun'?[0,0,1]:light,yaw:camera.yaw+12,pitch:camera.elevation-25,ambient:which==='earth'?.13:.085},'eclipse-space-'+which);
          if(showLabels){ctx!.font='700 10px system-ui,sans-serif';ctx!.textAlign='center';ctx!.fillStyle='#d7e4ec';ctx!.fillText(name,Math.max(32,Math.min(sceneW-32,point.x)),Math.min(sceneH-10,point.y+radius+14),65);}
        };
        [{q:ep,r:earthR,kind:'earth' as const,name:'Земля'},{q:mp,r:moonR,kind:'moon' as const,name:'Луна'},{q:sp,r:sunR,kind:'sun' as const,name:'Солнце'}].sort((a,b)=>a.q.depth-b.q.depth).forEach(o=>body(o.q,o.r,o.kind,o.name));
        ctx.restore();
        ctx.textAlign='left';ctx.fillStyle='#dbeaf3';ctx.font='700 11px system-ui,sans-serif';ctx.fillText('СОЛНЦЕ · ЗЕМЛЯ · ЛУНА',13,20);
        ctx.fillStyle='#9db9ca';ctx.font='500 10px system-ui,sans-serif';ctx.fillText('Расстояния, размеры и рельеф условны',13,35,sceneW-26);
        if(showLabels){ctx.fillText(`φ = ${phaseDeg.toFixed(2)}°   β = ${offsetDeg.toFixed(3)}°`,13,sceneH-11,sceneW-24);}
        // Always-visible observer preview. For exact disk analysis, switch
        // to the larger front-on instrument with its angular scale.
        const panelX=wide?sceneW+9:11,panelY=wide?48:sceneH+6;
        const panelW=wide?width-panelX-12:width-22,panelH=wide?height-63:98;
        ctx.fillStyle='rgba(15,35,50,.92)';ctx.strokeStyle='#3d6479';ctx.lineWidth=1;
        ctx.beginPath();ctx.roundRect(panelX,panelY,panelW,panelH,12);ctx.fill();ctx.stroke();
        ctx.fillStyle='#c4d9e5';ctx.font='600 10px system-ui,sans-serif';ctx.textAlign='left';ctx.fillText('ВИД С ЗЕМЛИ',panelX+10,panelY+15);
        const c1=wide?panelX+panelW/2:panelX+panelW*.25,c2=wide?c1:panelX+panelW*.75;
        const y1=wide?panelY+panelH*.29:panelY+48,y2=wide?panelY+panelH*.76:y1;
        const rr=wide?Math.min(57,panelW*.28,panelH*.15):19;
        drawSphere(ctx,c1,y1,rr,{material:'moon',light:moonLight,ambient:.10},'phase-preview');
        aperture(c2,y2,wide?panelW/2-8:panelW*.24,wide?panelH*.24:34,rr*.80,'aperture-preview');
        if(showLabels){ctx.font='600 10px system-ui,sans-serif';ctx.textAlign='center';ctx.fillStyle='#d3e5ef';ctx.fillText(phaseText,c1,y1+rr+13,wide?panelW-12:panelW*.49-8);
          const label=res.eclipseType==='total'?'Полное затмение':res.eclipseType==='annular'?'Кольцеобразное':res.eclipseType==='partial'?'Частичное затмение':'Затмения нет';ctx.fillText(label,c2,y2+rr+13,wide?panelW-12:panelW*.49-8);}
      }
    };

    draw();
    const obs = new ResizeObserver(draw);
    obs.observe(container);
    return () => obs.disconnect();
  }, [phaseDeg, moonRadiusDeg, sunRadiusDeg, offsetDeg, showLabels, res, camera]);

  const handleApplyPreset = (presetId: string): void => {
    labAudio.playClick();
    if (presetId === 'total') {
      setPhaseDeg(0);
      setMoonRadiusDeg(0.28);
      setOffsetDeg(0);
    } else if (presetId === 'annular') {
      setPhaseDeg(0);
      setMoonRadiusDeg(0.24);
      setOffsetDeg(0);
    } else if (presetId === 'full-moon') {
      setPhaseDeg(180);
      setOffsetDeg(0.4);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LabWorkspaceToolbar
            gradeLabel="11 класс • Астрономия"
            title="17. Фазы Луны и солнечные затмения"
            mode={mode}
            onChangeMode={(m) => {
              labAudio.playClick();
              setMode(m);
              if(m==='labwork')resetWork();
            }}
            presets={working?[]:ECLIPSE_PRESETS}
            onApplyPreset={handleApplyPreset}
            vectorLabel="Подписи"
            showVectors={showLabels}
            onToggleVectors={() => setShowLabels((v) => !v)}
            onReset={() => working?resetWork():handleApplyPreset('total')}
          />

          <div ref={containerRef} className="min-h-[400px] flex-1 lg:min-h-[450px]">
            <canvas ref={canvasRef} className="block h-full w-full" role="img" aria-label="Трёхмерное расположение Солнца, Земли и Луны и вид дисков из точки наблюдения на Земле" />
          </div>
          <PlanetariumCameraControls camera={camera} setCamera={setCamera} defaults={ECLIPSE_CAMERA} topLabel="Вид с Земли" />

          <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Освещённость</div>
              <div className="font-mono-tech text-sm font-bold text-sky-700">
                {(res.illuminatedFraction * 100).toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Радиус Луны θL</div>
              <div className="font-mono-tech text-sm font-bold text-slate-800">
                {working?'Измерьте':moonRadiusDeg.toFixed(3)+'°'}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Порог контакта</div>
              <div className="font-mono-tech text-sm font-bold text-emerald-600">
                {working?'Измерьте':res.contactThresholdDeg.toFixed(3)+'°'}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Тип затмения</div>
              <div className="text-xs font-bold text-slate-800">{res.eclipseLabel}</div>
            </div>
          </div>
        </section>
      </div>

      <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Moon className="h-4 w-4 text-sky-600" />
            Геометрия Луны и Солнца
          </h3>
          <div className="space-y-3 text-xs">
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Угол фазы (°)</span>
                <input aria-label="Угол фазы (°)" type="number" min={0} max={360} step={0.01} value={phaseDeg}
                  onChange={(e) => {setPhaseDeg(Math.max(0, Math.min(360, Number(e.target.value))));clearContact();}}
                  className="w-24 rounded border border-slate-200 px-2 py-0.5 text-right font-mono-tech text-sky-700" />
              </div>
              <input aria-label="Угол фазы — ползунок"
                type="range"
                min={0}
                max={360}
                step={0.1}
                value={phaseDeg}
                onChange={(e) => {setPhaseDeg(Number(e.target.value));clearContact();}}
                className="w-full accent-sky-600"
              />
            </div>
            {!working&&<div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Угловой радиус Луны θL (°)</span>
                <span className="font-mono-tech text-slate-800">{moonRadiusDeg.toFixed(3)}°</span>
              </div>
              <input aria-label="Угловой радиус Луны"
                type="range"
                min={0.23}
                max={0.29}
                step={0.005}
                value={moonRadiusDeg}
                onChange={(e) => {setMoonRadiusDeg(Number(e.target.value));clearContact();}}
                className="w-full accent-sky-600"
              />
            </div>}
            <div>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Поперечное смещение β (°)</span>
                <span className="font-mono-tech text-emerald-700">{offsetDeg.toFixed(3)}°</span>
              </div>
              <input aria-label="Поперечное смещение, градусы"
                type="range"
                min={0}
                max={0.6}
                step={0.002}
                value={offsetDeg}
                onChange={(e) => setOffsetDeg(Number(e.target.value))}
                className="w-full accent-emerald-600"
              />
            </div>
          </div>
          {working&&<div className="mt-3 space-y-2 rounded-lg border border-slate-200 p-3 text-xs">
            <p>Известный угловой радиус Солнца θS = 0,266°. Радиус Луны неизвестен. При новолунии найдите края перехода от частичного затмения к отсутствию затмения.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!newMoon||res.eclipseType!=='partial'} onClick={()=>{setInside(offsetDeg);labAudio.playRecord();}} className="rounded bg-sky-700 px-2.5 py-2 font-semibold text-white disabled:opacity-50">Записать: диски перекрываются</button>
              <button type="button" disabled={!newMoon||res.eclipseType!=='none'} onClick={()=>{setOutside(offsetDeg);labAudio.playRecord();}} className="rounded bg-sky-700 px-2.5 py-2 font-semibold text-white disabled:opacity-50">Записать: диски разошлись</button>
            </div>
            <p>Перекрываются: {inside===null?'—':inside.toFixed(3)+'°'} · разошлись: {outside===null?'—':outside.toFixed(3)+'°'}</p>
            {inside!==null&&outside!==null&&recordedContact===null&&<p>Уточните оба отсчёта: разница должна быть не более 0,012°.</p>}
            {recordedContact!==null&&<p>Граница заключена между двумя измерениями. Найдите её середину, затем вычтите известный радиус Солнца.</p>}
          </div>}
          <p className="mt-3 text-xs text-slate-600">Видимое расстояние центров d ≈ {(res.centerSeparationDeg).toFixed(3)}°. Это угол между направлениями на Солнце и Луну, если смотреть с Земли. Для тонкой настройки φ используй числовое поле.</p>
        </div>

        {mode === 'free' ? (
          <LiveFormulaCard
            items={[
              {
                label: '1. Освещённая доля диска',
                symbolic: 'F ≈ (1 − cos φ · cos β) / 2',
                substituted: `(1 − cos(${phaseDeg}°) · cos(${offsetDeg}°)) / 2`,
                result: `${(res.illuminatedFraction * 100).toFixed(1)}%`,
                accentClass: 'text-sky-700',
              },
              {
                label: '2. Порог касания дисков',
                symbolic: 'δконт = θL + θS',
                substituted: `${moonRadiusDeg.toFixed(3)} + ${sunRadiusDeg.toFixed(3)}`,
                result: `${res.contactThresholdDeg.toFixed(3)}°`,
                accentClass: 'text-emerald-600',
              },
            ]}
          />
        ) : (
          <LabWorkPanel automaticSteps={[newMoon,contactValid,false]} automaticAnswerStep
            goal="Измерить угловой радиус Луны по границе солнечного затмения."
            steps={[
              'Установите фазу новолуния (0°). Известен только радиус Солнца: 0,266°.',
              'Изменяйте β. Запишите два близких отсчёта: диски перекрываются и диски разошлись.',
              'Найдите среднее двух отсчётов δконт. Вычислите θL = δконт − θS и проверьте ответ.',
            ]}
            targetLabel="Угловой радиус Луны θL"
            targetUnit="°"
            referenceValue={recordedContact===null?0:recordedContact-sunRadiusDeg}
            absoluteTolerance={.003}
            disabledReason={contactValid?undefined:'Сначала в новолуние снимите два отсчёта у границы контакта дисков (перекрываются / разошлись).'}
            hintText="При внешнем касании центры дисков разделены суммой их угловых радиусов. Используйте середину своей пары отсчётов."
          />
        )}
      </aside>
    </div>
  );
};
