import { MeshScene, PerspectiveCamera, type Vec3, type Projected } from './quantumScene3d';
import { weightHandle, type LeverHandle, type LeverSide } from './lever/leverDrag';

/** Oblique engineering camera. The front measurement plane is mapped 1:1:
 * (x,y,0) => (x,y). Depth is real projected XYZ geometry, so ruler, forces,
 * protractor and pointer coordinates do not change with the new solids.
 */
class MechanicalCamera extends PerspectiveCamera {
  constructor() {
    super([6.2e6,3.8e6,-1e7],[0,0,0],{x:0,y:0,w:1,h:1},[[0,0,0],[1,1,1]]);
  }
  override project(v:Vec3):Projected {
    return {x:v[0]+v[2]*.62,y:-v[1]-v[2]*.38,depth:v[2]-.62*v[0]-.38*v[1]};
  }
}

export function physicalExtrusion(ctx:CanvasRenderingContext2D,front:[number,number][],depth:number,color:string,outline='rgba(62,86,99,.42)') {
  if(depth<=0||front.length<3)return;
  const scene=new MeshScene(new MechanicalCamera());
  const near=front.map(([x,y])=>[x,-y,0] as Vec3),far=front.map(([x,y])=>[x,-y,depth] as Vec3);
  const mid:Vec3=[front.reduce((a,p)=>a+p[0],0)/front.length,-front.reduce((a,p)=>a+p[1],0)/front.length,depth/2];
  const material={color,outline};
  scene.face(near,material,mid);scene.face(far,material,mid);
  for(let i=0;i<near.length;i++){
    const n=(i+1)%near.length;
    scene.face([near[i],near[n],far[n],far[i]],material,mid);
  }
  scene.render(ctx);
}

export function physicalCylinder(ctx:CanvasRenderingContext2D,a:[number,number],b:[number,number],radius:number,color='#a3b6c0',z=0) {
  const mesh=new MeshScene(new MechanicalCamera());
  mesh.cylinder([a[0],-a[1],z],[b[0],-b[1],z],radius,{color},24,true);
  mesh.render(ctx);
}
export function physicalWheel(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,depth:number) {
  const mesh=new MeshScene(new MechanicalCamera());
  mesh.cylinder([x,-y,0],[x,-y,depth],r,{color:'#405762'},20,true);
  mesh.cylinder([x,-y,-.4],[x,-y,.4],r*.53,{color:'#9fb5bf'},16,true);
  mesh.render(ctx);
  screwHead(ctx,x,y,r*.25);
}

// Presentation helpers for the mechanical school-lab instruments.
// All dimensions are drawing coordinates; they do not alter simulation state.
export function laboratoryBench(ctx: CanvasRenderingContext2D, width: number, height: number, benchY = height * .73) {
  const wall = ctx.createLinearGradient(0, 0, 0, benchY);
  wall.addColorStop(0, '#E7EDF1');
  wall.addColorStop(.65, '#F8FAFB');
  wall.addColorStop(1, '#EDF3F5');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, width, height);
  const light = ctx.createRadialGradient(width * .44, height * .35, 12, width * .45, height * .36, Math.max(width, height) * .64);
  light.addColorStop(0, 'rgba(255,255,255,.64)');
  light.addColorStop(1, 'rgba(194,207,213,.08)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, width, benchY);
  const bench = ctx.createLinearGradient(0, benchY, 0, height);
  bench.addColorStop(0, '#D5DFE4'); bench.addColorStop(.32, '#E3E9EC'); bench.addColorStop(1, '#C9D5DC');
  ctx.fillStyle = bench;
  ctx.fillRect(0, benchY, width, height - benchY);
  ctx.fillStyle = 'rgba(89,116,128,.14)'; ctx.fillRect(0, benchY, width, 1);
  ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(0, benchY + 1, width, 2);
}

export function contactShadow(ctx: CanvasRenderingContext2D, x:number,y:number,rx:number,ry:number, opacity=.18) {
  if (rx <= 0 || ry <= 0) return;
  ctx.save(); ctx.translate(x,y); ctx.scale(rx,ry);
  const shadow=ctx.createRadialGradient(0,0,0,0,0,1);
  shadow.addColorStop(0,`rgba(25,47,56,${opacity})`);
  shadow.addColorStop(.7,`rgba(25,47,56,${opacity * .58})`);
  shadow.addColorStop(1,'rgba(25,47,56,0)');
  ctx.fillStyle=shadow;ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.fill();ctx.restore();
}

export function finishPlate(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number, colors:string[], radius=4, stroke='#42545D', vertical=true, depth=0) {
  if(w <= 0 || h <= 0) return;
  if(depth>0) {
    const bevel=Math.min(radius,w/3,h/3);
    const pts:[number,number][]=[[x+bevel,y],[x+w-bevel,y],[x+w,y+bevel],[x+w,y+h-bevel],[x+w-bevel,y+h],[x+bevel,y+h],[x,y+h-bevel],[x,y+bevel]];
    physicalExtrusion(ctx,pts,depth,colors[Math.floor((colors.length-1)/2)],stroke);
  }
  const g=ctx.createLinearGradient(x,y,vertical?x:x+w,vertical?y+h:y);
  colors.forEach((c,i)=>g.addColorStop(i/Math.max(1,colors.length-1),c));
  ctx.fillStyle=g;ctx.strokeStyle=stroke;ctx.lineWidth=1;
  ctx.beginPath();ctx.roundRect(x,y,w,h,Math.min(radius,w/2,h/2));ctx.fill();ctx.stroke();
  if (w > 8 && h > 6) {
    ctx.strokeStyle='rgba(255,255,255,.42)';ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(x+radius,y+2);ctx.lineTo(x+w-radius,y+2);ctx.stroke();
  }
}
export const steelFinish=['#718590','#E9F2F5','#BBCAD1','#71838D'];
export const darkFinish=['#5B727C','#3F535D','#263A43'];
export const brassFinish=['#F5DFA7','#C1A06B','#947446'];

export function screwHead(ctx:CanvasRenderingContext2D,x:number,y:number,r:number) {
  const g=ctx.createRadialGradient(x-r*.3,y-r*.4,.1,x,y,r);
  g.addColorStop(0,'#F8FEFF');g.addColorStop(.46,'#C3D3D9');g.addColorStop(1,'#596B73');
  ctx.fillStyle=g;ctx.strokeStyle='#53666F';ctx.lineWidth=.7;
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.strokeStyle='#586B73';ctx.lineWidth=.9;ctx.beginPath();ctx.moveTo(x-r*.6,y+r*.36);ctx.lineTo(x+r*.6,y-r*.36);ctx.stroke();
}

export function digitalGauge(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,label:string,value:string,accent='#80C1AA') {
  finishPlate(ctx,x,y,w,h,['#465D68','#263C47','#1C3038'],7,'#354B56',true,6);
  ctx.fillStyle=accent;ctx.beginPath();ctx.arc(x+w-9,y+9,2.3,0,Math.PI*2);ctx.fill();
  ctx.textAlign='left';ctx.textBaseline='middle';ctx.font='700 9px system-ui,sans-serif';ctx.fillStyle='#D8E5EA';
  ctx.fillText(label,x+8,y+11, w-22);
  finishPlate(ctx,x+7,y+20,w-14,h-27,['#CFDBD9','#EEF4ED','#CFDDD9'],3,'#1A333F');
  ctx.font=`700 ${w<122?12:15}px ui-monospace,Consolas,monospace`;ctx.fillStyle='#253E45';ctx.textAlign='center';
  ctx.fillText(value,x+w/2,y+20+(h-27)/2,w-20);
  ctx.textBaseline='alphabetic';
}

export function footedStand(ctx:CanvasRenderingContext2D,rodX:number,topY:number,bottomY:number,armEndX:number,baseW=94) {
  contactShadow(ctx,rodX+baseW*.15,bottomY+8,baseW*.72,12,.23);
  finishPlate(ctx,rodX-baseW*.4,bottomY-7,baseW,15,darkFinish,4,'#405762',true,Math.min(24,baseW*.30));
  physicalCylinder(ctx,[rodX,topY],[rodX,bottomY],5,'#b3c5cd');
  physicalCylinder(ctx,[rodX,topY+1],[armEndX,topY+1],4,'#b8cbd3');
  finishPlate(ctx,rodX-8,topY-8,16,18,darkFinish,4,'#425661',true,7);
  screwHead(ctx,rodX,topY+1,3.2);
}

export function engravedWeight(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number, text:string,metal:'warm'|'cool'|'green'='warm') {
  const colors = metal==='warm'?['#E4CD99','#C7AA72','#90754B','#BBA16D']
    :metal==='green'?['#AEC6B9','#718F81','#42675A','#7C9C8F']:['#D8E4E9','#9AAFB8','#5E7884','#92A6B0'];
  finishPlate(ctx,x+w*.18,y-5,w*.64,7,colors,2,'#53646C',false,Math.min(7,w*.22));
  finishPlate(ctx,x,y,w,h,colors,Math.min(6,w*.15),'#51666F',false,Math.min(17,w*.31));
  ctx.fillStyle='rgba(32,51,60,.25)';ctx.fillRect(x+1,y+h-4,w-2,3);
  if(text && w >= 30 && h >= 22) {
    const plaqueWidth=w-5;
    finishPlate(ctx,x+(w-plaqueWidth)/2,y+h*.38,plaqueWidth,Math.min(18,h*.51),['#F0F4F0','#D8E1DB'],3,'#778C8C');
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 10.5px system-ui,sans-serif';ctx.fillStyle='#203641';
    ctx.fillText(text,x+w/2,y+h*.38+Math.min(18,h*.51)/2,plaqueWidth-2);
    ctx.textBaseline='alphabetic';
  }
}

export function containedText(ctx:CanvasRenderingContext2D, text:string,x:number,y:number,width:number) {
  const tw=ctx.measureText(text).width;
  ctx.save();ctx.textAlign='left';ctx.fillText(text, Math.max(5,Math.min(width-tw-5,x)),y);ctx.restore();
}

// Perspective views for the three mechanical arrangements whose instruments are
// operated through controls rather than direct dragging of the scale.
// Their original front projection remains available for exact graphical readings.
import { bounds3 } from './quantumScene3d';
const machined={color:'#a7bac5',outline:'rgba(57,78,91,.25)'};
const cast={color:'#405a68',outline:'rgba(26,46,57,.28)'};
const steel={color:'#829da8'};
const brass={color:'#c7ac72'};
const rubber={color:'#253945'};
const blue={color:'#6798ad',outline:'rgba(41,81,98,.32)'};
const green={color:'#739d86',outline:'rgba(41,81,66,.28)'};
type Material=Parameters<MeshScene['box']>[2];

function xyzBox(scene:MeshScene,c:Vec3,size:Vec3,m:Material,angle=0) {
  const x=size[0]/2,y=size[1]/2,z=size[2]/2;
  const vertices:Vec3[]=[[-x,-y,-z],[x,-y,-z],[x,y,-z],[-x,y,-z],[-x,-y,z],[x,-y,z],[x,y,z],[-x,y,z]].map(([a,b,d])=>
    [c[0]+a*Math.cos(angle)-b*Math.sin(angle),c[1]+a*Math.sin(angle)+b*Math.cos(angle),c[2]+d]);
  for(const f of [[0,1,2,3],[4,5,6,7],[0,4,5,1],[3,2,6,7],[0,3,7,4],[1,5,6,2]])scene.face(f.map(i=>vertices[i]),m,c);
}
function projectedText(ctx:CanvasRenderingContext2D,camera:PerspectiveCamera,p:Vec3,label:string, color='#243c49',size=11,dy=0) {
  const q=camera.project(p);ctx.fillStyle=color;ctx.font=`700 ${size}px system-ui,sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';
  const w=ctx.canvas.width/ctx.getTransform().a;
  const tw=ctx.measureText(label).width;
  ctx.fillText(label,Math.max(tw/2+4,Math.min(w-tw/2-4,q.x)),q.y+dy);
  ctx.textBaseline='alphabetic';
}
function projectedArrow(ctx:CanvasRenderingContext2D,camera:PerspectiveCamera,from:Vec3,to:Vec3,col:string,label:string,occupied:{x:number;y:number;w:number;h:number}[]=[]){
  const a=camera.project(from),b=camera.project(to);
  const ang=Math.atan2(b.y-a.y,b.x-a.x),len=Math.hypot(b.x-a.x,b.y-a.y);
  if(len<2)return;
  ctx.strokeStyle=col;ctx.fillStyle=col;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
  const head=Math.min(8,len*.6);
  ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-head*Math.cos(ang-.5),b.y-head*Math.sin(ang-.5));ctx.lineTo(b.x-head*Math.cos(ang+.5),b.y-head*Math.sin(ang+.5));ctx.closePath();ctx.fill();
  ctx.font='700 10.5px system-ui';const ww=Math.ceil(ctx.measureText(label).width+10),hh=18;
  const width=ctx.canvas.width/ctx.getTransform().a,height=ctx.canvas.height/ctx.getTransform().d;
  const candidates=[7,21,35].flatMap(d=>[[d,-hh/2],[-ww-d,-hh/2],[-ww/2,d],[-ww/2,-hh-d],[d,d],[-ww-d,d]].map(([dx,dy])=>({x:Math.max(3,Math.min(width-ww-3,b.x+dx)),y:Math.max(35,Math.min(height-hh-2,b.y+dy)),w:ww,h:hh})));
  const box=candidates.find(c=>!occupied.some(o=>c.x<o.x+o.w+2&&c.x+c.w+2>o.x&&c.y<o.y+o.h+2&&c.y+c.h+2>o.y))??candidates[0];
  occupied.push(box);
  ctx.fillStyle='rgba(249,252,252,.96)';ctx.strokeStyle=col;ctx.lineWidth=.85;ctx.beginPath();ctx.roundRect(box.x,box.y,ww,hh,4);ctx.fill();ctx.stroke();
  ctx.fillStyle=col;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,box.x+ww/2,box.y+hh/2);ctx.textBaseline='alphabetic';
}

interface CartView {x1M:number;x2M:number;v1Ms:number;v2Ms:number;collided:boolean}
export function spatialCollision(ctx:CanvasRenderingContext2D,width:number,height:number,s:CartView,m1:number,m2:number,willCollide:boolean,showVectors:boolean,turn:number) {
  laboratoryBench(ctx,width,height);
  const span=Math.max(2.85,Math.abs(s.x2M-s.x1M)+1.85),center=(s.x1M+s.x2M)/2;
  const yaw=.18+turn,half=span/2;
  const camera=new PerspectiveCamera([Math.sin(yaw)*span*2.7,span*1.65,Math.cos(yaw)*span*2.7],[0,.32,0],
    {x:12,y:94,w:width-24,h:height-120},bounds3([-half,-.26,-.64],[half,.85,.67]));
  const base=new MeshScene(camera),track=new MeshScene(camera),carts=new MeshScene(camera);
  const foot=camera.project([0,-.2,0]);contactShadow(ctx,foot.x,foot.y,width*.44,height*.07,.17);
  for(const x of [-half*.77,half*.77]){
    base.box([x,-.15,0],[.44,.15,.78],cast);
    base.box([x,-.015,0],[.18,.19,.52],steel);
  }
  track.box([0,.14,0],[span,.24,1.0],machined);
  for(const z of [-.33,.33])track.box([0,.281,z],[span,.042,.087],steel);
  for(let m=Math.ceil(center-half);m<=center+half;m++){
    const x=m-center;track.line([x,.142,.502],[x,.245,.502],'#48616d',1.2);
  }
  for(const x of [-half+.12,half-.12]){
    track.box([x,.58,-.50],[.07,.59,.09],steel);
    track.box([x,.91,-.50],[.14,.12,.17],cast);
  }
  base.render(ctx);track.render(ctx);
  function cart(x:number,m:number,isBlue:boolean){
    const y=.53;
    carts.box([x,y,0],[.52,.245,.56],isBlue?blue:green);
    carts.box([x,.674,0],[.37,.04,.42],machined);
    const layers=Math.min(3,Math.max(1,Math.ceil(m)));
    for(let i=0;i<layers;i++)carts.box([x,.718+i*.038,0],[.26,.041,.32],brass);
    for(const dx of [-.17,.17])for(const side of [-1,1]){
      const z=side*.28;
      carts.cylinder([x+dx,.343,z],[x+dx,.343,z+side*.074],.065,rubber,14);
      carts.cylinder([x+dx,.343,z+side*.074],[x+dx,.343,z+side*.084],.033,machined,12);
    }
    for(const dx of [-.234,.234])carts.box([x+dx,.47,0],[.048,.09,.58],cast);
    carts.box([x,.535,.286],[.22,.086,.013],cast);
  }
  const x1=s.x1M-center,x2=s.x2M-center;
  cart(x1,m1,true);cart(x2,m2,false);carts.render(ctx);
  projectedText(ctx,camera,[x1,.535,.30],'Т1','#f4f9fa',10);
  projectedText(ctx,camera,[x2,.535,.30],'Т2','#f4f9fa',10);
  if(showVectors){
    const occupied:{x:number;y:number;w:number;h:number}[]=[];
    for(const [x,v,m,z,col] of [[x1,s.v1Ms,m1,.12,'#246f9b'],[x2,s.v2Ms,m2,-.12,'#237a5d']] as [number,number,number,number,string][]){
      if(Math.abs(m*v)>.04)projectedArrow(ctx,camera,[x,1.02,z],[x+Math.sign(v)*Math.min(span*.20,.09+Math.abs(m*v)*.10),1.02,z],col,`p=${(m*v).toFixed(2)}`,occupied);
    }
  }
  const g=Math.min(180,(width-34)/2);
  digitalGauge(ctx,10,37,g,51,`Т1 · ${m1.toFixed(1)} кг`,`v=${s.v1Ms.toFixed(2)} м/с`,'#85C7EB');
  digitalGauge(ctx,width-g-12,37,g,51,`Т2 · ${m2.toFixed(1)} кг`,`v=${s.v2Ms.toFixed(2)} м/с`,'#8DCCAF');
  ctx.fillStyle=s.collided?'#147a60':'#3e5967';ctx.font='700 12px system-ui';ctx.textAlign='left';
  ctx.fillText(s.collided?'Соударение произошло':willCollide?'Движение до столкновения':'Тележки не столкнутся',13,24,width-26);
  ctx.fillStyle='#496572';ctx.font='600 10px system-ui';ctx.textAlign='center';ctx.fillText('Динамическая дорожка • точная шкала во фронтальном виде',width/2,height-10,width-18);
}

interface RampView {massKg:number;angleDeg:number;lengthM:number;pullForceN:number}
interface RampForce {normalN:number;actualFrictionN:number;criticalAngleDeg:number}
export function spatialIncline(ctx:CanvasRenderingContext2D,width:number,height:number,params:RampView,metrics:RampForce,distance:number,velocity:number,atEnd:boolean,showVectors:boolean,turn:number){
  laboratoryBench(ctx,width,height);
  const a=params.angleDeg*Math.PI/180, L=params.lengthM,run=L*Math.cos(a),rise=L*Math.sin(a),left=-run/2;
  const top:Vec3=[left+run,.12+rise,0];
  const yaw=.26+turn;
  const camera=new PerspectiveCamera([4.5*Math.sin(yaw),3.7,4.5*Math.cos(yaw)],[0,.83,0],{x:10,y:46,w:width-20,h:height-68},bounds3([-run/2-.24,-.17,-.55],[run/2+.24,Math.max(1.25,rise+.42),.55]));
  const base=new MeshScene(camera),wedge=new MeshScene(camera),parts=new MeshScene(camera);
  const floor=camera.project([0,-.16,0]);contactShadow(ctx,floor.x,floor.y,width*.39,13,.19);
  base.box([0,0,0],[run+.23,.15,.98],cast);base.render(ctx);
  const z=.39, f:Vec3[]=[[left,.12,z],[left+run,.12,z],[left+run,.12+rise,z]];
  const back=f.map(v=>[v[0],v[1],-z] as Vec3),mid:Vec3=[left+run*.65,.12+rise*.33,0];
  const wood={color:'#cbb185',outline:'rgba(95,74,45,.28)'};
  wedge.face(f,wood,mid);wedge.face(back,wood,mid);
  for(let i=0;i<3;i++){const j=(i+1)%3;wedge.face([f[i],f[j],back[j],back[i]],wood,mid);}
  // The actual contact face is exactly the plane determined by θ.
  for(let i=1;i<10;i++){
    const f=i/10;wedge.line([left+f*run,.12+f*rise+.002,-z],[left+f*run,.12+f*rise+.002,z],'#987a51',i%5===0?1.2:.55,.8);
  }
  wedge.render(ctx);
  parts.cylinder([top[0],.06,-.32],[top[0],top[1],-.32],.043,machined,14);
  const pos=Math.max(0,Math.min(L,distance)),nx=-Math.sin(a),ny=Math.cos(a);
  const sx=left+pos*Math.cos(a),sy=.12+pos*Math.sin(a);
  const c:Vec3=[sx+nx*.115,sy+ny*.115,0];
  xyzBox(parts,c,[.24,.23,.33],machined,a);
  if(params.pullForceN>0){
    const q:Vec3=[top[0]+nx*.12,top[1]+ny*.12,0];parts.cylinder([q[0],q[1],-.045],[q[0],q[1],.045],.065,steel,16);
    parts.line(c,q,'#48606c',1.5);
  }
  parts.render(ctx);
  if(!showVectors)projectedText(ctx,camera,[c[0],c[1],.18],`${params.massKg.toFixed(1)} кг`,'#203d49',10);
  if(showVectors){
    const mg=params.massKg*9.81,scale=.48/Math.max(mg,params.pullForceN,1),p:Vec3=[c[0],c[1],.24];
    const q=camera.project(p),reserved=[{x:q.x-25,y:q.y-17,w:50,h:34}];
    const ar=(dx:number,dy:number,col:string,label:string)=>projectedArrow(ctx,camera,p,[p[0]+dx*scale,p[1]+dy*scale,p[2]],col,label,reserved);
    ar(0,-mg,'#c63030','mg');ar(nx*metrics.normalN,ny*metrics.normalN,'#16816b','N');
    ar(Math.cos(a)*metrics.actualFrictionN,Math.sin(a)*metrics.actualFrictionN,'#a36b18','Fтр');
    ar(Math.cos(a)*params.pullForceN,Math.sin(a)*params.pullForceN,'#236c93','Fтяги');
  }
  ctx.fillStyle='#3d5764';ctx.font='700 12px system-ui';ctx.textAlign='left';
  ctx.fillText(`θ = ${params.angleDeg.toFixed(0)}° · порог срыва ${metrics.criticalAngleDeg.toFixed(1)}°`,12,19,width-24);
  ctx.font='600 11px system-ui';ctx.fillText(atEnd?'Конец пути — сбрось опыт':`v = ${velocity.toFixed(2)} м/с · m = ${params.massKg.toFixed(1)} кг`,12,36,width-24);
  ctx.fillStyle='#506d78';ctx.font='600 10px system-ui';ctx.textAlign='center';ctx.fillText('Наклон в масштабе · точная схема во фронтальном виде',width/2,height-10,width-20);
  return camera.project([top[0],top[1],z]);
}
export function spatialLever(ctx:CanvasRenderingContext2D,width:number,height:number,tilt:number,m1:number,l1:number,m2:number,l2:number,balanced:boolean,deltaMoment:number,showVectors:boolean,turn:number){
  laboratoryBench(ctx,width,height);
  // Front teaching view: the two ends of a horizontal beam are at equal depth.
  // An oblique camera makes a balanced beam look falsely tilted.
  const yaw=turn;
  const camera=new PerspectiveCamera([4.8*Math.sin(yaw),3.05,4.8*Math.cos(yaw)],[0,1.0,0],{x:10,y:42,w:width-20,h:height-65},bounds3([-1.24,-.17,-.40],[1.24,1.97,.40]));
  const base=new MeshScene(camera),beam=new MeshScene(camera),weights=new MeshScene(camera);
  const pivotY=1.52,a=-tilt*Math.PI/180;
  const rot=(x:number,y:number,z=0):Vec3=>[x*Math.cos(a)-y*Math.sin(a),pivotY+x*Math.sin(a)+y*Math.cos(a),z];
  const foot=camera.project([0,-.16,0]);contactShadow(ctx,foot.x,foot.y,width*.33,13,.20);
  base.box([0,.01,0],[.74,.19,.65],cast);
  base.cylinder([0,.10,0],[0,pivotY-.1,0],.082,machined,18);
  base.box([0,pivotY-.095,0],[.24,.23,.22],cast);base.render(ctx);
  xyzBox(beam,[0,pivotY,0],[2.18,.14,.23],machined,a);
  xyzBox(beam,rot(0,.026,.121),[2.12,.071,.02],{color:'#e4d3a6'},a);
  for(let i=-10;i<=10;i++)beam.line(rot(i/10,-.005,.134),rot(i/10,i%2===0?.054:.026,.134),'#6b6555',i%2===0?1.15:.7);
  beam.cylinder([0,pivotY,-.15],[0,pivotY,.19],.07,brass,18);beam.render(ctx);
  for(const x of [-1,-.5,0,.5,1]){
    projectedText(ctx,camera,rot(x,.13,.14),Math.abs(x).toFixed(x===0?0:1),'#405d68',width<450?9:10);
  }
  const anchors:[Vec3,number,string][]=[[rot(-l1,-.07),m1,'F₁'],[rot(l2,-.07),m2,'F₂']];
  const centers:{p:Vec3;m:number;label:string}[]=[];
  const handles:LeverHandle[]=[];
  for(const [p,m,label] of anchors){
    const wt=.18+.029*m,wp:Vec3=[p[0],p[1]-.22-wt*.5,p[2]];
    weights.line(p,[p[0],p[1]-.22,p[2]],'#425d6b',1.8);
    weights.box(wp,[wt,wt*.88,wt*.80],label==='F₁'?blue:green);
    centers.push({p:wp,m,label});
    const side:LeverSide=label==='F₁'?'left':'right';
    const vertices=bounds3([wp[0]-wt/2,wp[1]-wt*.44,wp[2]-wt*.40],[wp[0]+wt/2,wp[1]+wt*.44,wp[2]+wt*.40]);
    handles.push(weightHandle(side,camera.project(wp),vertices.map(v=>camera.project(v)),arm=>{
      const a=rot(side==='left'?-arm:arm,-.07);
      return camera.project([a[0],a[1]-.22-wt*.5,a[2]]);
    }));
  }
  weights.render(ctx);
  for(const {p,m,label} of centers){
    projectedText(ctx,camera,[p[0],p[1],p[2]+(.18+.029*m)*.42],`${m.toFixed(1)} кг`,'#f8fbfc',width<450?9:11);
    if(showVectors)projectedArrow(ctx,camera,[p[0],p[1]-.12,p[2]+.16],[p[0],p[1]-.12-Math.max(.09,Math.min(.31,m*.07)),p[2]+.16],'#c53030',label);
  }
  if(showVectors)projectedArrow(ctx,camera,[0,pivotY,.18],[0,pivotY+.26,.18],'#177d65','N');
  ctx.fillStyle=balanced?'#18785f':'#bd3636';ctx.font='700 12px system-ui';ctx.textAlign='left';
  ctx.fillText(balanced?'Рычаг в равновесии (M₁ = M₂)':`Дисбаланс: ΔM = ${deltaMoment.toFixed(2)} Н·м`,12,19,width-24);
  ctx.fillStyle='#4b6774';ctx.font='600 10.5px system-ui';ctx.fillText(`l₁ = ${l1.toFixed(1)} м  •  l₂ = ${l2.toFixed(1)} м`,12,36,width-24);
  ctx.textAlign='center';ctx.fillText('Угол наклона — индикатор дисбаланса',width/2,height-10,width-20);
  return handles;
}
