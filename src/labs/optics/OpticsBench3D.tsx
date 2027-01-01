import React, { useEffect, useRef } from 'react';
import { computeOptics, benchFocus, screenProjection, OPTICS_LENS_RADIUS_CM, OPTICS_SCREEN_HALF_HEIGHT_CM, type OpticsParams } from '../../physics/optics';
import { labAudio } from '../../utils/sound';
import { draggedOpticsDistance, pickOpticsHolder, type HolderSegment, type OpticsHolder } from './opticsDrag';

type V3 = [number, number, number];
type RGB = [number, number, number];
type Material = { color: RGB; metallic?: number; alpha?: number; emissive?: number };
type Face = { vertices: V3[]; normal: V3; material: Material };
type P2 = { x: number; y: number; depth: number };

const add = (a: V3,b: V3): V3 => [a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub = (a: V3,b: V3): V3 => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul = (v: V3,k: number): V3 => [v[0]*k,v[1]*k,v[2]*k];
const dot = (a: V3,b: V3) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a: V3,b: V3): V3 => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit = (a: V3) => mul(a,1/(Math.hypot(...a)||1));
const clamp = (n:number,a:number,b:number) => Math.max(a,Math.min(b,n));
const M = (color:RGB, metallic=0, alpha=1, emissive=0): Material => ({color,metallic,alpha,emissive});

const steel=M([137,156,169],.85);
const black=M([36,49,60],.42);
const silver=M([185,202,209],.72);
const warm=M([227,231,221],.05);
const glass=M([150,217,229],.7,.12);
const AXIS=23, APERTURE=OPTICS_LENS_RADIUS_CM, SCREEN_H=OPTICS_SCREEN_HALF_HEIGHT_CM;
const light=unit([-0.48,.86,.31]);
const secondary=unit([.55,.35,-.75]);

class Scene {
  faces: Face[]=[];
  add(v:V3[], material:Material, normal?:V3) {
    this.faces.push({vertices:v,material,normal:normal??unit(cross(sub(v[1],v[0]),sub(v[2],v[0])))});
  }
  box(center:V3,size:V3,material:Material) {
    const p=(x:number,y:number,z:number):V3=>add(center,[x*size[0]/2,y*size[1]/2,z*size[2]/2]);
    this.add([p(-1,-1,-1),p(-1,-1,1),p(-1,1,1),p(-1,1,-1)],material,[-1,0,0]);
    this.add([p(1,-1,-1),p(1,1,-1),p(1,1,1),p(1,-1,1)],material,[1,0,0]);
    this.add([p(-1,-1,-1),p(1,-1,-1),p(1,-1,1),p(-1,-1,1)],material,[0,-1,0]);
    this.add([p(-1,1,-1),p(-1,1,1),p(1,1,1),p(1,1,-1)],material,[0,1,0]);
    this.add([p(-1,-1,-1),p(-1,1,-1),p(1,1,-1),p(1,-1,-1)],material,[0,0,-1]);
    this.add([p(-1,-1,1),p(1,-1,1),p(1,1,1),p(-1,1,1)],material,[0,0,1]);
  }
  rod(x:number,z:number,y0:number,y1:number,r:number,material:Material,n=20) {
    if(y1<=y0)return;
    for(let i=0;i<n;i++){
      const a=i/n*Math.PI*2,b=(i+1)/n*Math.PI*2;
      const p=(t:number,y:number):V3=>[x+r*Math.cos(t),y,z+r*Math.sin(t)];
      const c=(a+b)/2;
      this.add([p(a,y0),p(b,y0),p(b,y1),p(a,y1)],material,[Math.cos(c),0,Math.sin(c)]);
      this.add([[x,y1,z],p(a,y1),p(b,y1)],material,[0,1,0]);
    }
  }
  // A ring in the lens plane, with front/rear annuli and curved inner/outer cylindrical surfaces.
  ring(x:number,y:number,z:number,inner:number,outer:number,thickness:number,material:Material,n=52) {
    const p=(xx:number,r:number,t:number):V3=>[xx,y+r*Math.cos(t),z+r*Math.sin(t)];
    for(let i=0;i<n;i++){
      const a=i/n*Math.PI*2,b=(i+1)/n*Math.PI*2,c=(a+b)/2,front=x-thickness/2,back=x+thickness/2;
      this.add([p(front,inner,a),p(front,outer,a),p(front,outer,b),p(front,inner,b)],material,[-1,0,0]);
      this.add([p(back,inner,b),p(back,outer,b),p(back,outer,a),p(back,inner,a)],material,[1,0,0]);
      this.add([p(front,outer,a),p(back,outer,a),p(back,outer,b),p(front,outer,b)],material,[0,Math.cos(c),Math.sin(c)]);
      this.add([p(front,inner,b),p(back,inner,b),p(back,inner,a),p(front,inner,a)],material,[0,-Math.cos(c),-Math.sin(c)]);
    }
  }
  opticalGlass(converging:boolean,f:number) {
    const segments=48,bands=9;
    const thickness=(r:number)=> {
      const t=1-(r/APERTURE)**2;
      const sag=clamp(36/f,.65,2.6);
      return converging?.55+sag*t:.55+sag*(1-t);
    };
    const p=(side:number,r:number,t:number):V3=>[side*thickness(r),AXIS+r*Math.cos(t),r*Math.sin(t)];
    for (const side of [-1,1]) for(let i=0;i<segments;i++) for(let j=0;j<bands;j++){
      const a=i/segments*Math.PI*2,b=(i+1)/segments*Math.PI*2;
      const r0=j/bands*APERTURE,r1=(j+1)/bands*APERTURE;
      const verts=[p(side,r0,a),p(side,r1,a),p(side,r1,b),p(side,r0,b)];
      const normal=unit(cross(sub(verts[1],verts[0]),sub(verts[2],verts[0])));
      this.add(verts,glass,Math.sign(normal[0])===side?normal:mul(normal,-1));
    }
    const edge=thickness(APERTURE);
    for(let i=0;i<segments;i++){
      const a=i/segments*Math.PI*2,b=(i+1)/segments*Math.PI*2;
      const v=(x:number,t:number):V3=>[x,AXIS+APERTURE*Math.cos(t),APERTURE*Math.sin(t)];
      this.add([v(-edge,a),v(edge,a),v(edge,b),v(-edge,b)],M([91,188,210],.6,.45),[0,Math.cos((a+b)/2),Math.sin((a+b)/2)]);
    }
  }
}

function camera(width:number,height:number,minX:number,maxX:number,flipped:boolean) {
  // Orthographic camera: all geometry lives in true centimetres. A change of
  // viewing angle never changes distances, ray intersections or magnification.
  const dir=unit([flipped?.55:-.55,.48,.78]);
  const right=unit(cross([0,1,0],dir));
  const up=unit(cross(dir,right));
  const origin: V3=[(minX+maxX)/2,18,0];
  const bounds:V3[]=[];
  for(const x of [minX,maxX])for(const y of [-.1,AXIS+SCREEN_H+2])for(const z of [-16,16])bounds.push([x,y,z]);
  const planar=bounds.map(v=>({x:dot(sub(v,origin),right),y:dot(sub(v,origin),up)}));
  const loX=Math.min(...planar.map(p=>p.x)),hiX=Math.max(...planar.map(p=>p.x));
  const loY=Math.min(...planar.map(p=>p.y)),hiY=Math.max(...planar.map(p=>p.y));
  const scale=Math.min((width-28)/(hiX-loX),(height-105)/(hiY-loY));
  const cx=width/2-(loX+hiX)*scale/2,cy=(height+8)/2+(loY+hiY)*scale/2;
  const project=(v:V3):P2=>({x:cx+dot(sub(v,origin),right)*scale,y:cy-dot(sub(v,origin),up)*scale,depth:dot(v,dir)});
  return {project,dir,scale,axisPixels:dot([1,0,0],right)*scale};
}

function paintScene(ctx:CanvasRenderingContext2D, scene:Scene,project:(v:V3)=>P2,dir:V3) {
  const sorted=scene.faces.map(f=>{
    const pts=f.vertices.map(project);
    return {f,pts,depth:pts.reduce((a,p)=>a+p.depth,0)/pts.length};
  }).filter(({f}) => (f.material.alpha??1)<1 || dot(f.normal,dir)>.001)
    .sort((a,b)=>a.depth-b.depth);
  for(const {f,pts} of sorted){
    const mat=f.material,metal=mat.metallic??0;
    // Glass becomes more reflective at grazing incidence (Fresnel-like).
    const alpha=mat===glass ? (mat.alpha??.12) + Math.pow(1-Math.abs(dot(f.normal,dir)),3)*.42 : mat.alpha??1;
    const diffuse=Math.max(0,dot(f.normal,light)),fill=Math.max(0,dot(f.normal,secondary));
    const gloss=Math.pow(Math.max(0,dot(f.normal,unit(add(light,dir)))),18);
    const shade=.48+.50*diffuse+.14*fill;
    const rgb=mat.color.map(c=>Math.round(clamp(c*(shade+(mat.emissive??0))+gloss*metal*110,0,255)));
    ctx.fillStyle=`rgba(${rgb.join(',')},${alpha})`;
    ctx.beginPath();ctx.moveTo(pts[0].x,pts[0].y);
    for(const p of pts.slice(1))ctx.lineTo(p.x,p.y);
    ctx.closePath();ctx.fill();
    // Fine antialias seam coverage on opaque polygons, not a fake bevel.
    if(alpha===1){ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.45;ctx.lineJoin='round';ctx.stroke();}
  }
}

function addHolder(scene:Scene,x:number,bottom:number) {
  scene.box([x,1.5,0],[7,2.1,15],black);
  scene.box([x,2.7,0],[5.9,.6,13],steel);
  scene.rod(x,0,3,bottom,1.08,silver);
  scene.rod(x,0,4,6,1.65,black);
  scene.box([x,4.5,2.4],[2.3,2.2,4.1],black);
  scene.box([x,4.5,4.65],[1.5,1.5,.8],steel);
}

function drawArrow(ctx:CanvasRenderingContext2D,project:(v:V3)=>P2,x:number,h:number,color:string, dashed=false,blur=0,clipped=false) {
  const from=project([x,AXIS,0]),to=project([x,AXIS+h,0]);
  const head= Math.min(2.4,Math.abs(h)*.32);
  const tip=project([x,AXIS+h,0]),left=project([x,AXIS+h-Math.sign(h)*head,-head*.55]),right=project([x,AXIS+h-Math.sign(h)*head,head*.55]);
  ctx.save();ctx.filter=blur?`blur(${blur}px)`:'none';
  ctx.strokeStyle=color;ctx.lineWidth=2.4;ctx.lineCap='round';
  if(dashed)ctx.setLineDash([4,4]);
  ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.lineTo(to.x,to.y);ctx.stroke();ctx.setLineDash([]);
  if(!clipped){ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(tip.x,tip.y);ctx.lineTo(left.x,left.y);ctx.lineTo(right.x,right.y);ctx.closePath();ctx.fill();}ctx.restore();
}

interface Props {
  params:OpticsParams;showRays:boolean;hideFocalMarkers:boolean;flipped:boolean;
  onChangeObjectDist:(d:number)=>void;onChangeScreenDist:(d:number)=>void;
}
interface Drag {
  id:number;target:OpticsHolder;px:number;start:number;axisPixels:number;
}

export const OpticsBench3D: React.FC<Props> = ({params,showRays,hideFocalMarkers,flipped,onChangeObjectDist,onChangeScreenDist}) => {
  const containerRef=useRef<HTMLDivElement>(null);
  const canvasRef=useRef<HTMLCanvasElement>(null);
  const hit=useRef<{segments:Record<OpticsHolder,HolderSegment>;axisPixels:number;radius:number}|null>(null);
  const drag=useRef<Drag|null>(null);
  const frameRef=useRef<[number,number]|null>(null);
  const redraw=useRef<(()=>void)|null>(null);

  useEffect(()=>{
    const canvas=canvasRef.current,container=containerRef.current;
    if(!canvas||!container)return;
    const ctx=canvas.getContext('2d'); if(!ctx)return;
    const draw=()=>{
      const width=Math.max(256,Math.floor(container.clientWidth));
      const height=Math.max(320,Math.floor(container.clientHeight));
      const dpr=Math.min(window.devicePixelRatio||1,2);
      canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
      canvas.style.width=`${width}px`;canvas.style.height=`${height}px`;
      ctx.setTransform(dpr,0,0,dpr,0,0);
      const grad=ctx.createRadialGradient(width*.53,height*.44,1,width*.53,height*.44,width*.66);
      grad.addColorStop(0,'#263842');grad.addColorStop(.62,'#142630');grad.addColorStop(1,'#101B22');
      ctx.fillStyle=grad;ctx.fillRect(0,0,width,height);

      const res=computeOptics(params),obj=-params.objectDistanceCm,scr=params.screenDistanceCm,b=res.imageDistanceCm;
      const imageCanShow=!hideFocalMarkers&&b!==null&&res.imageHeightCm!==null&&Math.abs(b)<=165&&Math.abs(res.imageHeightCm)<=24;
      const railLo=Math.floor((obj-11)/10)*10,railHi=Math.ceil((scr+11)/10)*10;
      const currentFrame:[number,number]=[Math.min(railLo,imageCanShow?b!-8:railLo),Math.max(railHi,imageCanShow?b!+8:railHi)];
      if(!drag.current||!frameRef.current)frameRef.current=currentFrame;
      // Do not chase the computed image or shrink the camera while someone
      // drags. Expand only if an instrument reaches the edge, so neither
      // carriage disappears off the bench during a long gesture.
      else frameRef.current=[Math.min(frameRef.current[0],railLo),Math.max(frameRef.current[1],railHi)];
      const [minX,maxX]=frameRef.current;
      const {project,dir,scale,axisPixels}=camera(width,height,minX,maxX,flipped);
      const scene=new Scene();
      const line=(a:V3,b:V3,color:string,weight:number,dashed=false,glow=0)=>{
        const p=project(a),q=project(b);
        ctx.save();ctx.strokeStyle=color;ctx.lineWidth=weight;ctx.lineCap='round';
        if(dashed)ctx.setLineDash([5,5]);
        if(glow){ctx.shadowColor=color;ctx.shadowBlur=glow;}
        ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();ctx.restore();
      };

      // Industrial optical breadboard: an actual projected work surface and rail.
      const table:V3[]=[[railLo-4,-.4,-16],[railHi+4,-.4,-16],[railHi+4,-.4,16],[railLo-4,-.4,16]];
      const polygon=(points:V3[],color:string)=>{
        const ps=points.map(project);
        ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(ps[0].x,ps[0].y);
        ps.slice(1).forEach(p=>ctx.lineTo(p.x,p.y));ctx.closePath();ctx.fill();
      };
      polygon(table,'#253B46');
      // Gridded, drilled bench behind the mounts. Preserve grid positions in 3D.
      for(let x=Math.ceil(railLo/5)*5;x<=railHi;x+=5)for(let z=-15;z<=15;z+=5){
        const p=project([x,-.37,z]);ctx.fillStyle='#101E25';
        ctx.beginPath();ctx.ellipse(p.x,p.y,Math.max(.45,scale*.29),Math.max(.35,scale*.12),0,0,2*Math.PI);ctx.fill();
      }
      for(const x of [obj,0,scr]){
        const p=project([x,-.3,0]);
        ctx.fillStyle='rgba(0,0,0,.28)';ctx.beginPath();ctx.ellipse(p.x,p.y,Math.max(3,scale*5.4),Math.max(1.5,scale*2),-.14,0,Math.PI*2);ctx.fill();
      }
      const railCenter=(railLo+railHi)/2,railLength=railHi-railLo;
      scene.box([railCenter,.3,0],[railLength,.8,17],black);
      scene.box([railCenter,.95,-5.6],[railLength,1.3,2.35],steel);
      scene.box([railCenter,.95,5.6],[railLength,1.3,2.35],steel);
      scene.box([railCenter,.75,0],[railLength,.65,7.8],M([81,101,111],.6));
      scene.box([railCenter,.9,7.4],[railLength,.7,1.15],silver);
      scene.box([railCenter,.9,-7.4],[railLength,.7,1.15],silver);
      // Engraved marks sit on the aluminium strip (each 5 cm, major 10/20).
      const tickStep=[10,20,30,40,50,100,150].find(step=>step*axisPixels >= (width<480?32:28))??150;
      for(let x=Math.ceil(railLo/5)*5;x<=railHi;x+=5)
        scene.box([x,1.28,7.43],[x%tickStep===0?.14:.085,.03,x%tickStep===0?.81:.46],black);

      // Lens holder, thick mounting ring and translucent optical glass.
      addHolder(scene,0,AXIS-APERTURE-2);
      // A threaded bezel of actual annular geometry.
      scene.ring(0,AXIS,0,APERTURE,APERTURE+1.75,3.0,black);
      scene.ring(-1.62,AXIS,0,APERTURE+.15,APERTURE+1.55,.42,steel);
      scene.ring(1.62,AXIS,0,APERTURE+.15,APERTURE+1.55,.42,steel);
      scene.opticalGlass(params.lensType==='converging',params.focalLengthAbsCm);

      // The illuminated, double-sided target is mounted at the object plane.
      const targetLo=AXIS-2,targetHi=AXIS+params.objectHeightCm+2;
      addHolder(scene,obj,targetLo);
      scene.box([obj-1.1,(targetLo+targetHi)/2,0],[2.1,targetHi-targetLo,8.6],black);
      scene.box([obj-.08,(targetLo+targetHi)/2,0],[.2,targetHi-targetLo-.6,7.8],M([238,241,222],0,1,.39));
      scene.box([obj-2.21,(targetLo+targetHi)/2,0],[.12,targetHi-targetLo-.6,7.8],M([217,228,220],0,1,.23));
      // Screen front surface is the measuring plane x = screen distance.
      addHolder(scene,scr,AXIS-SCREEN_H-1.2);
      // Opal / ground-glass insert and separate metal perimeter, visible
      // from either camera. The front plane at x=s is the measuring plane.
      scene.box([scr+.37,AXIS,0],[.80,2*SCREEN_H,23.1],warm);
      scene.box([scr+.95,AXIS,0],[.21,2*SCREEN_H,23.1],M([198,212,211],.08));
      for(const z of [-11.82,11.82])scene.box([scr+.65,AXIS,z],[1.45,2*SCREEN_H+1.3,.95],black);
      for(const y of [AXIS-SCREEN_H-.35,AXIS+SCREEN_H+.35])scene.box([scr+.65,y,0],[1.45,.7,24.7],black);

      paintScene(ctx,scene,project,dir);

      // Physical coordinate annotation is in the projected rail plane.
      ctx.font=`600 ${width<420?9:10}px ui-monospace, Consolas, monospace`;
      ctx.fillStyle='#C4D7DC';ctx.textAlign='center';ctx.textBaseline='middle';
      for(let x=Math.ceil(railLo/tickStep)*tickStep;x<=railHi;x+=tickStep){
        const p=project([x,1.1,9.7]);
        if(x!==0)ctx.fillText(String(x),p.x,p.y+3);
      }
      // Keep the sign of positions explicit rather than duplicating two rulers.
      const zero=project([0,1.4,12.9]);ctx.fillStyle='#D6E4E8';ctx.fillText('0 см',zero.x,zero.y+3);

      // Arrow on the visible illuminated face: optical coordinates remain at x=obj.
      drawArrow(ctx,project,obj+(dir[0]<0?-2.30:.08),params.objectHeightCm,'#B9302A');

      const h=params.objectHeightCm,f=res.focalLengthCm;
      const source:V3=[obj,AXIS+h,0],lensTop:V3=[0,AXIS+h,0],center:V3=[0,AXIS,0];
      const slope1=-h/f,slope2=-h/params.objectDistanceCm;
      const cast=(start:V3,slope:number,color:string)=>{
        let endX=Math.max(railHi-2,scr+8,imageCanShow&&b!>0?b!+2:0);
        const yAtScreen=start[1]+slope*scr;
        const hits=Math.abs(yAtScreen-AXIS)<=SCREEN_H;
        // Clamp to the drawn working volume, without altering the angle.
        if(slope>0)endX=Math.min(endX,(AXIS+SCREEN_H+4-start[1])/slope);
        if(slope<0)endX=Math.min(endX,(AXIS-SCREEN_H-4-start[1])/slope);
        endX=Math.max(0,endX);
        const stop=hits?Math.min(scr,endX):endX;
        line(start,[stop,start[1]+slope*stop,0],color,width<420?1.7:2.05,false,5);
        if(hits&&endX>scr&&!hideFocalMarkers&&!res.isFocusedOnScreen&&imageCanShow){
          line([scr,yAtScreen,0],[endX,start[1]+slope*endX,0],color,1.1,true);
        }
      };

      if(showRays){
        // Axis + both principal rays are straight in the actual x/y plane.
        line([minX+2,AXIS,0],[maxX-2,AXIS,0],'rgba(172,209,223,.52)',1,true);
        line(source,lensTop,'#FFC867',1.9,false,6);
        line(source,center,'#75DFFF',1.9,false,5);
        cast(lensTop,slope1,'#FFC867');cast(center,slope2,'#75DFFF');
        if(imageCanShow&&b!<0){
          const tip:V3=[b!,AXIS+res.imageHeightCm!,0];
          line(lensTop,tip,'rgba(116,232,194,.92)',1.2,true);
          line(center,tip,'rgba(116,232,194,.92)',1.2,true);
        }
      }
      const projection=screenProjection(params,res);
      if(projection){
        const blur=res.isFocusedOnScreen?0:clamp(projection.raySeparationCm*scale*.32,1.5,9);
        // The base of the arrow is still visible when the projected tip is
        // outside the finite screen. Do not invent a tip at the frame.
        drawArrow(ctx,project,scr+(dir[0]<0?-.14:1.12),projection.visibleTipCm,res.isFocusedOnScreen?'#9D2723':'rgba(186,61,49,.74)',false,blur,projection.clipped);
      }
      if(imageCanShow&&(!res.isReal||!res.isFocusedOnScreen)){
        drawArrow(ctx,project,b!,res.imageHeightCm!,res.isReal?'#83E8BE':'#7ADAC9',true);
      }
      if(showRays&&!hideFocalMarkers){
        ctx.textAlign='center';ctx.textBaseline='bottom';ctx.font='600 10px system-ui, sans-serif';
        const focalPts=[-2,-1,1,2].filter(k=>k*f>=minX+2&&k*f<=maxX-2);
        for(const k of focalPts){
          const p=project([k*f,AXIS,0]);
          ctx.fillStyle='#81D8E9';ctx.beginPath();ctx.arc(p.x,p.y,2.2,0,2*Math.PI);ctx.fill();
          ctx.fillText(Math.abs(k)===1?'F':'2F',p.x,p.y-7-(Math.abs(k)===2&&width<480?7:0));
        }
      }

      // Instrument readout stays readable regardless of angle or canvas size.
      const label=(title:string,value:string,x:number,color='#D6E5E7')=>{
        ctx.textAlign='left';ctx.textBaseline='top';
        ctx.fillStyle='#8FA9B2';ctx.font='600 10px system-ui,sans-serif';ctx.fillText(title,x,13);
        ctx.fillStyle=color;ctx.font=`700 ${width<420?12:15}px system-ui,sans-serif`;ctx.fillText(value,x,28);
      };
      label('ПРЕДМЕТ',`d = ${params.objectDistanceCm.toFixed(1)} см`,14);
      label('ЛИНЗА',hideFocalMarkers?'F = ?':`F = ${Number(f.toFixed(1))} см`,Math.round(width*.36));
      label('ЭКРАН',`${scr.toFixed(1)} см`,Math.round(width*.69),res.isFocusedOnScreen?'#A3F1C6':'#D6E5E7');
      ctx.textBaseline='middle';ctx.textAlign='center';ctx.font='700 12px system-ui,sans-serif';
      const focus=benchFocus(res);
      const labHint:Record<typeof focus,string>={
        infinity:'Предмет в фокусе: лучи параллельны',
        virtual:'Изображение мнимое: отодвиньте предмет',
        'past-end':'Экран не достаёт: отодвиньте предмет от линзы',
        'before-start':'Изображение до начала рейки: приблизьте предмет',
        sharp:projection?.clipped?'Резкое, но края изображения за экраном':'Изображение резкое — снимите замер', adjust:'Переместите экран до резкого изображения',
      };
      const message=res.isAtFocus?'Предмет в фокусе: лучи параллельны'
        : hideFocalMarkers?labHint[focus]
          : res.isFocusedOnScreen?(projection?.clipped?'Изображение резкое, но обрезано экраном':'Резкое перевёрнутое изображение на экране')
            : imageCanShow?(res.isReal?`Действительное: b = ${b!.toFixed(1)} см`:`Мнимое: b = ${b!.toFixed(1)} см`)
              : 'Изображение за границей стенда';
      ctx.fillStyle=res.isFocusedOnScreen?'#A3F1C6':'#D7E6EB';
      ctx.fillText(message,width/2,height-20,width-18);
      hit.current={segments:{
        object:[project([obj,targetHi,0]),project([obj,1.5,0])],
        screen:[project([scr,AXIS+SCREEN_H,0]),project([scr,1.5,0])],
      },axisPixels,radius:Math.max(24,Math.min(54,scale*12.5+5))};
    };
    redraw.current=draw;draw();
    const obs=new ResizeObserver(draw);obs.observe(container);
    return ()=>{obs.disconnect();redraw.current=null;};
  },[params,showRays,hideFocalMarkers,flipped]);

  const pointerDown=(e:React.PointerEvent<HTMLCanvasElement>)=>{
    const h=hit.current;if(!h||drag.current||!e.isPrimary||e.button!==0)return;
    const rect=e.currentTarget.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
    if(y<52||y>rect.height-20)return;
    const target=pickOpticsHolder({x,y},h.segments,h.radius);
    if(!target)return;
    drag.current={id:e.pointerId,target,px:e.clientX,start:target==='object'?params.objectDistanceCm:params.screenDistanceCm,axisPixels:h.axisPixels};
    e.currentTarget.setPointerCapture(e.pointerId);labAudio.playClick();
  };
  const pointerMove=(e:React.PointerEvent<HTMLCanvasElement>)=>{
    const d=drag.current;if(!d||d.id!==e.pointerId)return;
    const value=draggedOpticsDistance(d.target,d.start,e.clientX-d.px,d.axisPixels);
    if(d.target==='object')onChangeObjectDist(value);else onChangeScreenDist(value);
  };
  const pointerUp=(e:React.PointerEvent<HTMLCanvasElement>)=>{
    if(drag.current?.id!==e.pointerId)return;
    drag.current=null;
    if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
    redraw.current?.();
  };
  return <div ref={containerRef} className="relative h-full min-h-[340px] w-full select-none overflow-hidden bg-slate-900 lg:min-h-[430px]">
    <canvas ref={canvasRef} role="img" aria-label="Трёхмерная оптическая скамья, предмет, стеклянная линза в оправе и экран. Расстояния изменяются ползунками или перетаскиванием держателей." className="block h-full w-full cursor-ew-resize touch-pan-y"
      onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp} onLostPointerCapture={pointerUp} />
  </div>;
};
