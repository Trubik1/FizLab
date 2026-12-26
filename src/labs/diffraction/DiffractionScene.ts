import type { DiffractionResult } from '../../physics/diffraction';
import { background, beam, box, camera, corners, cylinder, fillPoly, label, line, mesh, type V3, type Face } from '../optical3d/project';

interface SceneOptions {
  wavelength:number;
  density:number;
  distance:number;
  white:boolean;
  showRays:boolean;
  result:DiffractionResult;
  color:(nm:number)=>string;
}
const VIOLET=380,RED=760,HALF=40;
export function drawDiffractionScene(ctx:CanvasRenderingContext2D,w:number,h:number,o:SceneOptions){
  background(ctx,w,h);
  const L=o.distance*100, axisZ=17, left=-39,right=L+11,mid=(left+right)/2,span=right-left;
  const mobile=w<500;
  // The same world coordinates render the moving screen, grating, rays and
  // the ruler. L and the +/-40 cm active area use one real centimetre scale.
  const eye:V3=mobile?[mid-Math.max(120,span*1.22),-Math.max(85,span*.82),Math.max(102,span*.95)]:[mid-Math.max(96,span*.93),-Math.max(105,span*1.12),Math.max(90,span*.81)];
  const bound=[...corners([left,-47,-4],[right,47,0]),...corners([L,-42,3],[L+2,42,32]),...corners([-35,-4,12],[-15,4,22]),...corners([-1,-10,7],[1,10,28])];
  const c=camera(eye,[mid,0,10],bound,w,h,mobile?5:17,36);
  const v=(x:number,y=0,z=axisZ):V3=>[x,y,z];
  const steel:[number,number,number]=[151,174,184], dark:[number,number,number]=[56,78,91],black:[number,number,number]=[33,55,68];
  const rayColor=o.white?'#fff9ec':o.color(o.wavelength);

  // Raised perforated optical breadboard, twin rail profile and carriage feet.
  mesh(ctx,c,box([left,-47,-4],[right,47,0],[67,89,103],1,'rgba(154,185,197,.28)'));
  fillPoly(ctx,c,[v(left,-47,.02),v(right,-47,.02),v(right,47,.02),v(left,47,.02)],'#304a58','#78929d',.8);
  const dotStep=span>140?12:8;
  for(let x=left+5;x<right-3;x+=dotStep)for(let y=-42;y<43;y+=8){
    // Small threaded holes, placed on the top plane. The foreshortening is
    // geometric rather than a fixed screen-space pattern.
    const q=c.project(v(x,y,.04));const d=Math.max(.55,Math.min(1.9,w*0.25/q.d));
    ctx.fillStyle='rgba(8,26,39,.55)';ctx.beginPath();ctx.ellipse(q.x,q.y,d,d*.62,0,0,2*Math.PI);ctx.fill();
  }
  for(const y of [-5.8,5.8]){
    mesh(ctx,c,box([left+4,y-2.1,0],[right-2,y+2.1,2.5],steel,1,'#6f8995'));
    line(ctx,c,[v(left+4,y,2.53),v(right-2,y,2.53)],'#d2e4e7',.8);
    line(ctx,c,[v(left+4,y-1,2.57),v(right-2,y-1,2.57)],'#354e5b',.8);
  }
  const carrier=(x:number,z:number,hx=4,hy=9):Face[]=>[
    ...box([x-hx,-hy,2.5],[x+hx,hy,4.5],dark,1,'#839da8'),
    ...cylinder([x,0,4.5],[x,0,z],1.15,steel,20),
    ...cylinder([x,0,z-2],[x,0,z],2.1,dark,16),
    ...cylinder([x,-hy+1,4.5],[x,-hy+1,6.6],1.6,steel,16),
    ...cylinder([x,hy-1,4.5],[x,hy-1,6.6],1.6,steel,16)
  ];
  // Laser head/collimated white-source housing. Coaxial rings and aperture
  // use points lying on the real horizontal beam axis.
  mesh(ctx,c,carrier(-25,axisZ-3,5,8));
  mesh(ctx,c,cylinder(v(-36),v(-15.5),3.7,steel,32));
  for(let k=0;k<5;k++)mesh(ctx,c,cylinder(v(-33+k*1.55),v(-32.55+k*1.55),3.91,dark,24));
  mesh(ctx,c,cylinder(v(-18),v(-15.55),3.95,[98,133,150],28));
  mesh(ctx,c,cylinder(v(-15.55),v(-15.45),2.5,black,32));
  const emitterColor:[number,number,number]=o.white?[255,248,218]:[232,232,232];
  mesh(ctx,c,cylinder(v(-15.45),v(-15.39),.77,emitterColor,20));

  // Grating holder and screen are real plane-mounted instruments. The
  // aperture sits exactly in the x=0 plane with the beam through its centre.
  mesh(ctx,c,carrier(0,8,4.3,8));
  const gratingFaces:Face[]=[
    ...box([-.85,-9.4,7],[.85,-7.4,28],steel,1,'#b1c4cd'),
    ...box([-.85,7.4,7],[.85,9.4,28],steel,1,'#b1c4cd'),
    ...box([-.85,-7.4,26],[.85,7.4,28],steel,1,'#b1c4cd'),
    ...box([-.85,-7.4,7],[.85,7.4,9],steel,1,'#b1c4cd'),
  ];
  mesh(ctx,c,gratingFaces);
  fillPoly(ctx,c,[v(0,-7.4,9),v(0,7.4,9),v(0,7.4,26),v(0,-7.4,26)],'rgba(114,190,216,.38)','rgba(201,236,247,.8)',.9);
  for(let y=-6.9;y<=6.91;y+=.85)line(ctx,c,[v(-.02,y,9.4),v(-.02,y,25.6)],'rgba(186,230,242,.63)',.65);
  beam(ctx,c,v(-15.39),v(0),rayColor,2.0);

  // Screen y spans [-40,40] cm. The backing and braces stand behind the active
  // surface so the projected maxima really hit the front (x=L) plane.
  for(const y of [-31,31]){
    mesh(ctx,c,box([L-4,y-3,0],[L+8,y+3,1.6],dark,1,'#75949f'));
    mesh(ctx,c,box([L+1,y-1.2,1.6],[L+2.5,y+1.2,25],steel));
  }
  mesh(ctx,c,box([L+.02,-42,3],[L+2,42,32],[94,120,133],1,'#9db7c4'));
  fillPoly(ctx,c,[v(L,-40,4.5),v(L,40,4.5),v(L,40,30.5),v(L,-40,30.5)],'#687e89','#b4c9cf',1);
  // The scale is constructed on the active surface itself; its enlarged,
  // undistorted measurement is available in «Схема».
  for(let q=-40;q<=40;q+=5){
    line(ctx,c,[v(L-.03,q,4.6),v(L-.03,q,q%10===0?6.0:5.3)],'#d6e1e4',q%10===0?.95:.6);
  }
  line(ctx,c,[v(L-.03,0,7),v(L-.03,0,29)],'rgba(211,229,234,.35)',.7,true);

  const ray=(tan:number,color:string,weight:number)=>{
    const endX=Math.min(L,Math.abs(tan)>1e-12?44.0/Math.abs(tan):L),endY=endX*tan;
    beam(ctx,c,v(0),v(endX,endY),color,weight);
  };
  // Wave directions are the exact sin(theta)=m*lambda/d relation. Orders
  // missing the active screen end outside its transverse extent.
  if(o.showRays){
    if(o.white){
      ray(0,'#fff9ec',1.9);
      for(const sign of [-1,1])for(let nm=VIOLET;nm<=RED;nm+=20){
        const theta=Math.asin(nm*o.density*1e-6),t=Math.tan(theta);
        ray(sign*t,o.color(nm),.8);
      }
    }else for(const order of o.result.orders)ray(Math.tan(order.thetaDeg*Math.PI/180),rayColor,order.order===0?2:1);
  }

  const stripe=(a:number,b:number,color:string,height=4.2)=>{
    a=Math.max(-HALF,Math.min(HALF,a));b=Math.max(-HALF,Math.min(HALF,b));if(Math.abs(a-b)<.001)return;
    // Direct projected surface quadrilateral, not a screen-space approximation.
    fillPoly(ctx,c,[v(L-.05,a,axisZ-height/2),v(L-.05,b,axisZ-height/2),v(L-.05,b,axisZ+height/2),v(L-.05,a,axisZ+height/2)],color);
  };
  if(o.white){
    stripe(-.44,.44,'#fffaf0',6);
    for(const sign of [-1,1])for(let nm=VIOLET;nm<RED;nm+=2){
      const y0=sign*L*Math.tan(Math.asin(nm*o.density*1e-6)),y1=sign*L*Math.tan(Math.asin((nm+2)*o.density*1e-6));
      stripe(y0,y1,o.color(nm),6);
    }
  }else {
    const seen=o.result.orders.filter(x=>Math.abs(x.positionCm)<=HALF+1e-9);
    for(const q of seen){
      const y=q.positionCm,r=q.order===0?.40:.27;
      // Hot narrow maxima; their physical centres are unchanged.
      stripe(y-r,y+r,rayColor,q.order===0?7:4.5);
      const p=c.project(v(L-.055,y));ctx.save();ctx.globalAlpha=q.order===0?.85:.7;
      ctx.fillStyle=rayColor;ctx.shadowColor=rayColor;ctx.shadowBlur=6;ctx.beginPath();ctx.arc(p.x,p.y,q.order===0?1.8:1.25,0,Math.PI*2);ctx.fill();ctx.restore();
    }
  }
  const firstPoint=c.project(v(L,-40,4.3)),lastPoint=c.project(v(L,40,4.3)),screenSpan=Math.hypot(firstPoint.x-lastPoint.x,firstPoint.y-lastPoint.y);
  // Label only physically legible graduations and keep the axes in the
  // calibrated alternate view on small phones.
  for(const q of (screenSpan>180?[-40,-20,0,20,40]:[-40,0,40])){
    // On a phone the far edge of the bottom ruler can be behind the grating.
    // Repeat the two end marks on the upper rim; both share the exact y of
    // their lower ticks, and remain visible in the projected spatial scene.
    const upper=mobile&&q!==0;
    if(upper)line(ctx,c,[v(L-.035,q,30.5),v(L-.035,q,29)],'#d6e1e4',.85);
    const p=c.project(v(L-.06,q,upper?30.8:3.1));
    label(ctx,w,q>0?'+'+q:String(q),p.x,p.y+(upper?-4:3),{size:mobile?8.5:9.5,color:'#f1f6f8',back:true});
  }

  // Calibrated distance construction at rail level; set and measured L moves
  // the physical screen, not just its caption.
  line(ctx,c,[v(0,-41,.25),v(L,-41,.25)],'#b5d5e2',1,true);
  for(const x of [0,L])line(ctx,c,[v(x,-43,.25),v(x,-39,.25)],'#d7eef4',1.1);
  const distP=c.project(v(L/2,-41,.25));label(ctx,w,`L = ${o.distance.toFixed(2)} м`,distP.x,distP.y-8,{size:11,back:true});
  const gratingP=c.project(v(0,0,29)),laserP=c.project(v(-25,0,axisZ+4.5)),screenP=c.project(v(L,0,32.5));
  // Three object callouts use stable offsets and have visible, high-contrast
  // backgrounds. On the smallest viewport the midpoint grating callout is
  // omitted if it would overlap the other two.
  label(ctx,w,o.white?'Белый свет':'Лазер',laserP.x,laserP.y+14,{size:10,back:true});
  if(Math.hypot(gratingP.x-laserP.x,gratingP.y-laserP.y)>34 || !mobile)label(ctx,w,'Решётка',gratingP.x,gratingP.y-9,{size:10,back:true});
  label(ctx,w,'Экран',screenP.x,screenP.y-5,{size:10,back:true});
  label(ctx,w,'Оптическая скамья · пространственная модель',w/2,18,{size:mobile?10:12});
  const visible=o.result.orders.filter(m=>Math.abs(m.positionCm)<=HALF+1e-9).length;
  label(ctx,w,o.white?'Спектры ±1 порядка и центральный максимум':`Максимумов на экране: ${visible} · шкала −40…+40 см`,w/2,h-15,{size:mobile?10:11});
}
