import React, { useEffect, useRef } from 'react';
import { type CircuitMetrics, type CircuitParams } from '../../physics/circuits';
import { useSwitchTapGesture } from '../electrical/useSwitchTapGesture';
import { labAudio } from '../../utils/sound';
import { drawCircuit3D, type CircuitCache } from '../electrical/scene3d';
import { bench, casing, digitalMeter, fastener, groundedShadow, knife, path, roundBox, shade, terminal, text, wire, type Point } from '../electrical/bench';

interface CircuitsCanvasProps {
  params: CircuitParams;
  metrics: CircuitMetrics;
  showVectors: boolean;
  spatial: boolean;
  hideSourceLabels?: boolean;
  onToggleSwitch: () => void;
  interactionKey: string;
}

export const CircuitsCanvas: React.FC<CircuitsCanvasProps> = (props) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const state = useRef(props);
  useEffect(()=>{state.current=props;},[props]);
  const switchPos = useRef({ x: 0, y: 0, half:20 });
  const hit3D=useRef<{x:number;y:number;radius:number}|null>(null);
  const phase = useRef(0);
  const gesture=useSwitchTapGesture(props.interactionKey);
  const onSwitch=(e:React.PointerEvent<HTMLCanvasElement>)=>{
    const rect=e.currentTarget.getBoundingClientRect();
    const x=e.clientX-rect.left,y=e.clientY-rect.top,hit=hit3D.current;
    return props.spatial ? !!hit&&Math.hypot(x-hit.x,y-hit.y)<hit.radius
      : Math.abs(x-switchPos.current.x)<switchPos.current.half+15 && y-switchPos.current.y>-34 && y-switchPos.current.y<23;
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 1, height = 1;
    const resize = () => {
      width = Math.max(1, Math.floor(container.clientWidth));
      height = Math.max(1, Math.floor(container.clientHeight));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = width + 'px';
      canvas.style.height = height + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    let raf = 0, last = performance.now();
    let cached3D:CircuitCache|null=null;

    const draw = (now: number) => {
      const { params: p, metrics: m, hideSourceLabels, showVectors, spatial } = state.current;
      const dt = Math.min(.033, (now - last) / 1000); last = now;
      if (p.isClosed && m.currentA > 0) phase.current = (phase.current + dt * Math.min(1.5, .18 + m.currentA * .13)) % 1;
      if(spatial){
        cached3D=drawCircuit3D(ctx,width,height,p,m,Boolean(hideSourceLabels),phase.current,showVectors,cached3D);
        hit3D.current=cached3D.hit;raf=requestAnimationFrame(draw);return;
      }
      hit3D.current=null;
      bench(ctx,width,height,height*.69);
      // Front view of a mounted teaching circuit. Meter branches remain exact;
      // the source's translucent insert exposes the ideal emf and series r.
      const boardW=Math.max(1,Math.min(width-14,660)), bx=(width-boardW)/2;
      const by=29, bh=height-by-17;
      const wide=Math.min(1,Math.max(0,(boardW-270)/320));
      groundedShadow(ctx,width/2,height-12,boardW*.52,13,.3);
      roundBox(ctx,bx+1,by+4,boardW,bh,8,'#a0b1b6');
      roundBox(ctx,bx,by,boardW,bh,8,shade(ctx,bx,by,bx+boardW,by+bh,[[0,'#f8fbfc'],[.55,'#e9eff1'],[1,'#dce6e8']]),'#9eb0b7',1.1);
      for(const xx of [bx+9,bx+boardW-9])for(const yy of [by+9,by+bh-9])fastener(ctx,xx,yy,2.8);

      const left=bx+boardW*.34,right=bx+boardW*(.85+.015*wide);
      const top=by+40,bottom=by+bh-49,mid=(top+bottom)/2;
      const voltX=bx+boardW*.115,ammX=(left+right)/2+8;
      const swX=(left+right)/2, swHalf=20+12*wide;
      const tapTop=mid-61,tapBottom=mid+61;
      switchPos.current={x:swX,y:bottom,half:swHalf};
      const cable=m.isShortCircuit?'#ad4946':'#536675';
      const route:Point[]=[[left,tapTop],[left,top],[right,top],[right,bottom],[swX+swHalf,bottom]];
      wire(ctx,route,cable,3.8);
      wire(ctx,[[swX-swHalf,bottom],[left,bottom],[left,tapBottom]],cable,3.8);
      // Voltmeter across both real source terminals. Its thin independent leads
      // never pass through the load resistor or the knife switch.
      wire(ctx,[[left,tapTop],[voltX,tapTop],[voltX,tapBottom],[left,tapBottom]],'#83959c',2.3);
      // Source power connections, nodes on the outside of its explanatory cutaway.
      for(const yy of [tapTop,tapBottom])terminal(ctx,left,yy,4.3,'#beccd0');

      if(showVectors&&p.isClosed&&m.currentA>0){
        const w=right-left,h=bottom-top,perimeter=2*(w+h);
        for(let n=0;n<15;n++){
          const d=((n/15+phase.current)%1)*perimeter;
          const [x,y]=d<w?[left+d,top]:d<w+h?[right,top+d-w]:d<2*w+h?[right-(d-w-h),bottom]:[left,bottom-(d-2*w-h)];
          // The hidden path within solid devices is intentionally not drawn.
          if((Math.abs(x-left)<1&&Math.abs(y-mid)<63)||(Math.abs(x-right)<1&&Math.abs(y-mid)<44+13*wide)||(Math.abs(y-bottom)<1&&Math.abs(x-swX)<swHalf+15)||(Math.abs(y-top)<1&&Math.abs(x-ammX)<38+10*wide))continue;
          ctx.beginPath();ctx.arc(x,y,3.4,0,Math.PI*2);ctx.fillStyle=m.isShortCircuit?'#d94c47':'#076a93';ctx.fill();
          ctx.beginPath();ctx.arc(x-.65,y-.65,1,0,Math.PI*2);ctx.fillStyle='#d9edf2';ctx.fill();
        }
      }

      const sourceW=67+27*wide,sourceH=110,sx=left-22,sy=mid-sourceH/2;
      casing(ctx,sx,sy,sourceW,sourceH);
      // Light inset combines a realistic source housing with its textbook model.
      text(ctx,'ИСТОЧНИК',sx+sourceW/2,sy+12,{size:8.5,color:'#e1ebef',weight:700,maxWidth:sourceW-8});
      roundBox(ctx,sx+5,sy+17,sourceW-10,sourceH-24,3,'#eef4f4','#78949c',.8);
      wire(ctx,[[left,tapTop],[left,sy+22]],cable,3);
      wire(ctx,[[left,sy+49],[left,mid+2]],cable,2.3);
      wire(ctx,[[left,mid+19],[left,tapBottom]],cable,2.3);
      roundBox(ctx,left-7,sy+25,14,24,1.5,shade(ctx,left-7,sy+25,left+7,sy+45,[[0,'#d6b88b'],[.55,'#f2e2c3'],[1,'#a68c6b']]),'#77654b');
      path(ctx,[[left-13,mid+2],[left+13,mid+2]],'#b94c41',2.8);
      path(ctx,[[left-8,mid+19],[left+8,mid+19]],'#293f48',3.8);
      text(ctx,hideSourceLabels?'r = ?':`r=${p.internalResistanceOhm} Ω`,left+11,sy+42,{align:'left',size:10,maxWidth:sourceW-34});
      text(ctx,hideSourceLabels?'ℰ = ?':`ℰ=${p.emfV} В`,left+14,mid+13,{align:'left',size:10,maxWidth:sourceW-35});
      text(ctx,'+',left-11,mid-4,{color:'#b93d35',size:12});
      text(ctx,'−',left-10,mid+30,{color:'#536675',size:12});
      terminal(ctx,left,tapTop,4.5,'#bd6258');terminal(ctx,left,tapBottom,4.5,'#718a98');

      digitalMeter(ctx,voltX,mid,57+27*wide,48,'V',m.terminalVoltageV.toFixed(3),'В','v','#8fb9ab');
      digitalMeter(ctx,ammX,top,74+28*wide,48,'A',m.currentA.toFixed(3),'А','h','#92b8ce');

      // Wire-wound rheostat: ceramic cylinder, copper turns, moving contact.
      const rw=38+16*wide, rh=86+22*wide, rx=right-rw/2, ry=mid-rh/2;
      casing(ctx,rx,ry,rw,rh,true);
      terminal(ctx,right,ry,4.4,'#bdab85');terminal(ctx,right,ry+rh,4.4,'#bdab85');
      if(m.isShortCircuit){
        roundBox(ctx,right-6,ry+7,12,rh-14,5,'#cfaa6f','#8c744c',1);
        path(ctx,[[right-3,ry+10],[right-3,ry+rh-10]],'#f2d8a1',2.1);
      }else{
        const coilY=ry+12,coilH=rh-24,coilW=20+10*wide, radius=coilW/2;
        roundBox(ctx,right-coilW/2,coilY,coilW,coilH,6,shade(ctx,right-radius,coilY,right+radius,coilY,[[0,'#9aa9aa'],[.28,'#e0e6df'],[.7,'#c4cfc8'],[1,'#97a8a8']]),'#8c9b9a');
        for(let i=0;i<11;i++){
          const yy=coilY+3+i*(coilH-6)/10;
          path(ctx,[[right-radius+1,yy-1],[right+radius-1,yy+1]],'#76563f',2.7);
          path(ctx,[[right-radius+2,yy-1.6],[right+radius-2,yy+.4]],'#ddba82',1);
        }
        const cy=coilY+3+(coilH-6)*Math.min(1,p.loadResistanceOhm/100);
        path(ctx,[[right+radius+3,coilY],[right+radius+3,coilY+coilH]],'#506775',2.5);
        roundBox(ctx,right+radius-4,cy-6,13,12,2,shade(ctx,0,cy-6,0,cy+6,[[0,'#8aa0aa'],[1,'#314b58']]),'#314b58',.8);
        path(ctx,[[right+radius-5,cy],[right-1,cy]],'#b1905a',3);
      }
      text(ctx,m.isShortCircuit?'КЗ':'Реостат',rx-7,mid-9,{align:'right',size:10,color:m.isShortCircuit?'#ae3c37':'#354956',maxWidth:70});
      text(ctx,`R=${p.loadResistanceOhm.toFixed(1)} Ом`,rx-7,mid+6,{align:'right',size:10,color:m.isShortCircuit?'#a93d36':'#283e4b',maxWidth:65+18*wide});

      knife(ctx,swX-swHalf,swX+swHalf,bottom,p.isClosed,true,-21);
      text(ctx,p.isClosed?'Ключ замкнут':'Ключ разомкнут',swX,bottom+29,{size:11,color:p.isClosed?'#276c57':'#a2473d',weight:700});
      text(ctx,'V — на клеммах источника',width/2,18,{size:11,color:'#3b5460',weight:700,maxWidth:width-10});
      raf=requestAnimationFrame(draw);
    };
    raf=requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); observer.disconnect(); };
  }, []);

  return (
    <div ref={containerRef} className="relative h-full min-h-[320px] w-full select-none overflow-hidden">
      <canvas ref={canvasRef} aria-label={props.spatial?'Пространственная цепь с источником, амперметром, вольтметром, реостатом и ключом':'Схема цепи с вольтметром на клеммах источника и амперметром в цепи'}
        onPointerDown={e=>gesture.down(e,onSwitch(e))}
        onPointerMove={gesture.move} onPointerCancel={gesture.cancel} onPointerLeave={gesture.cancel}
        onPointerUp={e=>{if(gesture.up(e,onSwitch(e))){labAudio.playClick();state.current.onToggleSwitch();}}} className="block h-full w-full cursor-pointer touch-pan-y" />
    </div>
  );
};
