import { computeRefraction, type RefractionParams } from '../../physics/refraction';
import {
  add, background, beam, box, camera, corners, cylinder, extrudeOutline, fillPoly,
  label, line, mesh, mul, ringPoints, type Camera, type V3,
} from '../optical3d/project';

/** The physical optical axis is a horizontal plane through the laser aperture
 * and the centre of the semicircular specimen. World y points toward the
 * incident half of the stage, so the planar boundary is y=0.
 */
export const OPTICAL_Z=.47;
const METAL:[number,number,number]=[148,175,186];

export function drawRefractionScene(ctx:CanvasRenderingContext2D,w:number,h:number,p:RefractionParams,angles:boolean,hideIndex:boolean):Camera{
  background(ctx,w,h);
  const r=computeRefraction(p),mobile=w<500;
  const bound=[...corners([-1.89,-1.89,-.31],[1.89,1.89,-.1]),...ringPoints([0,0,.80],1.97,64)];
  const c=camera([3.0,-5.3,mobile?7.8:6.4],[0,0,.10],bound,w,h,mobile?4:18,37);
  const center:V3=[0,0,OPTICAL_Z];
  const v=(x:number,y:number,z=OPTICAL_Z):V3=>[x,y,z];
  const disk=(radius:number,z:number)=>ringPoints([0,0,z],radius,80);
  const a=r.incidentDeg*Math.PI/180;
  const sourceDir:V3=[-Math.sin(a),Math.cos(a),0];
  const sourceAt=(radius:number,z=OPTICAL_Z):V3=>[sourceDir[0]*radius,sourceDir[1]*radius,z];

  // Three-dimensional anodised work plate with an actual extruded thickness.
  mesh(ctx,c,box([-1.88,-1.88,-.31],[1.88,1.88,-.11],[54,77,91],1,'rgba(144,177,190,.25)'));
  fillPoly(ctx,c,[v(-1.88,-1.88,-.105),v(1.88,-1.88,-.105),v(1.88,1.88,-.105),v(-1.88,1.88,-.105)],'#304c5a','#6c8792',.75);
  for(let x=-1.67;x<=1.68;x+=.24)for(let y=-1.67;y<=1.68;y+=.24){
    if(Math.hypot(x,y)<1.57)continue;
    fillPoly(ctx,c,ringPoints([x,y,-.10],.016,10),'#142b38');
    line(ctx,c,[[x-.011,y,-.097],[x+.012,y,-.097]],'rgba(161,188,198,.50)',.55);
  }
  for(const x of [-1.71,1.71])for(const y of [-1.71,1.71])mesh(ctx,c,cylinder([x,y,-.108],[x,y,-.085],.051,METAL,12));
  // Circular rotary table: a thick true cylinder, then concentric engraved
  // scale and black mount face in their own planes.
  mesh(ctx,c,cylinder([0,0,-.10],[0,0,.14],1.30,[137,159,171],64));
  fillPoly(ctx,c,disk(1.27,.145),'#a0b2b8','#b7cbd2',.7);
  fillPoly(ctx,c,disk(1.18,.15),'#273e4b','#648692',1);
  fillPoly(ctx,c,disk(1.04,.152),'#324c59','#587a88',.65);
  line(ctx,c,disk(1.23,.156),'#e2ecec',.65);
  for(let deg=0;deg<360;deg+=5){
    const t=deg*Math.PI/180;const major=deg%30===0,mid=deg%15===0,inner=major?1.125:mid?1.155:1.175;
    line(ctx,c,[[inner*Math.cos(t),inner*Math.sin(t),.157],[1.23*Math.cos(t),1.23*Math.sin(t),.157]],major?'#172e3c':'#526c78',major?1.2:.75);
    if(major){const q=c.project([1.235*Math.cos(t),1.235*Math.sin(t),.165]);label(ctx,w,String(Math.abs(90-(deg%180))),q.x,q.y+2,{size:mobile?7.8:9,color:'#133040'});}
  }
  // Radial actuator arm and movable laser mount. The beam starts at exactly
  // the aperture, not at the outside of the projected housing.
  const armA=sourceAt(1.02,.195),armB=sourceAt(1.72,.195);
  mesh(ctx,c,cylinder(armA,armB,.052,[92,126,143],16));
  const laserMount=sourceAt(1.56,-.10),laserMountTop=sourceAt(1.56,.35);
  mesh(ctx,c,cylinder(laserMount,laserMountTop,.095,[70,103,119],18));
  mesh(ctx,c,cylinder(sourceAt(1.56,-.095),sourceAt(1.56,.02),.15,[111,143,154],20));
  mesh(ctx,c,cylinder(sourceAt(1.90),sourceAt(1.36),.099,[126,154,167],30));
  for(let i=0;i<5;i++){const zz=1.81-i*.046;mesh(ctx,c,cylinder(sourceAt(zz),sourceAt(zz-.022),.111,[60,87,103],20));}
  mesh(ctx,c,[...cylinder(sourceAt(1.43),sourceAt(1.355),.114,[156,186,196],28),...cylinder(sourceAt(1.355),sourceAt(1.348),.073,[23,48,64],28)]);
  const aperture=sourceAt(1.342);
  mesh(ctx,c,cylinder(sourceAt(1.348),aperture,.029,[255,104,121],20));

  // Actual 3-D transparent extruded glass semicircle. At n1>n2 the source
  // enters the curved surface radially and only the planar diameter refracts.
  // A ray exits radially through the curved side in the n2>n1 case.
  const difference=Math.abs(p.n1-p.n2)>1e-9;
  if(difference){
    const front=p.n2>p.n1,from=front?Math.PI:0,to=from+Math.PI;
    const outline=ringPoints([0,0,.16],.98,56,from,to);
    const shell=extrudeOutline(outline,.73,[145,218,235],.24);
    // The top is transparent, the outer edge / flat wall remains distinct.
    shell[0].opacity=.19; shell[0].noShade=true; shell[0].edge='rgba(211,247,252,.65)';
    shell[1].opacity=.10;
    for(let face=2;face<shell.length-1;face++)shell[face].opacity=.19;
    const wall=shell[shell.length-1];wall.opacity=.31;wall.edge='rgba(196,241,250,.56)';
    mesh(ctx,c,shell);
    line(ctx,c,ringPoints([0,0,.733],.98,72,from,to),'#b1e6ef',1.35);
    line(ctx,c,ringPoints([0,0,.164],.98,72,from,to),'rgba(130,218,234,.60)',.9);
    line(ctx,c,[v(-.98,0,.73),v(.98,0,.73)],'#d2f2f7',1.45);
    line(ctx,c,[v(-.98,0,.16),v(-.98,0,.73)],'rgba(187,234,243,.86)',1);
    line(ctx,c,[v(.98,0,.16),v(.98,0,.73)],'rgba(187,234,243,.86)',1);
    line(ctx,c,ringPoints([0,0,.742],.93,38,from+.15,to-.15),'rgba(226,253,255,.44)',.7);
    line(ctx,c,ringPoints([0,0,.741],.89,32,from+.35,from+Math.PI*.62),'rgba(249,255,255,.55)',1.15);
  }
  // Optical coordinate construction uses the actual beam height. No straight
  // 2-D overlay can change the intersection at the interface.
  line(ctx,c,[v(-1.13,0),v(1.13,0)],'rgba(172,223,236,.86)',1);
  if(angles)line(ctx,c,[v(0,-1.20),v(0,1.20)],'rgba(228,239,244,.80)',.95,true);

  beam(ctx,c,aperture,center,'#ff6b80',2.1,true);
  if(difference)beam(ctx,c,center,v(1.32*Math.sin(a),1.32*Math.cos(a)),r.isTotalInternalReflection?'#ff6b80':'#ffca6d',r.isTotalInternalReflection?2.4:1.7,true);
  if(r.refractedDeg!==null){
    const b=r.refractedDeg*Math.PI/180;
    beam(ctx,c,center,v(1.37*Math.sin(b),-1.37*Math.cos(b)),'#65efc5',2.2,true);
  }
  if(angles){
    if(a>.025)line(ctx,c,ringPoints(center,.38,24,Math.PI/2,Math.PI/2+a),'#ff91a1',1.6);
    if(r.refractedDeg!==null&&r.refractedDeg>1.5){
      const b=r.refractedDeg*Math.PI/180;line(ctx,c,ringPoints(center,.38,24,-Math.PI/2,-Math.PI/2+b),'#74f0d1',1.6);
    }
    label(ctx,w,`α = ${r.incidentDeg.toFixed(2)}°`,w*.26,h-42,{color:'#ff9ba8',size:11,back:true});
    label(ctx,w,r.refractedDeg===null?'ПВО · β отсутствует':`β = ${r.refractedDeg.toFixed(2)}°`,w*.72,h-42,{color:r.isTotalInternalReflection?'#ffc194':'#98f4d6',size:11,back:true});
  }
  label(ctx,w,`Среда 1 · n₁ = ${p.n1.toFixed(2)}`,w*.26,h-15,{size:mobile?10:11});
  label(ctx,w,hideIndex?'Среда 2 · n₂ = ?':`Среда 2 · n₂ = ${p.n2.toFixed(2)}`,w*.74,h-15,{size:mobile?10:11});
  const sourceLabel=c.project(add(sourceAt(1.69),mul([0,0,1],.20)));
  label(ctx,w,'Лазер',sourceLabel.x,sourceLabel.y-6,{size:10,back:true});
  label(ctx,w,difference?'Гониометр · полукруглый образец':'Гониометр · одинаковые среды',w/2,19,{size:11.5});
  return c;
}
