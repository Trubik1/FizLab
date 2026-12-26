/** Lightweight deterministic perspective renderer for the two optical rigs.
 * No GPU extension, external textures, or runtime network. World geometry is
 * specified in real 3-D coordinates, including the optical plane.
 */
export type V3 = [number, number, number];
export type RGB = [number, number, number];
type Screen = {x:number; y:number; d:number};
export const add=(a:V3,b:V3):V3=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
export const sub=(a:V3,b:V3):V3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
export const mul=(a:V3,t:number):V3=>[a[0]*t,a[1]*t,a[2]*t];
const dot=(a:V3,b:V3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:V3,b:V3):V3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=(v:V3)=>mul(v,1/(Math.hypot(...v)||1));
export const lerp=(a:V3,b:V3,t:number)=>add(a,mul(sub(b,a),t));
export const corners=(lo:V3,hi:V3):V3[]=>[lo,[hi[0],lo[1],lo[2]],[hi[0],hi[1],lo[2]],[lo[0],hi[1],lo[2]],[lo[0],lo[1],hi[2]],[hi[0],lo[1],hi[2]],hi,[lo[0],hi[1],hi[2]]];
export interface Camera {project:(v:V3)=>Screen; plane:(x:number,y:number,z:number)=>V3|null}
export function camera(eye:V3,target:V3,bound:V3[],width:number,height:number,padX=12,padY=18):Camera {
  const forward=unit(sub(target,eye)),right=unit(cross(forward,[0,0,1])),up=cross(right,forward);
  const raw=(v:V3)=>{const r=sub(v,eye),d=Math.max(.001,dot(r,forward));return{x:dot(r,right)/d,y:-dot(r,up)/d,d};};
  const points=bound.map(raw),lx=Math.min(...points.map(p=>p.x)),hx=Math.max(...points.map(p=>p.x)),ly=Math.min(...points.map(p=>p.y)),hy=Math.max(...points.map(p=>p.y));
  const scale=Math.min(Math.max(1,width-2*padX)/Math.max(.001,hx-lx),Math.max(1,height-2*padY)/Math.max(.001,hy-ly));
  const ox=width/2-(lx+hx)*scale/2,oy=height/2-(ly+hy)*scale/2;
  return {project(v){const p=raw(v);return{x:ox+p.x*scale,y:oy+p.y*scale,d:p.d};},
    plane(x,y,z){const dir=add(forward,add(mul(right,(x-ox)/scale),mul(up,-(y-oy)/scale)));if(Math.abs(dir[2])<1e-8)return null;const t=(z-eye[2])/dir[2];return t>0?add(eye,mul(dir,t)):null;}};
}
export interface Face {vertices:V3[]; color:RGB; opacity?:number; edge?:string; noShade?:boolean;}
const light=unit([-0.45,-0.65,1.2]);
function faceFill(f:Face):string {
  const normal=unit(cross(sub(f.vertices[1],f.vertices[0]),sub(f.vertices[2],f.vertices[0])));
  const diffuse=Math.max(0,dot(normal,light));
  const factor=f.noShade?1:.61+.43*diffuse;
  return `rgba(${f.color.map(v=>Math.min(255,Math.round(v*factor))).join(',')},${f.opacity??1})`;
}
export function mesh(ctx:CanvasRenderingContext2D,c:Camera,faces:Face[]) {
  const prepared=faces.map(f=>({f,p:f.vertices.map(c.project)}));
  prepared.sort((a,b)=>b.p.reduce((s,p)=>s+p.d,0)/b.p.length-a.p.reduce((s,p)=>s+p.d,0)/a.p.length);
  for(const {f,p} of prepared){
    ctx.beginPath();p.forEach((v,i)=>i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y));ctx.closePath();
    ctx.fillStyle=faceFill(f);ctx.fill();
    if(f.edge){ctx.strokeStyle=f.edge;ctx.lineWidth=.65;ctx.stroke();}
  }
}
export function box(lo:V3,hi:V3,color:RGB,opacity=1,edge?:string):Face[] {
  const v=corners(lo,hi);
  return [[3,2,1,0],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]].map(indices=>({vertices:indices.map(i=>v[i]),color,opacity,edge}));
}
export function ringPoints(center:V3,radius:number,steps=48,from=0,to=Math.PI*2):V3[]{
  return Array.from({length:steps+1},(_,i)=>{const a=from+(to-from)*i/steps;return [center[0]+radius*Math.cos(a),center[1]+radius*Math.sin(a),center[2]];});
}
/** Cylinder aligned along any world-space direction. Face normals are exact. */
export function cylinder(a:V3,b:V3,r:number,color:RGB,steps=24,opacity=1):Face[]{
  const axis=unit(sub(b,a)),hint:V3=Math.abs(axis[2])>.96?[1,0,0]:[0,0,1];
  const u=unit(cross(axis,hint)),v=cross(axis,u);
  const rim=(at:V3):V3[]=>Array.from({length:steps},(_,i)=>add(at,add(mul(u,r*Math.cos(i*2*Math.PI/steps)),mul(v,r*Math.sin(i*2*Math.PI/steps)))));
  const lo=rim(a),hi=rim(b);
  return [{vertices:[...lo].reverse(),color,opacity},{vertices:hi,color,opacity},...lo.map((p,i)=>({vertices:[p,lo[(i+1)%steps],hi[(i+1)%steps],hi[i]],color,opacity}))];
}
export function extrudeOutline(points:V3[],topZ:number,color:RGB,opacity=1,edge?:string):Face[]{
  const n=points.length,top=points.map(p=>[p[0],p[1],topZ] as V3);
  return [{vertices:top,color,opacity,edge},{vertices:[...points].reverse(),color,opacity},...points.map((p,i)=>({vertices:[p,points[(i+1)%n],top[(i+1)%n],top[i]],color,opacity,edge}))];
}
export function fillPoly(ctx:CanvasRenderingContext2D,c:Camera,points:V3[],color:string,stroke?:string,lineWidth=1){
  const p=points.map(c.project);ctx.beginPath();p.forEach((v,i)=>i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y));ctx.closePath();ctx.fillStyle=color;ctx.fill();
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lineWidth;ctx.stroke();}
}
export function line(ctx:CanvasRenderingContext2D,c:Camera,points:V3[],color:string,width=1,dashed=false){
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.setLineDash(dashed?[5,4]:[]);ctx.strokeStyle=color;ctx.lineWidth=width;
  ctx.beginPath();points.forEach((v,i)=>{const p=c.project(v);if(i)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y);});ctx.stroke();ctx.restore();
}
export function beam(ctx:CanvasRenderingContext2D,c:Camera,a:V3,b:V3,color:string,weight=2,arrow=false){
  const p=c.project(a),q=c.project(b);
  ctx.save();ctx.lineCap='round';ctx.strokeStyle=color;ctx.lineWidth=weight+5;ctx.globalAlpha=.12;ctx.shadowBlur=9;ctx.shadowColor=color;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();
  ctx.globalAlpha=.94;ctx.shadowBlur=3;ctx.lineWidth=weight;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();ctx.shadowBlur=0;
  if(arrow&&Math.hypot(q.x-p.x,q.y-p.y)>14){const t=.65,x=p.x+(q.x-p.x)*t,y=p.y+(q.y-p.y)*t,a1=Math.atan2(q.y-p.y,q.x-p.x);ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-7*Math.cos(a1-.48),y-7*Math.sin(a1-.48));ctx.lineTo(x-7*Math.cos(a1+.48),y-7*Math.sin(a1+.48));ctx.closePath();ctx.fill();}
  ctx.restore();
}
export function label(ctx:CanvasRenderingContext2D,width:number,s:string,x:number,y:number,opts:{size?:number;color?:string;back?:boolean;align?:CanvasTextAlign}={}){
  ctx.save();const{size=11,color='#e8f4f8',back=false,align='center'}=opts;ctx.font=`600 ${size}px system-ui,sans-serif`;const tw=ctx.measureText(s).width;
  const left=align==='left'?Math.max(4,Math.min(x,width-tw-4)):align==='right'?Math.max(tw+4,Math.min(x,width-4)):Math.max(tw/2+6,Math.min(x,width-tw/2-6));
  if(back){const bx=align==='left'?left-4:align==='right'?left-tw-4:left-tw/2-4;ctx.fillStyle='rgba(14,31,41,.92)';ctx.strokeStyle='rgba(143,181,195,.42)';ctx.lineWidth=.6;ctx.beginPath();ctx.roundRect(bx,y-size-3,tw+8,size+7,3);ctx.fill();ctx.stroke();}
  ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='alphabetic';ctx.fillText(s,left,y,Math.max(1,width-10));ctx.restore();
}
export function background(ctx:CanvasRenderingContext2D,w:number,h:number) {
  const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'#263f4d');g.addColorStop(.56,'#172d39');g.addColorStop(1,'#0c1e29');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  const r=ctx.createRadialGradient(w*.42,h*.36,2,w*.42,h*.36,Math.max(w,h)*.64);r.addColorStop(0,'rgba(131,174,189,.13)');r.addColorStop(1,'rgba(4,13,21,.34)');ctx.fillStyle=r;ctx.fillRect(0,0,w,h);
}
