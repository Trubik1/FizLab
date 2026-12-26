/** Local software 3D mesh renderer: real XYZ geometry, perspective, lighting and depth sorting. */
export type Vec = readonly [number, number, number];
type RGB = readonly [number, number, number];
type Mat = { rgb: RGB; alpha?: number; metal?: boolean; glass?: boolean; emissive?: boolean };
type Face = { p: Vec[]; mat: Mat; normal: Vec };
type Point = {x:number;y:number;z:number;k:number};
type Draw = {depth:number;draw:()=>void};
export const add = (a:Vec,b:Vec):Vec=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
export const sub = (a:Vec,b:Vec):Vec=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
export const mul = (a:Vec,s:number):Vec=>[a[0]*s,a[1]*s,a[2]*s];
export const dot = (a:Vec,b:Vec)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const cross = (a:Vec,b:Vec):Vec=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const length = (a:Vec)=>Math.hypot(...a);
const unit = (a:Vec):Vec=>mul(a,1/(length(a)||1));
const mix = (a:Vec,b:Vec,t:number):Vec=>add(a,mul(sub(b,a),t));
export const material=(rgb:RGB,metal=false):Mat=>({rgb,metal});
export const brass=material([182,145,83],true);
const steel=material([147,169,180],true), dark=material([57,75,84]), caseMat=material([54,66,73]), graphite=material([39,53,58]), ceramic=material([223,226,215]);
const glassMat:Mat={rgb:[175,216,232],alpha:.1,glass:true};
const light=unit([-0.45,0.85,0.7]);

export class MeshScene {
  faces:Face[]=[];
  face(p:Vec[],mat:Mat) {
    this.faces.push({p,mat,normal:unit(cross(sub(p[1],p[0]),sub(p[2],p[0])))});
  }
  box(center:Vec,size:Vec,mat:Mat) {
    const [x,y,z]=center,[a,b,c]=size.map(v=>v/2);
    const v:Vec[]=[[x-a,y-b,z-c],[x+a,y-b,z-c],[x+a,y+b,z-c],[x-a,y+b,z-c],[x-a,y-b,z+c],[x+a,y-b,z+c],[x+a,y+b,z+c],[x-a,y+b,z+c]];
    for(const f of [[3,2,1,0],[4,5,6,7],[0,4,7,3],[1,2,6,5],[0,1,5,4],[2,3,7,6]]) this.face(f.map(i=>v[i]),mat);
  }
  tube(a:Vec,b:Vec,r:number,mat:Mat,segments=24,caps=true) {
    const ax=unit(sub(b,a)), u=unit(cross(ax,Math.abs(ax[1])>.9?[1,0,0]:[0,1,0])),v=cross(ax,u);
    const ring=(c:Vec,i:number):Vec=>add(c,add(mul(u,Math.cos(i*2*Math.PI/segments)*r),mul(v,Math.sin(i*2*Math.PI/segments)*r)));
    const rr1:Vec[]=[],rr2:Vec[]=[];
    for(let i=0;i<segments;i++){rr1.push(ring(a,i));rr2.push(ring(b,i));}
    for(let i=0;i<segments;i++)this.face([rr1[i],rr1[(i+1)%segments],rr2[(i+1)%segments],rr2[i]],mat);
    if(caps){this.face([...rr1].reverse(),mat);this.face(rr2,mat);}
  }
  lathe(profile:readonly (readonly[number,number])[],center:Vec,mat:Mat,segments=32){
    const rings=profile.map(([x,r])=>Array.from({length:segments},(_,j)=>add(center,[x,Math.cos(j*2*Math.PI/segments)*r,Math.sin(j*2*Math.PI/segments)*r])));
    for(let i=0;i<rings.length-1;i++)for(let j=0;j<segments;j++){let k=(j+1)%segments;this.face([rings[i][j],rings[i][k],rings[i+1][k],rings[i+1][j]],mat);}
  }
  torus(center:Vec, radius:number, wire:number, mat:Mat, n=32){
    const p=(i:number,j:number):Vec=>add(center,[wire*Math.sin(j*Math.PI/3),(radius+wire*Math.cos(j*Math.PI/3))*Math.cos(i*2*Math.PI/n),(radius+wire*Math.cos(j*Math.PI/3))*Math.sin(i*2*Math.PI/n)]);
    for(let i=0;i<n;i++)for(let j=0;j<6;j++)this.face([p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1)],mat);
  }
  cable(points:Vec[],mat:Mat,r=.035){for(let i=1;i<points.length;i++)this.tube(points[i-1],points[i],r,mat,8,false);}
}

export class View {
  readonly dir:Vec;readonly right:Vec;readonly up:Vec;
  private jobs:Draw[]=[];
  private staticJobs:Draw[]=[];
  readonly ctx:CanvasRenderingContext2D; readonly w:number; readonly h:number; readonly scale:number; readonly cy:number;
  constructor(ctx:CanvasRenderingContext2D,w:number,h:number,yaw:number,pitch:number,scale:number,cy:number) {
    this.ctx=ctx; this.w=w; this.h=h; this.scale=scale; this.cy=cy;
    this.dir=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
    this.right=[Math.cos(yaw),0,-Math.sin(yaw)];this.up=cross(this.dir,this.right);
  }
  project(p:Vec):Point {
    const z=dot(p,this.dir), k=12/(12-z)*this.scale;
    return {x:this.w/2+dot(p,this.right)*k,y:this.cy-dot(p,this.up)*k,z,k};
  }
  polygon(points:Vec[],fill:string,depthBias=0,stroke?:string){
    const p=points.map(q=>this.project(q)), depth=p.reduce((a,b)=>a+b.z,0)/p.length+depthBias;
    const path=new Path2D();path.moveTo(p[0].x,p[0].y);for(let i=1;i<p.length;i++)path.lineTo(p[i].x,p[i].y);path.closePath();
    this.jobs.push({depth,draw:()=>{const c=this.ctx;c.fillStyle=fill;c.fill(path);if(stroke){c.strokeStyle=stroke;c.lineWidth=.6;c.stroke(path);}}});
  }
  mesh(mesh:MeshScene) {
    for(const f of mesh.faces){
      const faceDot=dot(f.normal,this.dir), m=f.mat;
      if(!m.glass&&faceDot<=-.005)continue;
      const diffuse=Math.max(0,dot(f.normal,light)), half=unit(add(light,this.dir)), shine=Math.max(0,dot(f.normal,half))**(m.metal?24:48);
      let c=m.rgb.map(n=>Math.min(255,Math.round(n*(m.emissive?1:0.5+0.55*diffuse)+(m.metal?70:15)*shine)));
      let alpha=m.alpha??1;
      if(m.glass){
        const edge=(1-Math.abs(faceDot))**2;alpha=.035+edge*.23+(faceDot>0?shine*.40:0);
        c=m.rgb.map(n=>Math.round(n*(.74+.26*diffuse)+(255-n)*shine));
      }
      this.polygon(f.p,`rgba(${c.join(',')},${alpha})`);
    }
  }
  segment(a:Vec,b:Vec,color:string,width=1.3,bias=0){
    const p=this.project(a),q=this.project(b);
    this.jobs.push({depth:(p.z+q.z)/2+bias,draw:()=>{const c=this.ctx;c.beginPath();c.moveTo(p.x,p.y);c.lineTo(q.x,q.y);c.lineWidth=width;c.lineCap='round';c.strokeStyle=color;c.stroke();}});
  }
  bead(p:Vec,r:number,color:string,highlight:string){
    const q=this.project(p), radius=Math.max(1.6,r*q.k);
    this.jobs.push({depth:q.z,draw:()=>{const c=this.ctx,g=c.createRadialGradient(q.x-radius*.35,q.y-radius*.38,.1,q.x,q.y,radius);
      g.addColorStop(0,highlight);g.addColorStop(.30,color);g.addColorStop(1,color);c.fillStyle=g;c.beginPath();c.arc(q.x,q.y,radius,0,2*Math.PI);c.fill();}});
  }
  panel(x:number,y:number,z:number,w:number,h:number,label:string,value:string){
    const corners:Vec[]=[[x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z]];
    // All supported camera angles look at the front panel. Decals lie on
    // that face, and must be drawn after its large polygons (centroid sorting
    // would otherwise incorrectly hide the left display at oblique angles).
    this.polygon(corners,'#192c34',100);
    const p=this.project([x,y,z]), a=this.project([x-w/2,y,z]),b=this.project([x+w/2,y,z]);
    this.jobs.push({depth:p.z+101,draw:()=>{const c=this.ctx;c.save();c.translate(p.x,p.y);c.rotate(Math.atan2(b.y-a.y,b.x-a.x));const ww=Math.hypot(b.x-a.x,b.y-a.y);
      const hh=h*p.k; c.fillStyle='#a9d1c8';c.fillRect(-ww*.45,-hh*.35,ww*.9,hh*.70);
      c.fillStyle='#143a3d';c.textAlign='center';c.textBaseline='middle';c.font=`700 ${Math.max(9,Math.min(18,ww*.18))}px ui-monospace,monospace`;c.fillText(value,0,hh*.06,ww*.88);
      c.fillStyle='#c8d2d5';c.font=`600 ${Math.max(7,Math.min(10,ww*.105))}px system-ui,sans-serif`;c.fillText(label,0,-hh*.54,ww);
      c.restore();}});
  }
  freezeStatic(){this.staticJobs=this.jobs.sort((a,b)=>a.depth-b.depth);this.jobs=[];}
  flush(){
    this.jobs.sort((a,b)=>a.depth-b.depth);
    let i=0,j=0;
    while(i<this.staticJobs.length||j<this.jobs.length){
      if(j>=this.jobs.length||(i<this.staticJobs.length&&this.staticJobs[i].depth<=this.jobs[j].depth))this.staticJobs[i++].draw();
      else this.jobs[j++].draw();
    }
    this.jobs=[];
  }
}

export const CATHODE:Vec=[-1.16,.05,0];
export const ANODE:Vec=[1.14,.05,0];
const center:Vec=[0,.05,0];
const lampAim:Vec=[-1.13,.20,0];
export const lampNose:Vec=[-.43,1.23,-.14];
const lampAx=unit(sub(lampNose,lampAim));

export function buildWorkstation(){
  const s=new MeshScene();
  // Optical breadboard, mounting feet, transverse slots and hardware.
  s.box([0,-1.44,0],[4.50,.14,2.12],graphite);
  s.box([0,-1.35,0],[4.40,.10,2.03],steel);
  s.box([0,-1.24,-.22],[3.7,.11,.23],dark);
  for(const x of [-1.76,1.76])for(const z of [-.73,.73])s.tube([x,-1.58,z],[x,-1.39,z],.16,dark,16);
  for(const x of [-1.95,-1.4,-.85,-.3,.3,.85,1.4,1.95])for(const z of [-.82,.43,.84]){
    s.tube([x,-1.294,z],[x,-1.282,z],.035,graphite,10);
  }
  // Tube supports, side clamping collars, feedthroughs.
  for(const sign of [-1,1]){
    const x=sign*1.56;
    s.box([x,-1.12,-.10],[.40,.23,.56],dark);
    s.tube([x,-1.10,0],[x,-.20,0],.095,steel,16);
    s.torus([x,.05,0],.39,.052,dark,24);
    for(const y of [-.16,.25])s.tube([x-.075,y,.37],[x+.075,y,.37],.045,brass,12);
    // Opaque metal terminal sleeve surrounding the neck of the evacuated vessel.
    s.tube([sign*1.58,.05,0],[sign*1.84,.05,0],.218,steel,24);
    s.tube([sign*1.80,.05,0],[sign*1.95,.05,0],.12,ceramic,24);
    s.tube([sign*1.92,.05,0],[sign*2.02,.05,0],.07,brass,20);
    s.tube([sign*1.82,.05,0],[sign*1.16,.05,0],.045,steel,12);
  }
  // Cathode: a large, solid photosensitive metal disc facing the anode.
  s.tube([-1.24,.05,0],[-1.16,.05,0],.53,material([132,148,158],true),36);
  s.tube([-1.16,.05,0],[-1.145,.05,0],.49,material([117,148,160],true),36);
  s.torus([-1.15,.05,0],.52,.019,steel);
  // Transparent collector: narrow circular rim and sparse real mesh wires.
  s.torus([1.14,.05,0],.39,.038,brass,32);
  s.torus([1.17,.05,0],.39,.018,steel,32);
  for(let v=-.30;v<.32;v+=.10){
    const span=Math.sqrt(.37**2-v*v);
    s.tube([1.14,.05+v,-span],[1.14,.05+v,span],.009,steel,8);
    s.tube([1.145,.05-span,v],[1.145,.05+span,v],.009,steel,8);
  }
  // Real curved, transparent envelope with cylindrical body and domed shoulders.
  s.lathe([[-1.68,.22],[-1.57,.30],[-1.48,.46],[-1.28,.63],[-1.08,.68],[-.86,.69],[.86,.69],[1.08,.68],[1.28,.63],[1.48,.46],[1.57,.30],[1.68,.22]],center,glassMat,36);
  s.torus([-1.59,.05,0],.30,.019,{rgb:[155,197,211],alpha:.50,glass:true});
  s.torus([1.59,.05,0],.30,.019,{rgb:[155,197,211],alpha:.50,glass:true});
  // Adjustable optical source, angled at the inner cathode face.
  const back=add(lampNose,mul(lampAx,.55)), mid=add(lampNose,mul(lampAx,.17));
  s.tube(lampNose,back,.22,graphite,28);
  s.tube(lampNose,mid,.245,steel,32);
  s.tube(add(lampNose,mul(lampAx,.02)),add(lampNose,mul(lampAx,.055)),.225,dark,32);
  s.torus([0,-1.21,-.73],.10,.025,steel,20);
  s.tube([-.05,-1.22,-.77],[-.05,1.30,-.77],.06,steel,16);
  s.tube([-.05,1.22,-.77],back,.055,steel,16);
  s.box([-.05,1.22,-.77],[.18,.18,.17],graphite);
  for(let i=1;i<=3;i++){
    const a=add(mid,mul(lampAx,i*.085));s.tube(a,add(a,mul(lampAx,.045)),.234,steel,28);
  }
  // Combined low-voltage supply and current display, mounted in front on the base.
  s.box([0,-.99,.99],[2.7,.54,.62],caseMat);
  s.box([0,-.98,1.307],[2.61,.49,.025],graphite);
  s.box([0,-.70,.97],[2.6,.025,.58],steel);
  for(const x of [-1.22,1.22]){
    s.tube([x,-.82,1.312],[x,-.82,1.36],.032,steel,14);
    s.tube([x,-1.16,1.312],[x,-1.16,1.36],.032,steel,14);
  }
  s.tube([1.03,-.98,1.32],[1.03,-.98,1.40],.10,dark,24);
  s.tube([1.03,-.98,1.40],[1.03,-.98,1.42],.077,steel,24);
  for(const sign of [-1,1]){
    const mat=sign===1?material([154,70,45]):material([50,63,68]);
    s.cable([[sign*2.02,.05,0],[sign*2.12,-.15,.03],[sign*2.11,-.66,.10],[sign*1.94,-1.05,.40],[sign*1.4,-1.20,.72],[sign*1.13,-1.24,1.15]],mat,.027);
    s.tube([sign*1.13,-1.24,1.14],[sign*1.13,-1.24,1.31],.047,mat,14);
  }
  return s;
}
export function drawSourceLens(view:View,color:RGB,intensity:number){
  const s=new MeshScene(),mat:Mat={rgb:intensity>0?color:[75,87,93],emissive:intensity>0};
  s.tube(add(lampNose,mul(lampAx,-.012)),lampNose,.185,mat,32);
  view.mesh(s);
}
export function photonPosition(i:number,count:number,phase:number):Vec {
  const angle=i*2.39996323, r=.08+(i%4)*.073;
  const target:Vec=[-1.143,.05+r*Math.cos(angle),r*Math.sin(angle)];
  return mix(lampNose,target,(phase+i/count)%1);
}
