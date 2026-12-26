/** Canvas material primitives for the electrical teaching instruments.
 * All measured values, wiring geometry and interactions come from their labs.
 */
export type Point = [number, number];
export const ink = '#263844';

export function shade(ctx: CanvasRenderingContext2D, x: number, y: number, x2: number, y2: number, stops: [number,string][]) {
  const g=ctx.createLinearGradient(x,y,x2,y2);
  stops.forEach(([p,c])=>g.addColorStop(p,c)); return g;
}
export function roundBox(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number,fill:string|CanvasGradient,stroke?:string,width=1) {
  ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
export function poly(ctx:CanvasRenderingContext2D,pts:Point[],fill:string|CanvasGradient,stroke?:string) {
  ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
  ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
}
export function path(ctx:CanvasRenderingContext2D,pts:Point[],stroke:string,width=1) {
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.beginPath();
  pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();ctx.restore();
}
export function bench(ctx:CanvasRenderingContext2D,w:number,h:number,level=h*.72) {
  ctx.fillStyle=shade(ctx,0,0,0,h,[[0,'#e6edf1'],[.48,'#f7f9fa'],[1,'#f4f7f8']]);ctx.fillRect(0,0,w,h);
  ctx.fillStyle=shade(ctx,0,level,0,h,[[0,'#dce5e9'],[.4,'#cdd8dd'],[1,'#b6c5cb']]);ctx.fillRect(0,level,w,h-level);
  path(ctx,[[0,level],[w,level]],'#f8fbfc',1.3);
}
export function groundedShadow(ctx:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,alpha=.24) {
  ctx.save();
  const g=ctx.createRadialGradient(0,0,.05,0,0,1);g.addColorStop(0,`rgba(47,74,88,${alpha})`);g.addColorStop(1,'rgba(47,74,88,0)');
  ctx.translate(x,y);ctx.scale(Math.max(1,rx),Math.max(1,ry));ctx.fillStyle=g;
  ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.fill();ctx.restore();
}
export function text(ctx:CanvasRenderingContext2D,s:string,x:number,y:number,opts:{size?:number,color?:string,weight?:number,align?:CanvasTextAlign,maxWidth?:number,mono?:boolean}={}) {
  const {size=11,color=ink,weight=600,align='center',maxWidth,mono=false}=opts;
  ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='alphabetic';
  ctx.font=`${weight} ${size}px ${mono?'ui-monospace, SFMono-Regular, Consolas, monospace':'system-ui, sans-serif'}`;
  if(maxWidth!==undefined)ctx.fillText(s,x,y,maxWidth);else ctx.fillText(s,x,y);
}
export function fastener(ctx:CanvasRenderingContext2D,x:number,y:number,r=3) {
  const g=ctx.createRadialGradient(x-r*.4,y-r*.5,0,x,y,r);
  g.addColorStop(0,'#f6fbfc');g.addColorStop(.55,'#a9b8bf');g.addColorStop(1,'#627782');
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=g;ctx.fill();ctx.strokeStyle='#657783';ctx.lineWidth=.6;ctx.stroke();
  path(ctx,[[x-r*.47,y+r*.32],[x+r*.47,y-r*.32]],'#546673',.8);
}
export function terminal(ctx:CanvasRenderingContext2D,x:number,y:number,r=4,color='#acb9bf') {
  ctx.fillStyle='#46545c';ctx.beginPath();ctx.arc(x,y,r+1.2,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  fastener(ctx,x,y,Math.max(1.7,r*.55));
}
export function wire(ctx:CanvasRenderingContext2D,pts:Point[],color='#536675',width=4) {
  path(ctx,pts,'rgba(26,49,63,.14)',width+3);
  path(ctx,pts,'#344854',width+1);
  path(ctx,pts,color,width);
  const shift:Point[]=pts.map(([x,y])=>[x-.6,y-.6]);
  path(ctx,shift,'rgba(240,248,251,.28)',Math.max(.7,width*.23));
}
export function casing(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,light=false) {
  roundBox(ctx,x+1.3,y+2.5,w,h,5,'rgba(27,48,59,.22)');
  const g=light?shade(ctx,x,y,x+w,y+h,[[0,'#fdfefe'],[.25,'#dce6e9'],[.7,'#c7d3d8'],[1,'#a2b5be']]):shade(ctx,x,y,x+w,y+h,[[0,'#526873'],[.3,'#374e5b'],[.72,'#293d48'],[1,'#182e39']]);
  roundBox(ctx,x,y,w,h,5,g,light?'#8da1aa':'#253d47',1);
  path(ctx,[[x+5,y+2],[x+w-5,y+2]],light?'rgba(255,255,255,.75)':'rgba(214,232,239,.26)');
}
/** Front-panel meter with a recessed LCD. It also serves as the schematic A/V component. */
export function digitalMeter(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,symbol:string,value:string,unit:string,axis:'h'|'v',accent='#91b6aa') {
  const l=x-w/2,t=y-h/2;
  casing(ctx,l,t,w,h);
  if(axis==='h'){terminal(ctx,l,y,4,accent);terminal(ctx,l+w,y,4,accent);}
  else {terminal(ctx,x,t,4,accent);terminal(ctx,x,t+h,4,accent);}
  fastener(ctx,l+5,t+5,2);fastener(ctx,l+w-5,t+5,2);
  text(ctx,symbol,x,t+12,{color:'#e9f1f4',size:10,weight:700});
  roundBox(ctx,l+6,t+16,w-12,h-23,3,shade(ctx,0,t+16,0,t+h-7,[[0,'#bfd0d0'],[.35,'#e8efed'],[1,'#a8c2c0']]),'#1e3b43',.9);
  text(ctx,value+(unit?' '+unit:''),x,t+h-12,{color:'#183c41',size:w<68?10:13,weight:700,mono:true,maxWidth:w-15});
}
/** A true split circuit contact: open hinges do not bridge to the fixed terminal. */
export function knife(ctx:CanvasRenderingContext2D,x1:number,x2:number,y:number,closed:boolean,backing=true,lift=-17) {
  if(backing)casing(ctx,x1-12,y-15,x2-x1+24,32,true);
  const xEnd=closed?x2:x2-5,yEnd=closed?y:y+lift;
  terminal(ctx,x1,y,4.5,'#bfa477');terminal(ctx,x2,y,4.5,'#bfa477');
  path(ctx,[[x1,y+1.5],[xEnd,yEnd+1.5]],'#5c5037',5.5);
  path(ctx,[[x1,y],[xEnd,yEnd]],'#b39256',4.2);
  path(ctx,[[x1,y-1],[xEnd,yEnd-1]],'#ead2a0',1.3);
  fastener(ctx,x1,y,2.4);
  roundBox(ctx,xEnd-5,yEnd-4.5,10,8,2,shade(ctx,xEnd,yEnd-4,xEnd,yEnd+4,[[0,'#627784'],[1,'#263944']]),'#304752',.7);
}
