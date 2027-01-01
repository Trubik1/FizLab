import {
  apparentSpectralPositionCm, SCHOOL_PLATE_HALF_CM, SCHOOL_RED_NM, SCHOOL_VIOLET_NM,
} from '../../physics/diffraction';
import { background, beam, box, camera, corners, cylinder, fillPoly, label, line, mesh, type V3, type Face } from '../optical3d/project';

const HALF=SCHOOL_PLATE_HALF_CM;
const VIOLET=SCHOOL_VIOLET_NM,RED=SCHOOL_RED_NM;
export interface EyeGeometry {
  left:number;right:number;top:number;bottom:number;toPx:(cm:number)=>number;toCm:(x:number)=>number;
}
export type Reticles={left:number;right:number};

function colorForNm(nm:number):string {
  const anchors=[[400,123,65,255],[440,61,103,255],[490,42,216,237],[530,61,230,112],[570,243,229,66],[590,255,170,33],[650,255,70,50],[760,210,44,42]];
  const i=Math.max(1,anchors.findIndex(a=>nm<=a[0])),a=anchors[i-1],b=anchors[i];
  const t=Math.max(0,Math.min(1,(nm-a[0])/(b[0]-a[0])));
  return `rgb(${[1,2,3].map(k=>Math.round(a[k]+t*(b[k]-a[k]))).join(',')})`;
}
function text(ctx:CanvasRenderingContext2D,s:string,x:number,y:number,color='#d1e0e6',size=11,align:CanvasTextAlign='center'){
  ctx.font=`600 ${size}px system-ui,sans-serif`;ctx.textAlign=align;ctx.textBaseline='alphabetic';ctx.fillStyle=color;ctx.fillText(s,x,y);
}
function panel(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number,fill:string|CanvasGradient,stroke?:string){
  ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
}
function line2(ctx:CanvasRenderingContext2D,x1:number,y1:number,x2:number,y2:number,col:string,width=1,dashed=false){
  ctx.save();ctx.setLineDash(dashed?[4,4]:[]);ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.strokeStyle=col;ctx.lineWidth=width;ctx.stroke();ctx.restore();
}

/** Observed angular image looking through the grating. The pattern is not
 * incident illumination on the physical black plate — it appears in the
 * observer's sightline, referenced to the plate's transverse ruler. */
export function drawEyeView(ctx:CanvasRenderingContext2D,w:number,h:number,distance:number,density:number,reticles:Reticles,showReticles:boolean,order:number,magnified=false):EyeGeometry{
  const mobile=w<500,half=magnified?HALF/2:HALF;
  const back=ctx.createRadialGradient(w/2,h*.45,8,w/2,h*.48,Math.max(w,h)*.68);
  back.addColorStop(0,'#22343e');back.addColorStop(.55,'#101e28');back.addColorStop(1,'#050b10');ctx.fillStyle=back;ctx.fillRect(0,0,w,h);
  const plateW=Math.min(w-18,850),plateH=Math.min(h-99,mobile?252:294),left=(w-plateW)/2,right=left+plateW,top=Math.max(45,(h-plateH)/2-7),bottom=top+plateH;
  const cx=w/2,scale=plateW/(half*2),toPx=(cm:number)=>cx+cm*scale,toCm=(x:number)=>(x-cx)/scale;

  // The view is frontal, to read the scale without perspective distortion.
  // Thin blackened-metal board, real fasteners and the central slit.
  ctx.save();ctx.shadowColor='rgba(0,0,0,.8)';ctx.shadowBlur=18;ctx.shadowOffsetY=6;
  const metal=ctx.createLinearGradient(left,top,right,bottom);metal.addColorStop(0,'#41515b');metal.addColorStop(.38,'#1f3039');metal.addColorStop(1,'#0e171e');
  panel(ctx,left-3,top-3,plateW+6,plateH+6,5,metal,'#657781');ctx.restore();
  const matte=ctx.createLinearGradient(left,top,right,bottom);matte.addColorStop(0,'#161e24');matte.addColorStop(.45,'#090e13');matte.addColorStop(1,'#121a20');
  panel(ctx,left,top,plateW,plateH,3,matte,'#56636c');
  for(const x of [left+7,right-7])for(const y of [top+7,bottom-7]){
    ctx.beginPath();ctx.arc(x,y,2.4,0,2*Math.PI);ctx.fillStyle='#6a7a84';ctx.fill();
    line2(ctx,x-1.3,y+1,x+1.3,y-1,'#15232c',.8);
  }
  const barTop=top+30,barBottom=bottom-54,barHeight=barBottom-barTop;
  const taper=(y:number)=>Math.min(1,(y-barTop)/19,(barBottom-y)/19);

  // All visible colour locations are derived from x=L tan(asin(kλ/d)).
  // For each shown order, paint a continuous apparent spectral image. The
  // white central slit is zero order and does not disperse.
  ctx.save();ctx.beginPath();ctx.rect(left+2,top+12,plateW-4,plateH-48);ctx.clip();
  ctx.globalCompositeOperation='screen';
  for(const k of [2,1])for(const sign of [-1,1]){
    const edge0=apparentSpectralPositionCm(VIOLET,density,distance,k),edge1=apparentSpectralPositionCm(RED,density,distance,k);
    if(edge0===null||edge1===null)continue;
    const lo=Math.min(sign*edge0,sign*edge1),hi=Math.max(sign*edge0,sign*edge1);
    const x1=toPx(Math.max(-half,lo)),x2=toPx(Math.min(half,hi));if(x2<=x1)continue;
    const gradient=ctx.createLinearGradient(toPx(sign*edge0),0,toPx(sign*edge1),0);
    for(let nm=VIOLET;nm<=RED;nm+=4){
      const at=apparentSpectralPositionCm(nm,density,distance,k);if(at===null)continue;
      const t=(at-edge0)/Math.max(.0001,edge1-edge0);
      gradient.addColorStop(Math.max(0,Math.min(1,t)),colorForNm(nm));
    }
    const finalPos=apparentSpectralPositionCm(RED,density,distance,k);
    if(finalPos!==null)gradient.addColorStop(1,colorForNm(RED));
    // Far end and near end of the spectral bands are softly feathered
    // vertically only; their horizontal boundary stays at its true reading.
    ctx.fillStyle=gradient;ctx.globalAlpha=k===1?.96:.69;
    ctx.fillRect(x1,barTop,x2-x1,barHeight);
    ctx.save();ctx.globalAlpha=k===1?.18:.11;ctx.shadowColor=k===1?'#b1afed':'#8c83cf';ctx.shadowBlur=7;ctx.fillStyle=gradient;ctx.fillRect(x1,barTop+2,x2-x1,barHeight-4);ctx.restore();
    // Small feather in height from a dark transparent overlay below.
  }
  ctx.globalAlpha=1;
  const slitWidth=Math.max(1.2,Math.min(3,scale*.14));
  ctx.shadowColor='#fffdec';ctx.shadowBlur=12;ctx.fillStyle='#fffdf6';ctx.fillRect(cx-slitWidth/2,barTop-7,slitWidth,barHeight+14);ctx.shadowBlur=4;
  ctx.fillRect(cx-slitWidth/2,barTop-7,slitWidth,barHeight+14);
  ctx.restore();
  // Fade the vertical ends only, not the physical transverse reading.
  for(let i=0;i<18;i++){const y1=barTop+i,y2=barBottom-i-1,a=.42*(1-Math.max(0,taper(y1)));
    ctx.fillStyle=`rgba(9,14,19,${a})`;ctx.fillRect(left+2,y1,plateW-4,1);ctx.fillRect(left+2,y2,plateW-4,1);}

  const scaleY=bottom-33;
  line2(ctx,left+1,scaleY,right-1,scaleY,'#8ea5ae',1.1);
  // Millimetre graduations, each centred on the same virtual coordinate x.
  // On a phone preserve the physical scale and show only legible fine marks.
  const tickStep=scale>=24?.1:scale>=12?.2:.5;
  for(let i=0;i<=Math.round(half*2/tickStep);i++){
    const cm=-half+i*tickStep,dist=Math.abs(cm-Math.round(cm)),major=dist<.02,halfTick=Math.abs(cm*2-Math.round(cm*2))<.02;
    line2(ctx,toPx(cm),scaleY,toPx(cm),scaleY-(major?12:halfTick?8:4),major?'#c1d3d9':'#657b87',major?.85:.55);
  }
  const every=mobile?(magnified?2:3):1;
  for(let cm=-half;cm<=half;cm+=every){
    const px=toPx(cm);
    if(cm===-half)text(ctx,'−'+half,px+2,scaleY+14,'#d2dfe5',9,'left');
    else if(cm===half)text(ctx,'+'+half,px-2,scaleY+14,'#d2dfe5',9,'right');
    else text(ctx,cm<0?'−'+Math.abs(cm):cm>0?'+'+cm:'0',px,scaleY+14,'#b8cdd5',mobile?9:10);
  }
  text(ctx,'см',cx,bottom-4,'#9cb1bc',9);
  // Order captions follow the real spectral centres. Suppress if near each
  // other at small L on a narrow phone; the pattern itself is never removed.
  text(ctx,'0',cx,top+22,'#f0f6f7',10);
  const labelsPlaced:number[]=[cx];
  for(const k of [1,2])for(const sign of [-1,1]){
    const y1=apparentSpectralPositionCm(VIOLET,density,distance,k),y2=apparentSpectralPositionCm(RED,density,distance,k);
    if(y1===null||y2===null||y1>half)continue;
    const x=toPx(sign*(y1+Math.min(half,y2))/2);
    if(labelsPlaced.some(p=>Math.abs(p-x)<(mobile?18:24)))continue;
    labelsPlaced.push(x);text(ctx,(sign<0?'−':'+')+k,x,top+22,k===order?'#e5eff2':'#9daeb8',10);
  }
  if(showReticles){
    for(const [x,side] of [[-reticles.left,'left'],[reticles.right,'right']] as const){
      if(Math.abs(x)>half)continue;
      const px=toPx(x),color='#d9faff';
      line2(ctx,px,barTop-6,px,scaleY+1,color,1.25,true);
      ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(px,scaleY+1);ctx.lineTo(px-5,scaleY-7);ctx.lineTo(px+5,scaleY-7);ctx.closePath();ctx.fill();
      // Readings kept outside the spectrum and near each independent handle.
      const reading=(side==='left'?'−':'+')+Math.abs(x).toFixed(1);
      const ww=37,xx=Math.max(left,Math.min(right-ww,side==='left'?px-ww-2:px+2));
      const yy=top-17;
      panel(ctx,xx,yy,ww,15,3,'#1d3946','#91bdc9');text(ctx,reading,xx+ww/2,yy+10,'#e6f8fa',9);
      line2(ctx,px,top-1,px,barTop-6,'#91bdc9',.85,true);
    }
  }
  text(ctx,magnified?'Увеличенная шкала ×2':mobile?'Вид через решётку':'Вид через решётку · наблюдаемые изображения щели',w/2,18,'#e0edf2',mobile?11:12);
  text(ctx,`L = ${distance.toFixed(0)} см   ·   N = ${Number(density.toFixed(4))} штр/мм`,w/2,h-18,'#aac2ce',11);
  return {left,right,top,bottom,toPx,toCm};
}

/** Actual school apparatus: ruler 0–50 cm, grating at the eye end, black
 * slit plate on a sliding holder, lamp behind the plate. No spectral colours
 * are drawn on its physical face. Coordinates are centimetres. */
export function drawSchoolBench(ctx:CanvasRenderingContext2D,w:number,h:number,distance:number,density:number,showLight:boolean){
  background(ctx,w,h);
  const L=distance,Z=8,mid=28,axis=(x:number,y=0,z=Z):V3=>[x,y,z];
  const c=camera([mid-58,-72,51],[mid,0,5],[
    ...corners([-5,-16,-1],[66,16,0]),...corners([19.5,-12.2,2],[50.5,12.2,14.4]),...corners([57,-4,1],[66,4,13]),...corners([-2,-3,1],[2,3,13])
  ],w,h,w<500?5:16,35);
  const steel:[number,number,number]=[164,184,191],dark:[number,number,number]=[46,63,73],black:[number,number,number]=[25,29,32];
  mesh(ctx,c,box([-5,-16,-1],[66,16,-.15],[69,87,98],1,'#83959f'));
  fillPoly(ctx,c,[axis(-5,-16,-.14),axis(66,-16,-.14),axis(66,16,-.14),axis(-5,16,-.14)],'#30434e','#677b85',.8);
  // The physical ruler continues to the 50 cm stop even with the plate closer.
  mesh(ctx,c,box([0,-2.1,0],[50,2.1,.45],[186,167,126],1,'#7b6f57'));
  fillPoly(ctx,c,[axis(0,-2.1,.46),axis(50,-2.1,.46),axis(50,2.1,.46),axis(0,2.1,.46)],'#c7b692','#d9cbad',.9);
  line(ctx,c,[axis(0,-1.95,.48),axis(50,-1.95,.48)],'#8a7653',.85);
  for(let x=0;x<=50;x++){
    const len=x%10===0?1.35:x%5===0?.95:.55;
    line(ctx,c,[axis(x,-1.96,.48),axis(x,-1.96+len,.48)],'#5e4c31',x%10===0?1.1:.7);
    if(x%10===0){const p=c.project(axis(x,-2.8,.45));label(ctx,w,String(x),p.x,p.y+3,{size:w<500?8:10,color:'#edf2ed',back:true});}
  }
  const grating:Face[]=[
    ...box([-1.5,-3.4,.48],[1.5,3.4,1.8],dark,1,'#889da5'),
    ...box([-.40,-2.9,3.6],[.40,-2.3,12.4],steel),
    ...box([-.40,2.3,3.6],[.40,2.9,12.4],steel),
    ...box([-.40,-2.3,11.8],[.40,2.3,12.4],steel),
    ...box([-.40,-2.3,3.6],[.40,2.3,4.2],steel),
    ...cylinder([0,0,1.8],[0,0,3.6],.48,steel,16)
  ];mesh(ctx,c,grating);
  fillPoly(ctx,c,[axis(0,-2.3,4.2),axis(0,2.3,4.2),axis(0,2.3,11.8),axis(0,-2.3,11.8)],'rgba(108,175,192,.45)','#a2d4df');
  for(let y=-2.1;y<=2.12;y+=.42)line(ctx,c,[axis(-.02,y,4.4),axis(-.02,y,11.6)],'rgba(207,239,245,.70)',.7);
  // Lamp is behind the slit plate and is a separate light source. A real
  // opaque plate blocks most light in the apparatus view.
  mesh(ctx,c,[
    ...box([58,-3.3,0],[65,3.3,1.1],dark),
    ...cylinder([61.8,0,1.1],[61.8,0,Z-2.5],.8,steel,16),
    ...cylinder(axis(64.7),axis(59.4),2.8,[134,153,163],28),
    ...cylinder(axis(59.4),axis(59.2),2.36,[240,239,212],28),
    ...cylinder(axis(64.7),axis(65.6),2.4,dark,24)
  ]);
  // Slider gripping the ruler and two matte leaves with a true open slit.
  mesh(ctx,c,[
    ...box([L-2,-2.9,.45],[L+2,2.9,1.6],dark,1,'#8295a0'),
    ...cylinder([L,2.45,1.6],[L,2.45,2.4],.55,steel,12),
    ...box([L-.18,-12,3],[L+.18,-.075,14],black,1,'#687980'),
    ...box([L-.18,.075,3],[L+.18,12,14],black,1,'#687980'),
    ...box([L-.5,-12.15,2.6],[L+.5,12.15,3],dark),
    ...box([L-.5,-12.15,14],[L+.5,12.15,14.35],dark),
    ...cylinder([L,0,1.6],[L,0,2.7],.32,steel,16)
  ]);
  // Front scale engraved on the black plate, not on the lamp.
  line(ctx,c,[axis(L-.19,-11.7,4.25),axis(L-.19,11.7,4.25)],'#81919a',.65);
  for(let q=-11;q<=11;q++){
    line(ctx,c,[axis(L-.20,q,4.25),axis(L-.20,q,q%2===0?4.85:4.55)],'#9daab0',.55);
  }
  line(ctx,c,[axis(L-.19,0,4.95),axis(L-.19,0,12.5)],'#f1ead3',1.35);
  if(showLight){
    // One straight central transmitted path only. Diffraction spectra are
    // apparent off-axis images visible when looking through the grating.
    beam(ctx,c,axis(59.2),axis(L+.19),'#fff7db',1.2);
    beam(ctx,c,axis(L-.19),axis(0),'#fff7db',1.2);
    beam(ctx,c,axis(-.25),axis(-3.5),'#fff7db',.85,true);
  }
  line(ctx,c,[axis(0,-5.2,.6),axis(L,-5.2,.6)],'#95c6db',1,true);
  for(const x of [0,L])line(ctx,c,[axis(x,-6,.6),axis(x,-4.4,.6)],'#f0f6f8',1.1);
  const dist=c.project(axis(L/2,-5.2,.6)),g=c.project(axis(0,0,12.4)),s=c.project(axis(L,0,14.5)),lamp=c.project(axis(62,0,11.5));
  label(ctx,w,`L = ${distance.toFixed(0)} см`,dist.x,dist.y+14,{size:11,back:true});
  label(ctx,w,'Решётка',g.x,g.y-7,{size:10,back:true});
  label(ctx,w,'Пластинка со щелью',s.x,s.y-8,{size:w<500?9:10,back:true});
  label(ctx,w,'Лампа',lamp.x+9,lamp.y+9,{size:10,back:true});
  const eye=c.project(axis(-3.5,0,Z));label(ctx,w,'Глаз',eye.x-5,eye.y+17,{size:10,back:true});
  label(ctx,w,'Школьный прибор с линейкой 0–50 см',w/2,19,{size:12});
  label(ctx,w,w<500?'Цвета видны через решётку':`N = ${Number(density.toFixed(4))} штр/мм · Цветные изображения видны через решётку`,w/2,h-16,{size:w<500?10:11});
  return c;
}
