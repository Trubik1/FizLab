import React,{useEffect,useRef} from 'react';
import { computePolarization } from '../../physics/polarization';

type Vec=[number,number,number];
type RGB=[number,number,number];
type Face={v:Vec[];n:Vec;color:RGB;metal?:number;alpha?:number};
type Point={x:number;y:number;depth:number};
const add=(a:Vec,b:Vec):Vec=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a:Vec,b:Vec):Vec=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a:Vec,k:number):Vec=>[a[0]*k,a[1]*k,a[2]*k];
const dot=(a:Vec,b:Vec)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:Vec,b:Vec):Vec=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=(a:Vec)=>mul(a,1/(Math.hypot(...a)||1));
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const H=19,R=10, SRC=-50,P=-25,A=8,SCREEN=42;
const dark:RGB=[37,52,61],metal:RGB=[146,165,174],aluminium:RGB=[194,206,210];
const body:RGB=[66,82,91],opal:RGB=[173,190,188];
const light=norm([-0.4,.85,.42]);

class Mesh {
  faces:Face[]=[];
  face(v:Vec[],n:Vec,color:RGB,metal=0,alpha=1) {this.faces.push({v,n,color,metal,alpha});}
  box(c:Vec,s:Vec,color:RGB,metal=0){
    const p=(x:number,y:number,z:number):Vec=>add(c,[x*s[0]/2,y*s[1]/2,z*s[2]/2]);
    this.face([p(-1,-1,-1),p(-1,-1,1),p(-1,1,1),p(-1,1,-1)],[-1,0,0],color,metal);
    this.face([p(1,-1,-1),p(1,1,-1),p(1,1,1),p(1,-1,1)],[1,0,0],color,metal);
    this.face([p(-1,-1,-1),p(1,-1,-1),p(1,-1,1),p(-1,-1,1)],[0,-1,0],color,metal);
    this.face([p(-1,1,-1),p(-1,1,1),p(1,1,1),p(1,1,-1)],[0,1,0],color,metal);
    this.face([p(-1,-1,-1),p(-1,1,-1),p(1,1,-1),p(1,-1,-1)],[0,0,-1],color,metal);
    this.face([p(-1,-1,1),p(1,-1,1),p(1,1,1),p(-1,1,1)],[0,0,1],color,metal);
  }
  rod(x:number,z:number,lo:number,hi:number,r:number,color:RGB,metal=.8){
    for(let i=0;i<20;i++){
      const a=i*Math.PI/10,b=(i+1)*Math.PI/10,t=(a+b)/2;
      const p=(k:number,y:number):Vec=>[x+r*Math.cos(k),y,z+r*Math.sin(k)];
      this.face([p(a,lo),p(b,lo),p(b,hi),p(a,hi)],[Math.cos(t),0,Math.sin(t)],color,metal);
      this.face([[x,hi,z],p(a,hi),p(b,hi)],[0,1,0],color,metal);
    }
  }
  ring(x:number,inner:number,outer:number,thick:number,color:RGB,metalness=.75,alpha=1){
    const front=x-thick/2,back=x+thick/2;
    const p=(xx:number,r:number,t:number):Vec=>[xx,H+r*Math.cos(t),r*Math.sin(t)];
    for(let i=0;i<56;i++){
      const a=i*Math.PI/28,b=(i+1)*Math.PI/28,t=(a+b)/2;
      this.face([p(front,inner,a),p(front,outer,a),p(front,outer,b),p(front,inner,b)],[-1,0,0],color,metalness,alpha);
      this.face([p(back,inner,b),p(back,outer,b),p(back,outer,a),p(back,inner,a)],[1,0,0],color,metalness,alpha);
      this.face([p(front,outer,a),p(back,outer,a),p(back,outer,b),p(front,outer,b)],[0,Math.cos(t),Math.sin(t)],color,metalness,alpha);
      if(inner>0)this.face([p(front,inner,b),p(back,inner,b),p(back,inner,a),p(front,inner,a)],[0,-Math.cos(t),-Math.sin(t)],color,metalness,alpha);
    }
  }
}
interface Camera {
  project:(v:Vec)=>Point;
  direction:Vec;
}
function createCamera(width:number,height:number,flip:boolean):Camera{
  const direction=norm([flip?.59:-.59,.47,.77]),right=norm(cross([0,1,0],direction)),up=norm(cross(direction,right));
  const at:Vec=[-5,14,0];
  const bounds:Vec[]=[];
  for(const x of [-66,56])for(const y of [0,36])for(const z of [-15,15])bounds.push([x,y,z]);
  const xs=bounds.map(v=>dot(sub(v,at),right)),ys=bounds.map(v=>dot(sub(v,at),up));
  const loX=Math.min(...xs),hiX=Math.max(...xs),loY=Math.min(...ys),hiY=Math.max(...ys);
  const scale=Math.min((width-20)/(hiX-loX),(height-100)/(hiY-loY));
  const px=width/2-(loX+hiX)*scale/2,py=(height+14)/2+(loY+hiY)*scale/2;
  return {direction,project:(v:Vec)=>({x:px+dot(sub(v,at),right)*scale,y:py-dot(sub(v,at),up)*scale,depth:dot(v,direction)})};
}
function paint(ctx:CanvasRenderingContext2D,m:Mesh,camera:Camera){
  const faces=m.faces.map(f=>({f,pts:f.v.map(camera.project)}))
    .filter(({f})=>(f.alpha??1)<1||dot(f.n,camera.direction)>0.001)
    .map(q=>({...q,z:q.pts.reduce((s,p)=>s+p.depth,0)/q.pts.length})).sort((a,b)=>a.z-b.z);
  for(const {f,pts} of faces){
    const lambert=.43+.57*Math.max(0,dot(f.n,light))+.12*Math.max(0,dot(f.n,norm([.7,.2,-.6])));
    const reflection=Math.pow(Math.max(0,dot(f.n,norm(add(light,camera.direction)))),19)*(f.metal??0)*118;
    const color=f.color.map(c=>Math.round(clamp(c*lambert+reflection,0,255)));
    ctx.fillStyle=`rgba(${color.join(',')},${f.alpha??1})`;
    ctx.beginPath();ctx.moveTo(pts[0].x,pts[0].y);pts.slice(1).forEach(p=>ctx.lineTo(p.x,p.y));ctx.closePath();ctx.fill();
    if(f.alpha===1){ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.32;ctx.stroke();}
  }
}

interface Props{
  angle:number;incident:number;showAxes:boolean;flipped:boolean;
  onAngle:(value:number)=>void;
}
interface Dial {
  c:Point;y:Point;z:Point;
}
export const PolarizationBench:React.FC<Props>=({angle,incident,showAxes,flipped,onAngle})=>{
  const holder=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null);
  const dial=useRef<Dial|null>(null),drag=useRef<number|null>(null);
  const changeAngle=useRef(onAngle);
  useEffect(()=>{changeAngle.current=onAngle;},[onAngle]);
  useEffect(()=>{
    const elem=canvas.current,wrap=holder.current;
    if(!elem||!wrap)return;const ctx=elem.getContext('2d');if(!ctx)return;
    const draw=()=>{
      const width=Math.floor(wrap.clientWidth),height=Math.max(340,Math.floor(wrap.clientHeight));
      if(width<1)return;
      const dpr=Math.min(window.devicePixelRatio||1,2);
      elem.width=Math.round(width*dpr);elem.height=Math.round(height*dpr);
      elem.style.width=`${width}px`;elem.style.height=`${height}px`;ctx.setTransform(dpr,0,0,dpr,0,0);
      const bg=ctx.createRadialGradient(width*.53,height*.44,0,width*.53,height*.44,Math.max(width,height)*.72);
      bg.addColorStop(0,'#2A414D');bg.addColorStop(.65,'#172B35');bg.addColorStop(1,'#11212A');
      ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);
      const camera=createCamera(width,height,flipped),p=camera.project,mesh=new Mesh();
      const result=computePolarization(incident,angle);
      const poly=(pts:Vec[],color:string)=>{
        const xy=pts.map(p);ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(xy[0].x,xy[0].y);xy.slice(1).forEach(v=>ctx.lineTo(v.x,v.y));ctx.closePath();ctx.fill();
      };
      const line=(a:Vec,b:Vec,color:string,size:number,glow=0)=>{
        const v=p(a),w=p(b);ctx.save();ctx.strokeStyle=color;ctx.lineWidth=size;ctx.lineCap='round';
        if(glow){ctx.shadowColor=color;ctx.shadowBlur=glow;}
        ctx.beginPath();ctx.moveTo(v.x,v.y);ctx.lineTo(w.x,w.y);ctx.stroke();ctx.restore();
      };
      const circle=(x:number,y:number,z:number,r:number,color:string)=>{
        const verts:Vec[]=[];
        for(let i=0;i<60;i++){const t=i*Math.PI/30;verts.push([x,y+Math.cos(t)*r,z+Math.sin(t)*r]);}
        poly(verts,color);
      };
      // Optical breadboard, actual three-dimensional perforated plate and track.
      poly([[-66,.02,-15],[56,.02,-15],[56,.02,15],[-66,.02,15]],'#314652');
      for(let x=-63;x<=53;x+=4)for(let z=-13;z<=13;z+=4){
        const spot=p([x,.03,z]);
        ctx.fillStyle='#14242C';ctx.beginPath();ctx.ellipse(spot.x,spot.y,width<420?.64:1.35,width<420?.42:.75,0,0,2*Math.PI);ctx.fill();
      }
      for(let lo=-64;lo<54;lo+=8){
        const hi=Math.min(54,lo+8),mid=(lo+hi)/2,len=hi-lo;
        mesh.box([mid,.55,0],[len,1.1,13],dark);
        mesh.box([mid,1.16,-5],[len,1.1,2.2],metal,.8);
        mesh.box([mid,1.16,5],[len,1.1,2.2],metal,.8);
      }
      const seat=(x:number,top:number)=>{
        mesh.box([x,2,0],[8,2.25,12],dark,.4);
        mesh.box([x,3,0],[7,.6,10],metal,.8);
        mesh.rod(x,0,3,top,.96,aluminium);
        mesh.rod(x,0,4,6,1.45,body);
        mesh.box([x,4.5,2.45],[2.4,2,4.4],dark,.3);
      };
      seat(SRC-5,H-5);seat(P,H-R-1.6);seat(A,H-R-1.6);seat(SCREEN,H-14);
      // A white lamp in a collimator tube: radial solid meshes, machined lip.
      mesh.ring(SRC-5,0,4.8,10,body,.55);
      mesh.ring(SRC-1,2.6,4.9,2,dark,.75);
      mesh.ring(SRC,2.9,4.8,.7,aluminium,.7);
      mesh.ring(SRC-.2,0,2.9,.5,[230,236,228],.15);
      mesh.box([SRC-6,H-4.8,0],[8,2,7],dark,.35);
      // Two real annular filter holders with thin semitransparent films.
      for(const x of [P,A]){
        mesh.ring(x,R,R+1.8,2.3,dark,.6);
        mesh.ring(x-.95,R+.11,R+1.62,.45,metal,.8);
        mesh.ring(x+.95,R+.11,R+1.62,.45,metal,.8);
        mesh.ring(x,0,R,.25,[74,123,145],.25,.33);
      }
      // Analyzer's index knob follows rotation in the yz plane.
      const radians=angle*Math.PI/180;
      mesh.box([A,H+(R+2)*Math.cos(radians),(R+2)*Math.sin(radians)],[2.7,2.8,2.8],[184,162,105],.65);
      // Ground glass screen. Two sides remain readable when flipping the view.
      mesh.box([SCREEN+.35,H,0],[.8,26.7,19.1],opal,.1);
      for(const z of [-9.85,9.85])mesh.box([SCREEN+.5,H,z],[1.2,27.8,.9],dark,.5);
      for(const y of [H-13.75,H+13.75])mesh.box([SCREEN+.5,y,0],[1.2,.8,20.3],dark,.5);
      paint(ctx,mesh,camera);
      // Readable physical axis markings engraved on filter faces. The arrow is
      // bidirectional; a linear-polarizer axis has no arrow polarity.
      const faceOffset=camera.direction[0]<0?-1.2:1.2;
      const discAxis=(x:number,deg:number,color:string)=>{
        const a=deg*Math.PI/180,v=(r:number):Vec=>[x+faceOffset,H+r*Math.cos(a),r*Math.sin(a)];
        line(v(-8.5),v(8.5),color,2.05,0);
        for(let t=0;t<360;t+=30){const k=t*Math.PI/180;
          line([x+faceOffset,H+9.2*Math.cos(k),9.2*Math.sin(k)],[x+faceOffset,H+10.35*Math.cos(k),10.35*Math.sin(k)],'#BED1D5',.78);
        }
      };
      discAxis(P,0,'#9BE4F0');discAxis(A,angle,'#FCD38B');
      // Beam stays collimated along the same physical x axis; only intensity
      // changes. Display gamma is intentionally separate from the measured I.
      const beam=(x1:number,x2:number,power:number)=>{
        if(power<=0)return;
        const visible=Math.pow(power/100,.46);
        line([x1,H,0],[x2,H,0],`rgba(245,251,246,${.03+.81*visible})`,width<420?.9+visible*2.4:1.3+visible*4.5,7*visible);
        // An enveloping transparent projected cylinder demonstrates beam width.
        const r=1.6;
        for(let i=0;i<12;i++){
          const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
          poly([[x1,H+r*Math.cos(a),r*Math.sin(a)],[x2,H+r*Math.cos(a),r*Math.sin(a)],[x2,H+r*Math.cos(b),r*Math.sin(b)],[x1,H+r*Math.cos(b),r*Math.sin(b)]],`rgba(229,250,235,${.029*visible})`);
        }
      };
      if(showAxes) {
        beam(SRC,P,result.incident);beam(P,A,result.afterPolarizer);beam(A,SCREEN,result.afterAnalyzer);
      }
      // Luminous aperture and real transmitted spot on screen. At crossed
      // polarizers, there is no outgoing light and the screen stays dark.
      const lampFace=SRC+(camera.direction[0]<0?-10.05:.28);
      // Keep rear lamp casing opaque: illuminated front aperture only on near face.
      if(camera.direction[0]>0)circle(lampFace,H,0,2.5,`rgba(255,255,242,${.30+.7*Math.sqrt(incident/100)})`);
      const screenFace=SCREEN+(camera.direction[0]<0?-.10:1.0);
      const strength=result.afterAnalyzer/50;
      if(strength>0) {
        const value=clamp(Math.pow(strength,.48),0,1);
        circle(screenFace,H,0,4.9,`rgba(255,255,236,${.13*value})`);
        circle(screenFace,H,0,3.5,`rgba(255,255,240,${.45*value})`);
        circle(screenFace,H,0,2.6,`rgba(255,255,250,${.87*value})`);
      }
      const ctr=p([A+faceOffset,H,0]),y=p([A+faceOffset,H+1,0]),z=p([A+faceOffset,H,1]);
      dial.current={c:ctr,y,z};
      // Label the actual apparatus with projected coordinates, not floating cards.
      ctx.font=`600 ${width<420?9.5:11}px system-ui,sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';
      for(const [x,label] of [[SRC-5,'Источник'],[P,'П'],[A,'А'],[SCREEN,'Экран']] as const){
        const pt=p([x,1.5,9]);ctx.fillStyle='#D4E2E5';ctx.fillText(label,pt.x,pt.y+7);
      }
      // Instrument readouts. All intensities use the same units.
      const label=(key:string,val:string,x:number,c:string)=>{
        ctx.textAlign='left';ctx.textBaseline='top';ctx.fillStyle='#91AEB9';ctx.font='600 10px system-ui,sans-serif';ctx.fillText(key,x,13);
        ctx.fillStyle=c;ctx.font=`700 ${width<420?12:15}px ui-monospace,Consolas,monospace`;ctx.fillText(val,x,28);
      };
      label('I₀ • ДО П',result.incident.toFixed(1),14,'#E6F4F0');
      label('I₁ • ПОСЛЕ П',result.afterPolarizer.toFixed(1),width*.34,'#9EE7EB');
      label('I₂ • ПОСЛЕ А',result.afterAnalyzer.toFixed(1),width*.69,'#F6D596');
      ctx.font='700 12px system-ui,sans-serif';ctx.fillStyle=result.afterAnalyzer===0?'#F4D09A':'#E1ECE9';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(result.afterAnalyzer===0?'Скрещённые оси — экран тёмный':`Поверните анализатор  •  θ = ${angle}°`,width/2,height-20,width-16);
    };
    draw();const ro=new ResizeObserver(draw);ro.observe(wrap);return()=>ro.disconnect();
  },[angle,incident,showAxes,flipped]);

  const toAngle=(event:React.PointerEvent<HTMLCanvasElement>,start=false)=>{
    const d=dial.current;if(!d)return false;
    const box=event.currentTarget.getBoundingClientRect(),dx=event.clientX-box.left-d.c.x,dy=event.clientY-box.top-d.c.y;
    const ay=d.y.x-d.c.x,az=d.z.x-d.c.x,by=d.y.y-d.c.y,bz=d.z.y-d.c.y,det=ay*bz-az*by;
    if(Math.abs(det)<1e-8)return false;
    const Y=(dx*bz-dy*az)/det,Z=(dy*ay-dx*by)/det;
    if(start&&(Math.hypot(Y,Z)>R+5||Math.hypot(Y,Z)<1.5))return false;
    const degrees=((Math.atan2(Z,Y)*180/Math.PI)%180+180)%180;
    changeAngle.current(Math.round(degrees));
    return true;
  };
  const finishDrag=(event:React.PointerEvent<HTMLCanvasElement>)=>{
    if(drag.current!==event.pointerId)return;
    drag.current=null;
    if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
  };
  return <div ref={holder} className="relative min-h-[340px] w-full flex-1 select-none overflow-hidden bg-slate-900 lg:min-h-[430px]">
    <canvas ref={canvas} className="block h-full w-full cursor-grab touch-none active:cursor-grabbing" role="img" aria-label="Трёхмерная оптическая скамья. Лампа, поляризатор П, поворотный анализатор А и экран. Перетаскивание оси анализатора меняет угол."
      onPointerDown={e=>{if(e.button!==0||!e.isPrimary||drag.current!==null||!toAngle(e,true))return;drag.current=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);}}
      onPointerMove={e=>{if(drag.current===e.pointerId)toAngle(e);}}
      onPointerUp={finishDrag} onPointerCancel={finishDrag} onLostPointerCapture={finishDrag}/>
  </div>;
};
