import { background, box, camera, corners, cylinder, fillPoly, label, line, mesh, type V3, type RGB, type Camera, type Face } from '../optical3d/project';
import type { CircuitMetrics, CircuitParams } from '../../physics/circuits';
import type { CapacitorMetrics } from '../../physics/capacitor';
import type { GeneratorInstant, GeneratorParams } from '../../physics/generator';

const steel:RGB=[147,174,186], dark:RGB=[48,72,86], caseColor:RGB=[58,82,96], boardColor:RGB=[58,78,91], brass:RGB=[213,169,100], ceramic:RGB=[217,213,185], copper:RGB=[199,124,71];
const red='#ca6257',blue='#6da8ca', neutral='#9bb4bf';
const v=(x:number,y:number,z=.15):V3=>[x,y,z];
type Hit={x:number;y:number;radius:number};
function pcb(ctx:CanvasRenderingContext2D,c:Camera,lo:V3,hi:V3){
  mesh(ctx,c,box(lo,hi,boardColor,1,'rgba(151,187,203,.35)'));
  fillPoly(ctx,c,[v(lo[0],lo[1],hi[2]+.002),v(hi[0],lo[1],hi[2]+.002),v(hi[0],hi[1],hi[2]+.002),v(lo[0],hi[1],hi[2]+.002)],'#314d5c','#75929e',.85);
  for(const x of [lo[0]+.18,hi[0]-.18])for(const y of [lo[1]+.18,hi[1]-.18])mesh(ctx,c,cylinder(v(x,y,hi[2]),v(x,y,hi[2]+.045),.065,steel,10));
}
function cable(ctx:CanvasRenderingContext2D,c:Camera,route:V3[],col=neutral,w=3.1){
  line(ctx,c,route,'#152c38',w+2.6);line(ctx,c,route,col,w);
}
function contact(ctx:CanvasRenderingContext2D,c:Camera,p:V3,col:RGB=steel){
  mesh(ctx,c,cylinder(p,v(p[0],p[1],p[2]+.085),.083,col,12));
  line(ctx,c,[v(p[0]-.039,p[1],p[2]+.087),v(p[0]+.039,p[1],p[2]+.087)],'#405762',.8);
}
function surface(ctx:CanvasRenderingContext2D,c:Camera,x1:number,x2:number,y1:number,y2:number,z:number,col:string,outline?:string){
  fillPoly(ctx,c,[v(x1,y1,z),v(x2,y1,z),v(x2,y2,z),v(x1,y2,z)],col,outline,.7);
}
function caseBox(ctx:CanvasRenderingContext2D,c:Camera,x:number,y:number,hw:number,hd:number,height=.52){
  mesh(ctx,c,[...box(v(x-hw,y-hd,.06),v(x+hw,y+hd,height),caseColor,1,'rgba(148,185,197,.45)'),...box(v(x-hw+.06,y-hd+.06,height),v(x+hw-.06,y+hd-.06,height+.035),dark)]);
}
function meter(ctx:CanvasRenderingContext2D,c:Camera,w:number,x:number,y:number,hw:number,hd:number,symbol:string,value:string,along:'x'|'y'){
  caseBox(ctx,c,x,y,hw,hd,.56);
  surface(ctx,c,x-hw+.12,x+hw-.12,y-hd+.13,y+hd-.13,.60,'#bdd8d9','#789ea5');
  for(const s of [-1,1])contact(ctx,c,along==='x'?v(x+s*hw,y,.28):v(x,y+s*hd,.28),steel);
  const p=c.project(v(x,y,.605));const a=c.project(v(x-hw+.12,y,.605)),b=c.project(v(x+hw-.12,y,.605));
  const size=Math.max(9,Math.min(14,Math.hypot(a.x-b.x,a.y-b.y)*.19));
  label(ctx,w,symbol+' '+value,p.x,p.y+size*.28,{size,color:'#1a3540'});
}
function switch3(ctx:CanvasRenderingContext2D,c:Camera,x:number,y:number,closed:boolean,half=.46):Hit{
  mesh(ctx,c,box(v(x-half-.19,y-.24,.03),v(x+half+.19,y+.24,.14),ceramic,1,'#87949a'));
  const a=v(x-half,y,.25),b=v(x+half,y,.25),tip=closed?b:v(x+half-.12,y,.80);
  mesh(ctx,c,[...cylinder(v(a[0],y,.14),a,.11,brass,12),...cylinder(v(b[0],y,.14),b,.11,brass,12),...cylinder(a,tip,.051,brass,12)]);
  mesh(ctx,c,cylinder(tip,v(tip[0]+.13,tip[1],tip[2]),.11,dark,12));
  const q=c.project(v(x,y,.35)),qa=c.project(a),qb=c.project(tip);
  return {x:q.x,y:(qa.y+qb.y)/2,radius:Math.max(17,Math.hypot(qa.x-qb.x,qa.y-qb.y)*.65+8)};
}
function insetText(ctx:CanvasRenderingContext2D,c:Camera,w:number,at:V3,s:string,dy=0,col='#dfedf2',size=11){
  const q=c.project(at);label(ctx,w,s,q.x,q.y+dy,{back:true,color:col,size});
}
function layer(w:number,h:number,live:CanvasRenderingContext2D){
  const dpr=live.canvas.width/Math.max(1,w),el=document.createElement('canvas');
  el.width=Math.floor(w*dpr);el.height=Math.floor(h*dpr);const ctx=el.getContext('2d')!;ctx.setTransform(dpr,0,0,dpr,0,0);return {el,ctx};
}
interface StaticLayer {key:string;el:HTMLCanvasElement;c:Camera}
export interface CircuitCache extends StaticLayer {hit:Hit;routes:V3[][];}
export function drawCircuit3D(live:CanvasRenderingContext2D,w:number,h:number,p:CircuitParams,m:CircuitMetrics,hide:boolean,phase:number,dots:boolean,previous:CircuitCache|null):CircuitCache{
  const key=[w,h,p.emfV,p.internalResistanceOhm,p.loadResistanceOhm,p.isClosed,hide].join(':');
  let saved=previous;
  if(!saved||saved.key!==key){
    const {el,ctx}=layer(w,h,live);background(ctx,w,h);
    const c=camera(w<500?[7.2,-8.4,11.8]:[2.4,-9.6,10.6],[0,0,.25],corners([-4.9,-2.62,-.20],[4.9,2.62,1.08]),w,h,w<500?4:18,35);
    pcb(ctx,c,v(-4.75,-2.55,-.19),v(4.75,2.55,.02));
    const sx=-1.85,vx=-3.83,rx=3.45,ax=.48,sw=.56,sp=v(sx,1.04,.30),sn=v(sx,-1.04,.30),ap=v(ax-.83,1.93,.28),an=v(ax+.83,1.93,.28),rp=v(rx,.91,.30),rn=v(rx,-.91,.30),kL=v(sw-.55,-1.94,.25),kR=v(sw+.55,-1.94,.25);
    const routes:V3[][]=[
      [sp,v(sx,1.93,.30),ap],
      [an,v(rx,1.93,.30),rp],
      [rn,v(rx,-1.94,.30),kR],
      [kL,v(sx,-1.94,.30),sn],
    ];
    for(const route of routes)cable(ctx,c,route,m.isShortCircuit?'#d27a6f':neutral);
    // Voltmeter across both source terminals, no connection to the load or knife.
    cable(ctx,c,[sp,v(vx,1.04,.30),v(vx,.58,.28)],'#82b8ca',2.2);
    cable(ctx,c,[sn,v(vx,-1.04,.30),v(vx,-.58,.28)],'#82b8ca',2.2);
    caseBox(ctx,c,sx,0,.71,1.04,.67);
    surface(ctx,c,sx-.55,sx+.55,-.83,.83,.705,'#c6d5d9','#78919d');
    // Cutaway symbol explicitly denotes source + internal resistance.
    line(ctx,c,[v(sx,.84,.708),v(sx,.57,.708)],'#3b5866',1.8);
    surface(ctx,c,sx-.18,sx+.18,.15,.57,.709,'#b7a074','#75603f');
    line(ctx,c,[v(sx,.15,.710),v(sx,-.02,.710)],'#3b5866',1.8);
    line(ctx,c,[v(sx-.30,-.02,.710),v(sx+.30,-.02,.710)],'#ab4039',2.3);
    line(ctx,c,[v(sx-.18,-.34,.710),v(sx+.18,-.34,.710)],'#243c49',2.4);
    line(ctx,c,[v(sx,-.34,.710),v(sx,-.83,.710)],'#3b5866',1.8);
    contact(ctx,c,sp,[202,92,76]);contact(ctx,c,sn,[94,153,191]);
    insetText(ctx,c,w,v(sx,.65,.76),hide?'ℰ ?, r ?':`ℰ ${p.emfV} В · r ${p.internalResistanceOhm} Ом`,-9,'#f2f7f9',w<500?9:11);
    meter(ctx,c,w,vx,0,.70,.58,'V',m.terminalVoltageV.toFixed(2)+' В','y');
    meter(ctx,c,w,ax,1.93,.83,.49,'A',m.currentA.toFixed(2)+' А','x');
    caseBox(ctx,c,rx,0,.56,.91,.24);
    contact(ctx,c,rp,brass);contact(ctx,c,rn,brass);
    if(m.isShortCircuit){
      mesh(ctx,c,cylinder(v(rx,-.91,.35),v(rx,.91,.35),.094,brass,12));
    }else{
      mesh(ctx,c,cylinder(v(rx,-.72,.57),v(rx,.72,.57),.23,ceramic,20));
      for(let j=0;j<20;j++){const y=-.69+j*.073;mesh(ctx,c,cylinder(v(rx,y,.57),v(rx,y+.036,.57),.254,copper,16));}
      mesh(ctx,c,cylinder(v(rx+.39,-.76,.86),v(rx+.39,.76,.86),.045,steel,10));
      const t=-.69+1.38*Math.min(1,p.loadResistanceOhm/100);
      mesh(ctx,c,box(v(rx+.20,t-.10,.78),v(rx+.48,t+.10,.94),dark,1));
      mesh(ctx,c,cylinder(v(rx+.20,t,.80),v(rx,t,.79),.035,brass,12));
    }
    insetText(ctx,c,w,v(rx,0,.97),m.isShortCircuit?'КЗ · R=0':`R = ${p.loadResistanceOhm.toFixed(1)} Ом`,-8,m.isShortCircuit?'#ffbbb1':'#eaf3f7',10);
    const hit=switch3(ctx,c,sw,-1.94,p.isClosed,.55);
    label(ctx,w,p.isClosed?'Ключ замкнут':'Ключ разомкнут',w/2,h-15,{color:p.isClosed?'#ace5cd':'#ffc1b4',size:11});
    label(ctx,w,'Вольтметр — на клеммах источника',w/2,18,{size:11});
    if(w<500)label(ctx,w,`I = ${m.currentA.toFixed(2)} А · U = ${m.terminalVoltageV.toFixed(2)} В`,w/2,38,{size:11,back:true,color:'#dbeff2'});
    saved={key,el,c,hit,routes};
  }
  live.drawImage(saved.el,0,0,w,h);
  if(dots&&p.isClosed&&m.currentA>0){
    // All four exposed portions are oriented from source + through the load
    // and back to −; no conduction dots pass through V or solid housings.
    const all=saved.routes.flatMap(route=>route.slice(1).map((b,j)=>({a:route[j],b,len:Math.hypot(...b.map((x,k)=>x-route[j][k]))})));
    const total=all.reduce((a,s)=>a+s.len,0);
    for(let d=0;d<14;d++){
      let pos=((d/14+phase)%1)*total;
      for(const s of all){if(pos>s.len){pos-=s.len;continue;}const t=pos/s.len,q=saved.c.project([s.a[0]+(s.b[0]-s.a[0])*t,s.a[1]+(s.b[1]-s.a[1])*t,s.a[2]+(s.b[2]-s.a[2])*t]);live.beginPath();live.arc(q.x,q.y,w<500?2.3:3,0,2*Math.PI);live.fillStyle=m.isShortCircuit?'#ff8e7c':'#82e5e9';live.fill();break;}
    }
  }
  return saved;
}

interface CapScene {area:number;gap:number;epsilon:number;connected:boolean;sourceV:number;showField:boolean;metrics:CapacitorMetrics}
export function drawCapacitor3D(ctx:CanvasRenderingContext2D,w:number,h:number,o:CapScene):Hit[]{
  background(ctx,w,h);
  const c=camera(w<500?[5.4,-9.6,10.8]:[3.0,-10.0,7.8],[0,0,.9],corners([-4.65,-2.55,-.17],[4.65,2.55,3.0]),w,h,w<500?4:18,37);
  pcb(ctx,c,v(-4.5,-2.4,-.17),v(4.5,2.4,.02));
  // Identical upright obkladki; their width and height scale with sqrt(S),
  // while the visually enlarged spacing changes only with physical d.
  const scale=Math.sqrt(o.area/200),halfY=.9*scale,plateH=1.42*scale,gap=.50+o.gap*.42,px=-gap/2,nx=gap/2,z0=.72,z1=z0+plateH;
  const sourceX=-3.35,meterX=3.35;
  const railY=1.45,pt=v(px,railY,.31),nt=v(nx,-railY,.31);
  const sPlus=v(sourceX,railY,.30),sMinus=v(sourceX,-railY,.30);
  const vPlus=v(meterX,railY,.30),vMinus=v(meterX,-railY,.30);
  const kx=-2.30,kh=.30;
  // Two rails are separate electric nodes. Only source-side switches break;
  // an ideal V remains connected directly across both plates.
  cable(ctx,c,[sPlus,v(kx-kh,railY,.30)],red);
  cable(ctx,c,[sMinus,v(kx-kh,-railY,.30)],blue);
  cable(ctx,c,[v(kx+kh,railY,.30),pt,vPlus],red);
  cable(ctx,c,[v(kx+kh,-railY,.30),nt,vMinus],blue);
  cable(ctx,c,[pt,v(px,halfY,.31),v(px,halfY,z0+.20)],red,2.8);
  cable(ctx,c,[nt,v(nx,-halfY,.31),v(nx,-halfY,z0+.20)],blue,2.8);
  const a=switch3(ctx,c,kx,railY,o.connected,kh),b=switch3(ctx,c,kx,-railY,o.connected,kh);
  caseBox(ctx,c,sourceX,0,.69,1.03,.72);
  surface(ctx,c,sourceX-.55,sourceX+.55,-.70,.70,.755,'#bdd4d6','#678f9b');
  const display=c.project(v(sourceX,0,.78));label(ctx,w,(w<500?'':'БП ')+o.sourceV+' В',display.x,display.y+3,{size:w<500?9:13,color:'#22434a'});
  cable(ctx,c,[sPlus,v(sourceX,1.03,.30)],red,2.8);cable(ctx,c,[sMinus,v(sourceX,-1.03,.30)],blue,2.8);
  contact(ctx,c,v(sourceX,1.03,.30),[204,96,81]);contact(ctx,c,v(sourceX,-1.03,.30),[98,159,195]);
  cable(ctx,c,[vPlus,v(meterX,.64,.28)],red,2.6);cable(ctx,c,[vMinus,v(meterX,-.64,.28)],blue,2.6);
  meter(ctx,c,w,meterX,0,.78,.64,'V',o.metrics.voltageV.toFixed(2)+' В','y');
  for(const x of [px,nx]){
    mesh(ctx,c,[...box(v(x-.30,-.34,.06),v(x+.30,.34,.22),dark,1,'#829aa5'),...cylinder(v(x,0,.22),v(x,0,z0),.10,ceramic,16)]);
  }
  if(o.epsilon>1.05){
    mesh(ctx,c,box(v(px+.065,-halfY+.035,z0+.035),v(nx-.065,halfY-.035,z1-.035),[116,192,218],.20,'rgba(158,223,236,.48)'));
    fillPoly(ctx,c,[v(px+.065,-halfY+.028,z0+.04),v(nx-.065,-halfY+.028,z0+.04),v(nx-.065,-halfY+.028,z1-.04),v(px+.065,-halfY+.028,z1-.04)],'rgba(125,205,225,.23)','rgba(178,230,240,.55)',.8);
    insetText(ctx,c,w,v(0,0,z1+.18),`εᵣ = ${o.epsilon.toFixed(1)}`,-9,'#bdeef4',10);
  }
  if(o.showField){
    const count=Math.max(2,Math.min(6,Math.round(1.5+Math.log1p(o.metrics.fieldStrengthVm/2500))));
    for(let row=0;row<2;row++)for(let j=1;j<=count;j++){
      const y=-halfY+2*halfY*j/(count+1),z=z0+plateH*(.31+.37*row);
      const start=v(px+.07,y,z),end=v(nx-.07,y,z);
      line(ctx,c,[start,end],'#79dfbd',1.3);
      const u=c.project(start),q=c.project(end),angle=Math.atan2(q.y-u.y,q.x-u.x),len=5;
      ctx.fillStyle='#79dfbd';ctx.beginPath();ctx.moveTo(q.x,q.y);ctx.lineTo(q.x-len*Math.cos(angle-.46),q.y-len*Math.sin(angle-.46));ctx.lineTo(q.x-len*Math.cos(angle+.46),q.y-len*Math.sin(angle+.46));ctx.closePath();ctx.fill();
    }
  }
  // Real metallic obkladki and front binding posts; charges label their signs.
  mesh(ctx,c,[
    ...box(v(px-.055,-halfY,z0),v(px+.055,halfY,z1),[179,194,201],1,'#b8cbd1'),
    ...box(v(nx-.055,-halfY,z0),v(nx+.055,halfY,z1),[179,194,201],1,'#b8cbd1')
  ]);
  line(ctx,c,[v(px,-halfY,z1+.006),v(px,halfY,z1+.006)],'#da887b',2.3);
  line(ctx,c,[v(nx,-halfY,z1+.006),v(nx,halfY,z1+.006)],'#8bbada',2.3);
  if(o.showField){
    const y=-halfY-.022,z=z0+plateH*.53;
    arrow(ctx,c,v(px+.10,y,z),v(nx-.12,y,z),'#a6f2d5',w<500?5:7);
  }
  contact(ctx,c,v(px,halfY,z0+.2),[203,93,76]);contact(ctx,c,v(nx,-halfY,z0+.2),[95,157,196]);
  const q=o.metrics.chargeNc.toFixed(2)+' нКл';
  const pl=c.project(v(px,-halfY,z1)),nr=c.project(v(nx,-halfY,z1));
  label(ctx,w,'+q',pl.x-9,pl.y-7,{back:true,color:'#ffb5a6',size:11});label(ctx,w,'−q',nr.x+9,nr.y-7,{back:true,color:'#b7e5ff',size:11});
  label(ctx,w,o.connected?'Подключён · U = const':'Изолирован · q = const',w/2,18,{color:o.connected?'#b0e6d3':'#f4d0a1',size:11});
  if(w<500)label(ctx,w,`U = ${o.metrics.voltageV.toFixed(2)} В`,w/2,38,{size:11,back:true,color:'#dbeff2'});
  label(ctx,w,`d = ${o.gap.toFixed(1)} мм · |q| = ${q}`,w/2,h-30,{size:w<500?10:11});
  label(ctx,w,'Обкладки и зазор — в условном масштабе',w/2,h-12,{size:w<500?9:10});
  return [a,b];
}

export interface GeneratorCache extends StaticLayer {}
function sphereFaces(center:V3,r:number,col:RGB,opacity=1):Face[]{
  const grid=(i:number,j:number):V3=>{const t=-Math.PI/2+i*Math.PI/8,a=j*Math.PI/8;
    return [center[0]+r*Math.cos(t)*Math.cos(a),center[1]+r*Math.cos(t)*Math.sin(a),center[2]+r*Math.sin(t)];};
  const faces:Face[]=[];for(let i=0;i<8;i++)for(let j=0;j<16;j++)faces.push({vertices:[grid(i,j),grid(i,j+1),grid(i+1,j+1),grid(i+1,j)],color:col,opacity});
  return faces;
}
function arrow(ctx:CanvasRenderingContext2D,c:Camera,a:V3,b:V3,col:string,size=6){
  line(ctx,c,[a,b],col,1.3);
  const x=c.project(a),y=c.project(b),t=Math.atan2(y.y-x.y,y.x-x.x);
  ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(y.x,y.y);ctx.lineTo(y.x-size*Math.cos(t-.45),y.y-size*Math.sin(t-.45));ctx.lineTo(y.x-size*Math.cos(t+.45),y.y-size*Math.sin(t+.45));ctx.closePath();ctx.fill();
}
export function drawGenerator3D(live:CanvasRenderingContext2D,w:number,h:number,p:GeneratorParams,i:GeneratorInstant,vectors:boolean,previous:GeneratorCache|null):GeneratorCache{
  const key=[w,h,vectors,p.magneticFieldT].join(':');let saved=previous;
  const lampX=1.35,lampY=-1.85,zc=2.18;
  if(!saved||saved.key!==key){
    const {el,ctx}=layer(w,h,live);background(ctx,w,h);
    const c=camera([2.4,-9.6,6.8],[0,0,1.35],corners([-3.65,-2.62,-.18],[3.65,2.1,3.8]),w,h,w<500?5:18,40);
    pcb(ctx,c,v(-3.55,-2.5,-.17),v(3.55,2,.02));
    mesh(ctx,c,box(v(-2.8,.4,.15),v(2.8,1.32,.62),dark,1,'#78929f'));
    for(const x of [-2.46,2.46])mesh(ctx,c,[...box(v(x-.55,-.56,.02),v(x+.55,.70,.24),dark,1,'#7c96a3'),...box(v(x-.33,-.31,.24),v(x+.33,.45,.96),steel)]);
    // Permanent pole pieces, field directed along global +X from N to S.
    const pole=(x:number,positive:boolean)=>{
      const lo=v(x-.68,-.60,.91),hi=v(x+.68,.63,3.42);
      mesh(ctx,c,box(lo,hi,positive?[179,84,76]:[80,136,166],1,'rgba(168,195,205,.55)'));
      surface(ctx,c,x-.54,x+.54,-.48,.5,3.425,positive?'#c16f65':'#83aabd','#a0beca');
      insetText(ctx,c,w,v(x,-.64,2.43),positive?'N':'S',0,'#fff6f5',w<500?14:20);
    };
    pole(-2.46,true);pole(2.46,false);
    // Stationary frame bearings and insulated slip-ring brush holders.
    mesh(ctx,c,[...box(v(-.38,-.37,.05),v(.38,.37,.31),dark,1,'#79939e'),...cylinder(v(0,0,.31),v(0,0,3.58),.068,steel,16),...cylinder(v(0,0,3.51),v(0,0,3.65),.15,steel,16)]);
    for(const [z,s] of [[.62,-1],[.90,1]] as const){
      mesh(ctx,c,cylinder(v(0,0,z-.075),v(0,0,z+.075),.19,brass,24));
      mesh(ctx,c,box(v(s<0?-.44:.19,-.12,z-.058),v(s<0?-.19:.44,.12,z+.058),dark,1,'#728c98'));
      contact(ctx,c,v(s*.42,0,z),steel);
    }
    // Two separate brushes go to separate lamp contacts, not across the shaft.
    cable(ctx,c,[v(-.42,0,.62),v(-.75,-.10,.33),v(-.75,-1.85,.16),v(lampX-.32,lampY,.16)],neutral,2.6);
    cable(ctx,c,[v(.42,0,.90),v(.79,-.08,.40),v(.79,-1.42,.16),v(lampX+.31,-1.42,.16),v(lampX+.31,lampY,.16)],neutral,2.6);
    caseBox(ctx,c,lampX,lampY,.44,.38,.27);
    mesh(ctx,c,cylinder(v(lampX,lampY,.27),v(lampX,lampY,.64),.25,steel,18));
    for(let k=0;k<4;k++)mesh(ctx,c,cylinder(v(lampX,lampY,.29+k*.077),v(lampX,lampY,.315+k*.077),.267,dark,16));
    if(vectors){
      const levels=2+Math.min(3,Math.round(p.magneticFieldT*5));
      for(let j=0;j<levels;j++){const z=1.1+2.10*j/Math.max(1,levels-1);arrow(ctx,c,v(-1.75,0,z),v(1.75,0,z),'#83b1c2',5);}
      insetText(ctx,c,w,v(-1.60,0,3.33),`B = ${p.magneticFieldT.toFixed(2)} Тл`,-9,'#bacee0',10);
    }
    if(w>=500){const rp=c.project(v(0,0,.74));label(ctx,w,'Кольца и щётки',rp.x-64,rp.y+13,{size:10,color:'#d7e8ee',back:true});}
    saved={key,el,c};
  }
  live.drawImage(saved.el,0,0,w,h);
  const c=saved.c;
  // Actual rotor normal and winding plane, both changing with angle θ.
  // B=(B,0,0), n=(cos θ,sin θ,0), so B·n=B cos θ.
  const a=i.angleRad,nx=Math.cos(a),ny=Math.sin(a),tx=-ny,ty=nx;
  const half=.88*Math.sqrt(p.areaCm2/100),hz=.83*Math.sqrt(p.areaCm2/100);
  const at=(u:number,z:number):V3=>v(tx*u,ty*u,z);
  const turns=Math.max(2,Math.min(5,Math.round(p.turns/45)+2));
  for(let turn=0;turn<turns;turn++){
    const off=turn*.024,ww=half+off,zz=hz+off,cut=.11+off*.18;
    const points=[at(-cut,zc-zz),at(-ww,zc-zz),at(-ww,zc+zz),at(ww,zc+zz),at(ww,zc-zz),at(cut,zc-zz)];
    line(live,c,points,'#684333',w<500?3.5:5);
    line(live,c,points,'#cd995e',w<500?2.3:3.3);
    line(live,c,points,'#efd2a3',.65);
  }
  const low=zc-hz;
  cable(live,c,[at(-.11,low),v(-.06*nx,-.06*ny,low-.15),v(-.06*nx,-.06*ny,.62)],'#be894e',1.8);
  cable(live,c,[at(.11,low),v(.06*nx,.06*ny,low-.15),v(.06*nx,.06*ny,.90)],'#9e713f',1.8);
  const dot=c.project(at(half,zc+hz));live.beginPath();live.arc(dot.x,dot.y,2.2,0,Math.PI*2);live.fillStyle='#ffdfb4';live.fill();
  if(vectors){
    arrow(live,c,v(0,0,zc),v(nx*.86,ny*.86,zc),'#83e6ba',6);
    insetText(live,c,w,v(nx*.97,ny*.97,zc),'n',-3,'#9df4c8',10);
  }
  const pow=i.currentA*i.currentA*p.resistanceOhm,glow=Math.min(1,pow/.625);
  const bulbCenter=v(lampX,lampY,.97),b=c.project(bulbCenter);
  if(glow>.001){const g=live.createRadialGradient(b.x,b.y,1,b.x,b.y,w<500?24:39);g.addColorStop(0,`rgba(255,215,100,${.28*glow})`);g.addColorStop(1,'rgba(255,215,100,0)');live.fillStyle=g;live.beginPath();live.arc(b.x,b.y,w<500?24:39,0,Math.PI*2);live.fill();}
  line(live,c,[v(lampX-.10,lampY,.65),v(lampX-.10,lampY,1.03),v(lampX,lampY,1.10),v(lampX+.10,lampY,1.03),v(lampX+.10,lampY,.65)],glow>.03?'#f2c379':'#728b96',1.3);
  mesh(live,c,sphereFaces(bulbCenter,.37,glow>.03?[235,204,147]:[160,193,205],.11+glow*.06));
  const bx=c.project(v(lampX+.37,lampY,.97)),by=c.project(v(lampX,lampY,.97+.37));
  const rx=Math.max(5,Math.hypot(bx.x-b.x,bx.y-b.y)),ry=Math.max(5,Math.hypot(by.x-b.x,by.y-b.y));
  live.strokeStyle='rgba(200,230,238,.72)';live.lineWidth=1;live.beginPath();live.ellipse(b.x,b.y,rx,ry,0,Math.PI*.07,Math.PI*1.96);live.stroke();
  live.strokeStyle='rgba(240,249,250,.62)';live.beginPath();live.ellipse(b.x,b.y,rx*.83,ry*.83,0,Math.PI*1.02,Math.PI*1.45);live.stroke();
  insetText(live,c,w,v(lampX,lampY,.1),'Лампа · I²R',13,'#d3e6ee',10);
  // Preserve the actual numeric display and convention used by the prior view.
  label(live,w,`ℰ(t) = ${i.emfV.toFixed(2)} В  •  I(t) = ${i.currentA.toFixed(2)} А`,w/2,19,{size:w<500?10.5:13,back:true,color:'#dff4f2'});
  const theta=((a+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;
  label(live,w,`θ = ${(theta*180/Math.PI).toFixed(0)}°  ·  ${p.frequencyHz===0?'стоп':p.direction>0?'↻ вращение':'↺ вращение'}`,w/2,h-15,{size:11});
  return saved;
}
