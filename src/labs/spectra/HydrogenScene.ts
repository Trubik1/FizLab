import { bounds3, PerspectiveCamera, MeshScene, type Vec3, type ViewRect, sceneBackground, roundPanel, plateShadow, mul3, add3 } from '../quantumScene3d';
import { energyLevelEv, type SpectrumTransition } from '../../physics/spectra';

const metal={color:'#8299a4',outline:'rgba(46,77,90,.2)'};
const dark={color:'#3c5563',outline:'rgba(38,64,76,.3)'};
const lightMetal={color:'#c5d4dc',outline:'rgba(81,111,123,.23)'};
const glass={color:'#9cc8d9',alpha:.23,outline:'rgba(105,164,187,.34)'};
const brass={color:'#b49a60'};
const black={color:'#253c48'};
const D_NM=1000; // Ideal illustrative grating: 1000 lines/mm, normal incidence.
const h=1.42;
const pivot:Vec3=[.45,h,0];
export function gratingAngle(wavelengthNm:number):number|null{
  return wavelengthNm>0&&wavelengthNm<D_NM?Math.asin(wavelengthNm/D_NM):null;
}
function drawInstrument(ctx:CanvasRenderingContext2D,r:ViewRect,transition:SpectrumTransition,yaw:number,showLabels:boolean){
  const visible=transition.wavelengthNm>=380 && transition.wavelengthNm<=750;
  const absorption=transition.process==='absorption';
  const angle=gratingAngle(transition.wavelengthNm);
  const theta=angle??0;
  const axis:Vec3=[Math.cos(theta),0,Math.sin(theta)];
  const eyeAngle=Math.PI*.115+yaw;
  const camera=new PerspectiveCamera([Math.sin(eyeAngle)*16,7.3,Math.cos(eyeAngle)*16],[0,.7,.6],
    {x:r.x+7,y:r.y+18,w:r.w-14,h:r.h-46},bounds3([-5.65,-.28,-2.75],[5.3,2.66,3.3]));
  const groundFeet=new MeshScene(camera),ground=new MeshScene(camera),rails=new MeshScene(camera),stage=new MeshScene(camera),stageTop=new MeshScene(camera);
  const s=new MeshScene(camera);
  // Ground plane and goniometer drawn before the mounted optics. Their large
  // surfaces cannot incorrectly overpaint the small components in a painter pass.
  ground.box([-.1,-.02,.18],[10.8,.33,5.7],dark);
  ground.box([-.1,.145,.18],[10.73,.09,5.65],lightMetal);
  for(const z of [-.64,.64]) rails.box([-1.9,.25,z],[6.65,.12,.12],metal);
  for(const x of [-5.1,4.9])for(const z of [-2.44,2.80])groundFeet.cylinder([x,-.29,z],[x,-.12,z],.19,black,12,true);
  // Bench screws sit on the plate, separate from the feet beneath it.
  for(const x of [-5.1,4.9])for(const z of [-2.44,2.80])rails.cylinder([x,.19,z],[x,.21,z],.075,metal,12,true);
  function mount(x:number,z:number,top:number){
    s.box([x,.3,z],[.75,.16,.64],dark);
    s.cylinder([x,.37,z],[x,top,z],.105,metal,16);
    s.cylinder([x,.40,z],[x,.52,z],.17,lightMetal,16);
  }
  // Actual discharge / absorption cell, vertical glass cylinder with metal end caps.
  mount(-3.72,0,.7);
  s.box([-3.72,.65,0],[.83,.24,.73],dark);
  const tx=-3.72;
  s.cylinder([tx,.77,0],[tx,2.37,0],.27,glass,22,false);
  s.cylinder([tx,.84,0],[tx,2.29,0],.115,absorption
    ?{color:'#eff5ee',alpha:.16}:{color:visible?transition.colorHex:'#92b8c4',alpha:visible?.86:.28,glow:visible},18,true);
  s.cylinder([tx,.77,0],[tx,.91,0],.34,metal,20);
  s.cylinder([tx,2.23,0],[tx,2.39,0],.34,metal,20);
  s.cylinder([tx,2.38,0],[tx,2.55,0],.13,brass,12);
  if(absorption){
    // Broadband lamp illuminating the hydrogen in the cell, not an emitting colored cell.
    mount(-5.0,0,h);
    s.cylinder([-5.34,h,0],[-4.61,h,0],.36,dark,18);
    s.cylinder([-4.62,h,0],[-4.54,h,0],.27,{color:'#fff0c5',glow:true},18);
    s.line([-4.54,h,0],[tx-.27,h,0],'#ead8a2',2,1);
  }
  // Entrance slit: paired metal jaws leave a real gap at the beam axis.
  mount(-2.65,0,h-.45);
  for(const zz of [-.225,.225])s.box([-2.65,h,zz],[.13,.91,.39],dark);
  s.box([-2.65,h+.44,0],[.15,.09,.92],metal);
  s.box([-2.65,h-.44,0],[.15,.09,.92],metal);
  // Collimating barrel with fitted collars and a translucent front lens.
  mount(-1.63,0,h-.35);
  s.cylinder([-2.40,h,0],[-.86,h,0],.26,dark,24);
  s.cylinder([-2.42,h,0],[-2.26,h,0],.32,metal,20);
  s.cylinder([-.98,h,0],[-.80,h,0],.32,metal,20);
  s.cylinder([-.80,h,0],[-.77,h,0],.22,{color:'#77b5c4',alpha:.88},24);
  // Grating rack, finely etched lines perpendicular to dispersion.
  mount(.45,0,h-.54);
  s.box([.45,h,0],[.10,1.12,1.07],metal);
  s.box([.39,h,0],[.026,.86,.82],{color:'#7eafc1'});
  for(let i=-7;i<=7;i++) {
    const z=i*.051;
    s.line([.393,h-.4,z],[.393,h+.4,z],'#d0e6e9',.62,.66);
    s.line([.508,h-.4,z],[.508,h+.4,z],'#bedce6',.62,.60);
  }
  // Goniometer: engraved arc in the actual diffraction plane, detector swivels
  // about the same grating point. The first-order angle is arcsin(λ/d).
  stage.cylinder([.45,.21,0],[.45,.29,0],2.44,metal,48);
  stageTop.cylinder([.45,.29,0],[.45,.32,0],2.30,lightMetal,48);
  for(let deg=0;deg<=85;deg+=5){
    const a=deg*Math.PI/180,rr=[Math.cos(a),0,Math.sin(a)] as Vec3;
    stageTop.line(add3([.45,.325,0],mul3(rr,2.29)),add3([.45,.325,0],mul3(rr,deg%15===0?2.09:2.20)),'#415b68',deg%15===0?1.5:.8);
  }
  const armCenter=add3([.45,.41,0],mul3(axis,1.37));
  s.box(armCenter,[2.75,.16,.27],dark,-theta);
  const detectorBase=add3([.45,.49,0],mul3(axis,2.72));
  s.box(detectorBase,[.66,.20,.66],dark,-theta);
  s.cylinder(add3(detectorBase,[0,.12,0]),add3(pivot,mul3(axis,2.72)),.115,metal,18);
  // A steerable short collecting telescope with optical head and readout.
  s.cylinder(add3(pivot,mul3(axis,2.15)),add3(pivot,mul3(axis,3.36)),.31,dark,24);
  s.cylinder(add3(pivot,mul3(axis,2.14)),add3(pivot,mul3(axis,2.28)),.37,lightMetal,24);
  s.cylinder(add3(pivot,mul3(axis,2.11)),add3(pivot,mul3(axis,2.14)),.26,{color:'#81afbe',alpha:.86},24);
  s.cylinder(add3(pivot,mul3(axis,3.22)),add3(pivot,mul3(axis,3.38)),.35,metal,20);
  const status=add3(pivot,mul3(axis,3.15));status[1]+=.39;
  s.box(status,[.6,.34,.7],black,-theta);
  s.box(add3(status,[0,.175,0]),[.42,.026,.48],{color:visible&&!absorption?transition.colorHex:'#b5d2d8',glow:true},-theta);
  // Diagrammatic light paths between instruments. Invisible transitions use
  // a dashed neutral guide, explicitly labelled; no colored UV/IR light.
  const rayColor=absorption?'#b99144':visible?transition.colorHex:'#718997';
  const dash=!visible&&!absorption?[4,4]:undefined;
  if(visible&&!absorption)s.line([tx+.27,h,0],[-2.72,h,0],rayColor,4,.22);
  s.line([tx+.27,h,0],[-2.72,h,0],rayColor,2.2,.98,dash);
  s.line([-2.57,h,0],[-2.42,h,0],rayColor,1.65,.9,dash);
  if(visible&&!absorption)s.line([-.77,h,0],[.39,h,0],rayColor,4,.22);
  s.line([-.77,h,0],[.39,h,0],rayColor,2.1,.98,dash);
  if(angle!==null){
    const target=add3(pivot,mul3(axis,2.09));
    if(!absorption&&visible)s.line(pivot,target,rayColor,4,.16);
    s.line(pivot,target,absorption?'#b99144':visible?rayColor:'#718997',1.8,.95,!visible?[4,4]:undefined);
  }
  // Bench shadow follows perspective, not a fixed illustration.
  const foot=camera.project([0,-.31,1]);
  ctx.save();ctx.beginPath();ctx.rect(r.x,r.y,r.w,r.h);ctx.clip();
  plateShadow(ctx,foot.x,foot.y+16,r.w*.43,r.h*.12);groundFeet.render(ctx);ground.render(ctx);rails.render(ctx);stage.render(ctx);stageTop.render(ctx);s.render(ctx);ctx.restore();
  ctx.fillStyle='#38515e';ctx.font='700 10px system-ui';ctx.textBaseline='alphabetic';ctx.textAlign='left';
  ctx.fillText(absorption?'ИСТОЧНИК + ЯЧЕЙКА H':'ГАЗОРАЗРЯДНАЯ ТРУБКА H',r.x+8,r.y+13,r.w-16);
  if(showLabels){
    // Fixed numbered tags connect the projected apparatus to a readable legend.
    const items:[[Vec3,string], [Vec3,string], [Vec3,string], [Vec3,string]] = [
      [[tx,2.58,0],'1'], [[-1.65,h+.36,0],'2'], [[.45,h+.62,0],'3'], [add3(status,[0,.25,0]),'4']
    ];
    const tagPositions:{x:number,y:number}[]=[];
    for(const [world,tag] of items){
      const v=camera.project(world);let px=v.x,py=v.y-10;
      for(const other of tagPositions)if(Math.hypot(px-other.x,py-other.y)<20)py-=20;
      px=Math.max(r.x+12,Math.min(r.x+r.w-12,px));py=Math.max(r.y+22,Math.min(r.y+r.h-38,py));
      tagPositions.push({x:px,y:py});
      ctx.strokeStyle='#657d88';ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(v.x,v.y);ctx.lineTo(px,py);ctx.stroke();
      ctx.beginPath();ctx.arc(px,py,8.2,0,Math.PI*2);ctx.fillStyle='#f9fcfc';ctx.fill();ctx.strokeStyle='#748f9c';ctx.stroke();
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#334e5c';ctx.font='700 10px ui-monospace,monospace';ctx.fillText(tag,px,py);
    }
    ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.font='600 10px system-ui';
    ctx.fillStyle='#435d6b';ctx.fillText('1 — водород   2 — коллиматор',r.x+8,r.y+r.h-17,r.w-16);
    ctx.fillText('3 — решётка 1000 штр./мм   4 — приёмник',r.x+8,r.y+r.h-4,r.w-16);
  }
}

function energyMonitor(ctx:CanvasRenderingContext2D,r:ViewRect,nFrom:number,nTo:number,transition:SpectrumTransition,showLabels:boolean){
  roundPanel(ctx,r.x,r.y,r.w,r.h,'#243b4a','#48636e',9);
  roundPanel(ctx,r.x+7,r.y+26,r.w-14,r.h-34,'#0e2334','#182e3d',5);
  ctx.fillStyle='#d6e5ea';ctx.textAlign='left';ctx.font='700 10px system-ui';
  ctx.fillText('ЭНЕРГЕТИЧЕСКИЕ УРОВНИ',r.x+11,r.y+17,r.w-22);
  const x1=r.x+47, x2=r.x+r.w-76;
  const top=r.y+48,bot=r.y+r.h-29;
  const levelY=(n:number)=>bot-(n-1)/5*(bot-top);
  for(let n=1;n<=6;n++){
    const active=n===nFrom||n===nTo,y=levelY(n);
    ctx.strokeStyle=active?'#73c9de':'#56798c';ctx.lineWidth=active?2:1;
    ctx.beginPath();ctx.moveTo(x1,y);ctx.lineTo(x2,y);ctx.stroke();
    ctx.fillStyle=active?'#ecf8fa':'#b9d1db';ctx.font='600 10px ui-monospace,monospace';ctx.textAlign='right';ctx.textBaseline='middle';
    ctx.fillText(`n=${n}`,x1-5,y);
    ctx.textAlign='left';ctx.fillText(`${energyLevelEv(n).toFixed(2)} эВ`,x2+5,y,r.w-(x2-r.x)-11);
  }
  const y1=levelY(nFrom),y2=levelY(nTo),ax=(x1+x2)/2;
  const col=transition.wavelengthNm>=380&&transition.wavelengthNm<=750?transition.colorHex:'#dfdce0';
  const dir=Math.sign(y2-y1);
  ctx.strokeStyle=col;ctx.fillStyle=col;ctx.lineWidth=3;
  ctx.beginPath();ctx.moveTo(ax,y1);ctx.lineTo(ax,y2);ctx.stroke();ctx.beginPath();ctx.moveTo(ax,y2);ctx.lineTo(ax-5,y2-dir*8);ctx.lineTo(ax+5,y2-dir*8);ctx.closePath();ctx.fill();
  ctx.fillStyle='#bdcfd7';ctx.font='500 9.5px system-ui';ctx.textAlign='center';ctx.textBaseline='alphabetic';
  ctx.fillText(showLabels?'Условный масштаб уровней':'Уровни n = 1…6',r.x+r.w/2,r.y+r.h-14,r.w-22);
}

function spectrumMonitor(ctx:CanvasRenderingContext2D,r:ViewRect,transition:SpectrumTransition,hideReading:boolean){
  roundPanel(ctx,r.x,r.y,r.w,r.h,'#2b4351','#4c6470',8);
  ctx.fillStyle='#eaf5f6';ctx.textAlign='left';ctx.font='700 10px system-ui';
  const visible=transition.wavelengthNm>=380&&transition.wavelengthNm<=750;
  const absorption=transition.process==='absorption';
  const theta=gratingAngle(transition.wavelengthNm);
  const main=hideReading?'ИЗЛУЧЕНИЕ · СНИМИТЕ ОТСЧЁТ':`${absorption?'ПОГЛОЩЕНИЕ':'ИЗЛУЧЕНИЕ'}  ·  λ = ${transition.wavelengthNm.toFixed(1)} нм`;
  ctx.fillText(main,r.x+12,r.y+16,r.w-24);
  ctx.fillStyle='#bed5df';ctx.font='500 10px system-ui';
  const subtitle=hideReading?'Положение линии на шкале':visible?`${transition.seriesName} · угол первого порядка ${((theta??0)*180/Math.PI).toFixed(1)}°`:
    `${transition.rangeLabel} · ${theta===null?'1-й порядок невозможен':'ход луча показан условно'}`;
  ctx.fillText(subtitle,r.x+12,r.y+30,r.w-24);
  const x=r.x+17,w=r.w-34,y=r.y+37;
  const spectrum=ctx.createLinearGradient(x,0,x+w,0);
  for(const [nm,c] of [[380,'#46238f'],[420,'#633ed8'],[450,'#3552df'],[480,'#2696ec'],[505,'#21baa8'],[540,'#48bd52'],[575,'#dae046'],[600,'#f3ac38'],[640,'#ed5536'],[750,'#812026']] as const)spectrum.addColorStop((nm-380)/370,c);
  ctx.fillStyle=absorption?spectrum:'#050d17';ctx.fillRect(x,y,w,23);ctx.strokeStyle='#526977';ctx.lineWidth=1;ctx.strokeRect(x,y,w,23);
  if(visible){
    const lineX=x+(transition.wavelengthNm-380)/370*w;
    ctx.save();ctx.strokeStyle=absorption?'#050d17':transition.colorHex;
    if(!absorption){ctx.shadowBlur=7;ctx.shadowColor=transition.colorHex;}
    ctx.lineWidth=2.7;ctx.beginPath();ctx.moveTo(lineX,y+1);ctx.lineTo(lineX,y+22);ctx.stroke();ctx.restore();
  } else {
    ctx.fillStyle=absorption?'#111b24':'#c2d8df';ctx.font='600 9.5px system-ui';ctx.textAlign='center';
    ctx.fillText(absorption?'Нет линии поглощения в видимой области':'Видимой линии нет',x+w/2,y+15,w-10);
  }
  ctx.fillStyle=spectrum;ctx.fillRect(x,y+28,w,5);
  for(const nm of [380,450,550,650,750]){
    const lx=x+(nm-380)/370*w;ctx.strokeStyle='#a9c0c9';ctx.lineWidth=.75;
    ctx.beginPath();ctx.moveTo(lx,y+34);ctx.lineTo(lx,y+38);ctx.stroke();ctx.fillStyle='#d9e8ec';ctx.textAlign='center';
    ctx.font='500 9px ui-monospace,monospace';ctx.fillText(nm===750?'750 нм':String(nm),lx,y+49,36);
  }
}

export function drawHydrogenScene(ctx:CanvasRenderingContext2D,w:number,h:number,nFrom:number,nTo:number,transition:SpectrumTransition,yaw:number,showLabels:boolean,hideReading=false) {
  sceneBackground(ctx,w,h);
  if(w<620){
    const sceneH=Math.max(220,Math.round(h*.46));
    drawInstrument(ctx,{x:4,y:4,w:w-8,h:sceneH},transition,yaw,showLabels);
    const y=sceneH+9;
    energyMonitor(ctx,{x:8,y,w:w-16,h:h-y-112},nFrom,nTo,transition,showLabels);
  } else {
    const sceneW=Math.round(w*.65);
    drawInstrument(ctx,{x:7,y:4,w:sceneW-14,h:h-117},transition,yaw,showLabels);
    energyMonitor(ctx,{x:sceneW,y:14,w:w-sceneW-12,h:h-127},nFrom,nTo,transition,showLabels);
  }
  spectrumMonitor(ctx,{x:8,y:h-105,w:w-16,h:97},transition,hideReading);
}
