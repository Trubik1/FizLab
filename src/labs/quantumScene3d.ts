// Lightweight deterministic perspective renderer for the two quantum-lab instruments.
// World-space vertices, camera basis, depth sorting and directional light. No external assets.
export type Vec3 = [number,number,number];
export interface ViewRect {x:number;y:number;w:number;h:number}
export interface Projected {x:number;y:number;depth:number}
export const add3=(a:Vec3,b:Vec3):Vec3=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub3=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
export const mul3=(a:Vec3,n:number):Vec3=>[a[0]*n,a[1]*n,a[2]*n];
const dot=(a:Vec3,b:Vec3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:Vec3,b:Vec3):Vec3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=(a:Vec3):Vec3=>mul3(a,1/(Math.hypot(...a)||1));
const center=(vs:Vec3[]):Vec3=>mul3(vs.reduce((sum,v)=>add3(sum,v),[0,0,0]),1/vs.length);
const light=unit([-3,8,5]);

export class PerspectiveCamera {
  readonly eye:Vec3;
  private forward:Vec3;
  private right:Vec3;
  private up:Vec3;
  scale=1; private tx=0;private ty=0;
  constructor(eye:Vec3,target:Vec3,rect:ViewRect,bounds:Vec3[]) {
    this.eye=eye;this.forward=unit(sub3(target,eye));
    this.right=unit(cross(this.forward,[0,1,0]));
    this.up=unit(cross(this.right,this.forward));
    const pts=bounds.map(v=>this.raw(v));
    const minX=Math.min(...pts.map(p=>p.x)),maxX=Math.max(...pts.map(p=>p.x));
    const minY=Math.min(...pts.map(p=>p.y)),maxY=Math.max(...pts.map(p=>p.y));
    this.scale=Math.min(rect.w/Math.max(.0001,maxX-minX),rect.h/Math.max(.0001,maxY-minY));
    this.tx=rect.x+rect.w/2-(minX+maxX)/2*this.scale;
    this.ty=rect.y+rect.h/2-(minY+maxY)/2*this.scale;
  }
  private raw(v:Vec3):Projected {
    const q=sub3(v,this.eye),depth=Math.max(.02,dot(q,this.forward));
    return {x:dot(q,this.right)/depth,y:-dot(q,this.up)/depth,depth};
  }
  project(v:Vec3):Projected {
    const p=this.raw(v);return {x:this.tx+p.x*this.scale,y:this.ty+p.y*this.scale,depth:p.depth};
  }
  worldRadius(radius:number,depth:number){return radius*this.scale/depth;}
}
export const bounds3=(min:Vec3,max:Vec3):Vec3[]=>[min[0],max[0]].flatMap(x=>[min[1],max[1]].flatMap(y=>[min[2],max[2]].map(z=>[x,y,z] as Vec3)));
interface Material {color:string;alpha?:number;glow?:boolean;outline?:string}
interface Primitive {vs:Vec3[];normal:Vec3|null;material:Material;line?:number;dash?:number[]}
const shade=(hex:string,brightness:number,alpha=1)=>{
  const r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),b=parseInt(hex.slice(5,7),16);
  const lit=(c:number)=>Math.round(Math.max(0,Math.min(255,c*brightness)));
  return `rgba(${lit(r)},${lit(g)},${lit(b)},${alpha})`;
};
export class MeshScene {
  private primitives:Primitive[]=[];
  readonly camera:PerspectiveCamera;
  constructor(camera:PerspectiveCamera){this.camera=camera;}
  face(vs:Vec3[],material:Material,origin?:Vec3){
    let normal=unit(cross(sub3(vs[1],vs[0]),sub3(vs[2],vs[0])));
    if(origin&&dot(normal,sub3(center(vs),origin))<0)normal=mul3(normal,-1);
    this.primitives.push({vs,normal,material});
  }
  box(c:Vec3,size:Vec3,material:Material,yaw=0){
    const [sx,sy,sz]=size.map(n=>n/2);
    const v:Vec3[]=[[-sx,-sy,-sz],[sx,-sy,-sz],[sx,sy,-sz],[-sx,sy,-sz],[-sx,-sy,sz],[sx,-sy,sz],[sx,sy,sz],[-sx,sy,sz]].map(([x,y,z])=>add3(c,[x*Math.cos(yaw)+z*Math.sin(yaw),y,-x*Math.sin(yaw)+z*Math.cos(yaw)]));
    for(const f of [[0,1,2,3],[4,5,6,7],[0,4,5,1],[3,2,6,7],[0,3,7,4],[1,5,6,2]])this.face(f.map(i=>v[i]),material,c);
  }
  cylinder(a:Vec3,b:Vec3,r:number,material:Material,segments=18,caps=true,rEnd=r){
    const axis=unit(sub3(b,a)),side=unit(cross(axis,Math.abs(axis[1])>.9?[1,0,0]:[0,1,0]));
    const up=unit(cross(axis,side));const o=mul3(add3(a,b),.5);
    const ring=(p:Vec3,radius:number)=>Array.from({length:segments},(_,i)=>{
      const angle=i*Math.PI*2/segments;
      return add3(p,add3(mul3(side,Math.cos(angle)*radius),mul3(up,Math.sin(angle)*radius)));
    });
    const ra=ring(a,r),rb=ring(b,rEnd);
    for(let i=0;i<segments;i++){const next=(i+1)%segments;this.face([ra[i],ra[next],rb[next],rb[i]],material,o);}
    if(caps){this.face(ra,material,o);this.face(rb,material,o);}
  }
  line(a:Vec3,b:Vec3,color:string,width=1,alpha=1,dash?:number[]){
    this.primitives.push({vs:[a,b],normal:null,material:{color,alpha,glow:true},line:width,dash});
  }
  render(ctx:CanvasRenderingContext2D){
    const camera=this.camera;
    const ordered=this.primitives.map(p=>{
      const pts=p.vs.map(v=>camera.project(v));const c=center(p.vs);
      return {p,pts,depth:pts.reduce((sum,v)=>sum+v.depth,0)/pts.length,c};
    }).filter(o=>!o.p.normal||dot(o.p.normal,sub3(camera.eye,o.c))>0 || (o.p.material.alpha??1)<.99)
      .sort((a,b)=>b.depth-a.depth);
    for(const {p,pts} of ordered){
      ctx.beginPath();ctx.moveTo(pts[0].x,pts[0].y);
      for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i].x,pts[i].y);
      if(p.line){ctx.strokeStyle=shade(p.material.color,1,p.material.alpha);ctx.lineWidth=p.line;ctx.setLineDash(p.dash??[]);ctx.stroke();}
      else {
        ctx.closePath();const brightness=p.material.glow?1:Math.max(.49,.74+.35*dot(p.normal!,light));
        ctx.fillStyle=shade(p.material.color,brightness,p.material.alpha);ctx.fill();
        if(p.material.outline){ctx.strokeStyle=p.material.outline;ctx.lineWidth=.65;ctx.stroke();}
      }
    }
    ctx.setLineDash([]);
  }
}

export function sceneBackground(ctx:CanvasRenderingContext2D,w:number,h:number) {
  const wall=ctx.createLinearGradient(0,0,0,h);wall.addColorStop(0,'#F3F7F9');wall.addColorStop(.62,'#E5EDF1');wall.addColorStop(1,'#C6D5DC');
  ctx.fillStyle=wall;ctx.fillRect(0,0,w,h);
  const light=ctx.createRadialGradient(w*.44,h*.25,4,w*.44,h*.25,Math.max(w,h)*.72);
  light.addColorStop(0,'rgba(255,255,255,.76)');light.addColorStop(1,'rgba(179,199,210,.04)');
  ctx.fillStyle=light;ctx.fillRect(0,0,w,h);
}

export function plateShadow(ctx:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number){
  ctx.save();ctx.translate(x,y);ctx.scale(Math.max(1,rx),Math.max(1,ry));
  const g=ctx.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,'rgba(39,62,77,.19)');g.addColorStop(1,'rgba(39,62,77,0)');
  ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.fill();ctx.restore();
}
export function roundPanel(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,color:string,stroke='#AEBFC8',radius=8){
  ctx.beginPath();ctx.roundRect(x,y,w,h,radius);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();
}
export function electronicReadout(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,heading:string,value:string,accent='#A3E0D3'){
  const g=ctx.createLinearGradient(0,y,0,y+h);
  g.addColorStop(0,'#415A67');g.addColorStop(1,'#20353F');
  ctx.beginPath();ctx.roundRect(x,y,w,h,7);ctx.fillStyle=g;ctx.fill();ctx.strokeStyle='#59717C';ctx.stroke();
  ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.font='700 9px system-ui';ctx.fillStyle='#DFE9ED';
  ctx.fillText(heading,x+10,y+15,w-24);
  ctx.beginPath();ctx.arc(x+w-10,y+11,2.6,0,2*Math.PI);ctx.fillStyle=accent;ctx.fill();
  ctx.beginPath();ctx.roundRect(x+7,y+21,w-14,h-28,4);ctx.fillStyle='#DDE9E6';ctx.fill();ctx.strokeStyle='#1B3942';ctx.stroke();
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`700 ${Math.min(20,h*.31)}px ui-monospace,Consolas,monospace`;ctx.fillStyle='#24424B';ctx.fillText(value,x+w/2,y+21+(h-28)/2,w-20);
  ctx.textBaseline='alphabetic';
}
