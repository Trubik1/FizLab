import { buildField,TANK_WIDTH,TANK_HEIGHT,WALL_X,type Point,type WaveParams,type FieldGrid } from './wavePhysics.ts';

export interface Layout {width:number;height:number;x:number;y:number;w:number;h:number;portrait:boolean;scale:number}
export function basinLayout(width:number,height:number,portrait:boolean):Layout{
  // Preserve exactly the physical tank's 240:140 aspect ratio in both views.
  const worldW=portrait?TANK_HEIGHT:TANK_WIDTH,worldH=portrait?TANK_WIDTH:TANK_HEIGHT;
  const scale=Math.min((width-48)/worldW,(height-47)/worldH);
  const w=worldW*scale,h=worldH*scale;
  return {width,height,x:(width-w)/2,y:(height-h)/2,w,h,portrait,scale};
}
export function worldToScreen(l:Layout,p:Point):Point{
  return l.portrait?{x:l.x+p.y*l.scale,y:l.y+p.x*l.scale}:{x:l.x+p.x*l.scale,y:l.y+p.y*l.scale};
}
export function screenToWorld(l:Layout,p:Point):Point{
  return l.portrait?{x:(p.y-l.y)/l.scale,y:(p.x-l.x)/l.scale}:{x:(p.x-l.x)/l.scale,y:(p.y-l.y)/l.scale};
}
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
/** A captured pointer may leave the tank; keep the exact probe within water. */
export function screenToProbe(l:Layout,p:Point):Point{
  const world=screenToWorld(l,p);
  return {x:Math.round(clamp(world.x,0,TANK_WIDTH)*10)/10,y:Math.round(clamp(world.y,0,TANK_HEIGHT)*10)/10};
}

const pack=(r:number,g:number,b:number)=>255<<24|clamp(Math.round(b),0,255)<<16|clamp(Math.round(g),0,255)<<8|clamp(Math.round(r),0,255);
const blend=(p:number,r:number,g:number,b:number,a:number):number=>
  pack((p&255)*(1-a)+r*a,((p>>>8)&255)*(1-a)+g*a,((p>>>16)&255)*(1-a)+b*a);
let cachedPalettes:{plain:Uint32Array;nodes:Uint32Array}|null=null;
function waterPalettes(){
  if(cachedPalettes)return cachedPalettes;
  // Quantized shading lookup table. This is evaluated only on opening the
  // wave stand. Animation uses one color lookup per pixel; no trig, roots
  // or per-pixel allocation on low-end phones. 256 height levels retain
  // narrow caustic crests, 64 levels for slope and local amplitude.
  const plain=new Uint32Array(64*256*64),nodes=new Uint32Array(plain.length);
  for(let env=0;env<64;env++){
    const q=Math.min(255,env*4+1.5),vis=Math.sqrt(q/255);
    for(let z=0;z<256;z++){
      const h=z/127.5-1,crest=Math.max(0,(h-.75)/.25)**2.8,trough=Math.max(0,-h),lift=.5+.5*h;
      const level=q>15?h*255/q:0;
      const localCrest=clamp((level-.80)/.20,0,1),localTrough=clamp((-level-.88)/.12,0,1);
      const bright=.18*localCrest*vis+.54*localCrest**3*vis,dark=.48*localTrough*localTrough*vis;
      for(let sl=0;sl<64;sl++){
        const diffuse=.34*(sl/31.5-1);
        let color=pack(11+17*lift+12*diffuse+44*crest-4*trough,47+53*lift+24*diffuse+46*crest-8*trough,67+58*lift+29*diffuse+42*crest-9*trough);
        if(bright>0)color=blend(color,155,230,236,bright);
        else if(dark>0)color=blend(color,7,30,44,dark);
        const i=(env<<14)+(z<<6)+sl;plain[i]=color;
        nodes[i]=q<18?blend(color,255,190,75,.22+.68*(18-q)/18):q>251?blend(color,137,255,222,.38*(q-251)/4):color;
      }
    }
  }
  cachedPalettes={plain,nodes};
  return cachedPalettes;
}
/** Full-detail desktop raster, and less expensive initial mobile raster. The
 * adaptive tier is independent of the exact analytic measurement model. */
export function surfaceResolution(params: WaveParams, layout: Layout, dpr: number, preview: boolean, tier=0){
  const long=layout.portrait?layout.h:layout.w;
  const cap=params.mode==='slit'?(preview?280:680):(preview?420:1000);
  const preferred=layout.portrait?Math.min(cap,460):cap;
  const width=Math.max(132,Math.min(preferred,Math.round(long*dpr)));
  const scale=[1,.72,.52,.36,.25][Math.max(0,Math.min(4,tier))];
  const adjusted=Math.max(132,Math.round(width*scale));
  // Do not sample finer measurements from the bitmap. Keep enough samples
  // to distinguish the shortest simulated wavelength in the preview.
  return Math.max(adjusted,Math.ceil(TANK_WIDTH/params.wavelength*4));
}
/** Hysteresis: sustained slow frames reduce raster size; only sustained
 * headroom restores size, rather than continuously rebuilding the field. */
export function nextSurfaceTier(tier:number,frames:number,elapsedMs:number,renderMs:number){
  const cadence=elapsedMs/frames,work=renderMs/frames;
  if(frames>=8&&(cadence>36||work>24))return Math.min(4,tier+1);
  if(frames>=90&&cadence<20&&work<9)return Math.max(0,tier-1);
  return tier;
}
/** Cache the actual scalar field until wave parameters or adaptive resolution change. */
export class Surface {
  private image:ImageData;
  private pixels:Uint32Array;
  private grid:FieldGrid;
  private bitmap:HTMLCanvasElement;
  private context:CanvasRenderingContext2D;
  private palettes=waterPalettes();
  constructor(params:WaveParams,layout:Layout,dpr:number,preview:boolean,tier=0){
    const width=surfaceResolution(params,layout,dpr,preview,tier),height=Math.round(width*TANK_HEIGHT/TANK_WIDTH);
    this.grid=buildField(params,width,height);
    this.bitmap=document.createElement('canvas');this.bitmap.width=width;this.bitmap.height=height;
    this.context=this.bitmap.getContext('2d',{alpha:false})!;
    this.image=this.context.createImageData(width,height);this.pixels=new Uint32Array(this.image.data.buffer);
  }
  draw(ctx:CanvasRenderingContext2D,l:Layout,phase:number,overlay:boolean){
    const {real,imag,slopeReal,slopeImag,envelope,amplitudeScale}=this.grid;
    const c=Math.cos(phase),s=Math.sin(phase),factor=127.5/amplitudeScale;
    const palette=overlay?this.palettes.nodes:this.palettes.plain;
    for(let i=0;i<real.length;i++){
      const z=clamp(((real[i]*c+imag[i]*s)*factor+128)|0,0,255);
      const sl=clamp(((slopeReal[i]*c+slopeImag[i]*s)*31.5+32)|0,0,63);
      this.pixels[i]=palette[((envelope[i]>>2)<<14)+(z<<6)+sl];
    }
    this.context.putImageData(this.image,0,0);
    ctx.save();ctx.translate(l.x,l.y);
    if(l.portrait){
      // Rotate the physical coordinate axes (x goes downward, y rightward).
      ctx.transform(0,1,1,0,0,0);ctx.drawImage(this.bitmap,0,0,l.h,l.w);
    }else ctx.drawImage(this.bitmap,0,0,l.w,l.h);
    ctx.restore();
  }
}
function grad(ctx:CanvasRenderingContext2D,x:number,y:number,x2:number,y2:number,stops:[number,string][]){
  const g=ctx.createLinearGradient(x,y,x2,y2);for(const [p,c] of stops)g.addColorStop(p,c);return g;
}
function rect(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number,fill:string|CanvasGradient,stroke?:string){
  ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
}
function screw(ctx:CanvasRenderingContext2D,x:number,y:number){
  ctx.beginPath();ctx.arc(x,y,3.8,0,2*Math.PI);ctx.fillStyle='#a8bdc6';ctx.fill();ctx.strokeStyle='#253d48';ctx.lineWidth=1;ctx.stroke();
  ctx.beginPath();ctx.moveTo(x-2,y+1);ctx.lineTo(x+2,y-1);ctx.stroke();
}
export function tankFrame(ctx:CanvasRenderingContext2D,l:Layout){
  ctx.fillStyle=grad(ctx,0,0,0,l.height,[[0,'#1c3440'],[.65,'#102632'],[1,'#0c1c26']]);ctx.fillRect(0,0,l.width,l.height);
  ctx.save();
  ctx.shadowBlur=14;ctx.shadowOffsetY=6;ctx.shadowColor='rgba(0,0,0,.47)';
  rect(ctx,l.x-15,l.y-15,l.w+30,l.h+30,9,grad(ctx,l.x,l.y,l.x,l.y+l.h,[[0,'#9bafb9'],[.14,'#5b7583'],[1,'#324f60']]),'#93aeb9');
  ctx.restore();
  rect(ctx,l.x-10,l.y-10,l.w+20,l.h+20,5,grad(ctx,l.x-10,l.y,l.x+l.w+10,l.y+l.h,[[0,'#6e8998'],[.3,'#334d5d'],[1,'#223b49']]),'#adbac0');
  rect(ctx,l.x-4,l.y-4,l.w+8,l.h+8,2,'#172c34','#bdd2d8');
  for(const x of [l.x-9,l.x+l.w+9])for(const y of [l.y-9,l.y+l.h+9])screw(ctx,x,y);
}
function tickLabels(ctx:CanvasRenderingContext2D,l:Layout){
  ctx.save();
  ctx.strokeStyle='#bfdae0';ctx.fillStyle='#d9e8ed';ctx.font='600 9px ui-monospace,Consolas,monospace';ctx.lineWidth=.8;
  const axis=l.portrait?TANK_HEIGHT:TANK_WIDTH;
  const step=l.portrait?20:30;
  for(let v=0;v<=axis;v+=step){
    const x=l.x+v*l.scale;
    ctx.beginPath();ctx.moveTo(x,l.y+l.h+3);ctx.lineTo(x,l.y+l.h+7);ctx.stroke();
    if(v>0&&v<axis&&(!l.portrait||v%40===0)){
      ctx.textAlign='center';ctx.fillText(String(v),x,l.y+l.h+17);
    }
  }
  ctx.textAlign='right';ctx.fillText('см',l.x+l.w,l.y+l.h+17);
  ctx.restore();
}
export function drawWall(ctx:CanvasRenderingContext2D,l:Layout,opening:number){
  const left=0,right=TANK_HEIGHT,m=TANK_HEIGHT/2;
  for(const [a,b] of [[left,m-opening/2],[m+opening/2,right]]){
    const p=worldToScreen(l,{x:WALL_X-1.6,y:a}),q=worldToScreen(l,{x:WALL_X+1.6,y:b});
    const x=Math.min(p.x,q.x),y=Math.min(p.y,q.y),w=Math.abs(p.x-q.x),h=Math.abs(p.y-q.y);
    rect(ctx,x,y,w,h,1,grad(ctx,x,y,x+w,y+h,[[0,'#a5bac1'],[.25,'#4e6770'],[1,'#1a333d']]),'#9eb6be');
  }
  // Calibrated slit bracket; placed on the source-facing side.
  const a=worldToScreen(l,{x:WALL_X-5,y:m-opening/2}),b=worldToScreen(l,{x:WALL_X-5,y:m+opening/2});
  ctx.save();ctx.strokeStyle='#ffcd87';ctx.fillStyle='#fff0d6';ctx.lineWidth=1.2;
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
  ctx.font='700 10px system-ui,sans-serif';ctx.textAlign='center';
  if(l.portrait)ctx.fillText(`щель ${opening} см`,(a.x+b.x)/2,a.y-7);
  else {ctx.translate(a.x-6,(a.y+b.y)/2);ctx.rotate(-Math.PI/2);ctx.fillText(`${opening} см`,0,0);}
  ctx.restore();
}
export function drawSource(ctx:CanvasRenderingContext2D,l:Layout,p:Point,index:number,phase:number,active:boolean){
  const q=worldToScreen(l,p),r=clamp(l.scale*3.1,8,12),accent=index===0?'#ffd18a':'#a3ecd6';
  ctx.save();
  // Small paddle touching the water, with a clear responsive hit target.
  ctx.fillStyle='rgba(5,19,25,.45)';ctx.beginPath();ctx.ellipse(q.x+2,q.y+3,r+3,r+1,0,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle=accent;ctx.lineWidth=active?2.7:1.55;ctx.beginPath();ctx.arc(q.x,q.y,r+2.7+Math.sin(phase)*.7,0,Math.PI*2);ctx.stroke();
  const g=ctx.createRadialGradient(q.x-r*.36,q.y-r*.42,.4,q.x,q.y,r);
  g.addColorStop(0,'#d7e3e7');g.addColorStop(.33,'#89a5b0');g.addColorStop(1,'#2c4858');
  ctx.fillStyle=g;ctx.strokeStyle='#182f3a';ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(q.x,q.y,r,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.fillStyle='#213c49';ctx.beginPath();ctx.arc(q.x,q.y,r*.48,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=accent;ctx.beginPath();ctx.arc(q.x,q.y,2.7,0,Math.PI*2);ctx.fill();
  const label=index===0?'S₁':'S₂';
  const lx=clamp(q.x+r+9,l.x+13,l.x+l.w-27),ly=clamp(q.y-r-7,l.y+11,l.y+l.h-8);
  rect(ctx,lx-3,ly-10,23,15,3,'rgba(9,27,37,.86)');
  ctx.fillStyle=accent;ctx.font='700 11px system-ui,sans-serif';ctx.textAlign='left';ctx.fillText(label,lx,ly+1);
  ctx.restore();
}
export function tankOutline(ctx:CanvasRenderingContext2D,l:Layout,labels=true){
  ctx.save();ctx.strokeStyle='rgba(188,220,224,.65)';ctx.lineWidth=1.1;ctx.strokeRect(l.x+.4,l.y+.4,l.w-.8,l.h-.8);ctx.restore();if(labels)tickLabels(ctx,l);
}
