/** Canvas material primitives for the thermodynamics bench instruments. */
type Ctx = CanvasRenderingContext2D;

export function gradient(ctx: Ctx, x: number, y: number, x2: number, y2: number, stops: readonly (readonly [number, string])[]) {
  const g = ctx.createLinearGradient(x, y, x2, y2);
  for (const [p, c] of stops) g.addColorStop(p, c);
  return g;
}

export function round(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill?: string | CanvasGradient, stroke?: string, line = 1): void {
  if (w <= 0 || h <= 0) return;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = line; ctx.stroke(); }
}

export function bench(ctx: Ctx, w: number, h: number, floorY = h * .77): void {
  ctx.fillStyle = gradient(ctx, 0, 0, 0, floorY, [[0, '#e9eef3'], [.57, '#f4f8fa'], [1, '#e5edf0']]);
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = gradient(ctx, 0, floorY, 0, h, [[0, '#d1dce2'], [1, '#b9c9d2']]);
  ctx.fillRect(0, floorY, w, h-floorY);
  ctx.fillStyle = 'rgba(255,255,255,.88)';
  ctx.fillRect(0, floorY, w, 2);
  ctx.fillStyle = 'rgba(65,85,98,.15)';
  ctx.fillRect(0, floorY+2, w, 2);
}

export function shadow(ctx: Ctx, x: number, y: number, rx: number, ry: number): void {
  ctx.fillStyle = 'rgba(34,54,66,.17)';
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
}

export function metal(ctx: Ctx, x: number, w: number) {
  return gradient(ctx, x, 0, x+w, 0, [[0, '#667987'], [.10, '#a6b7c0'], [.27, '#eef4f5'], [.47, '#bac8cf'], [.75, '#8295a1'], [.92, '#a6b5be'], [1, '#4e606e']]);
}

export function metalBase(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  shadow(ctx, x+w/2, y+h+3, w*.57, 6);
  round(ctx, x, y, w, h, 5, gradient(ctx, 0, y, 0, y+h, [[0,'#687e88'], [.18,'#3b515d'], [.85,'#20323b'], [1,'#182b35']]), '#314853');
  ctx.fillStyle = 'rgba(255,255,255,.20)';
  ctx.fillRect(x+7, y+3, w-14, 1);
}

export function screw(ctx: Ctx, x: number, y: number, r = 3): void {
  ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2);
  ctx.fillStyle = metal(ctx,x-r,2*r); ctx.fill(); ctx.strokeStyle='#687d86'; ctx.lineWidth=.65; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x-r*.55,y-r*.25); ctx.lineTo(x+r*.55,y+r*.25); ctx.strokeStyle='#4c5e69'; ctx.stroke();
}

export function glass(ctx: Ctx, x: number, y: number, w: number, h: number, r=6): void {
  round(ctx,x,y,w,h,r,gradient(ctx,x,0,x+w,0,[[0,'rgba(104,147,167,.23)'],[.06,'rgba(255,255,255,.72)'],[.22,'rgba(235,249,251,.20)'],[.72,'rgba(246,250,251,.10)'],[.94,'rgba(148,184,199,.35)'],[1,'rgba(95,134,148,.15)']]),'#839aa6',1.3);
}

export function glassHighlight(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  round(ctx,x+4,y+5,2.5,h-10,1,'rgba(255,255,255,.80)');
  round(ctx,x+w-7,y+5,3,h-10,1,'rgba(112,155,178,.16)');
}

export function piston(ctx: Ctx, x: number, y: number, w: number, rodTop: number): void {
  const rodX = x+w/2-5;
  if (y > rodTop) round(ctx,rodX,rodTop,10,y-rodTop+3,1.5,metal(ctx,rodX,10),'#708491',.7);
  round(ctx,x,y-16,w,16,2,gradient(ctx,0,y-16,0,y,[[0,'#cdd8de'],[.2,'#f0f5f5'],[.65,'#9aadb6'],[.9,'#526771'],[1,'#283e48']]),'#536c78',1);
  ctx.fillStyle='#394951'; ctx.fillRect(x+1,y-3,w-2,2);
}

export function flange(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  round(ctx,x,y,w,h,3,metal(ctx,x,w),'#6a828e',1);
  ctx.fillStyle='rgba(255,255,255,.62)'; ctx.fillRect(x+3,y+2,w-6,1);
  screw(ctx,x+8,y+h/2,2.6); screw(ctx,x+w-8,y+h/2,2.6);
}

export function readout(ctx: Ctx, x: number, y: number, w: number, title: string, value: string, accent='#67caa7'): void {
  ctx.save();
  round(ctx,x,y+3,w,50,6,'rgba(36,54,62,.13)');
  round(ctx,x,y,w,50,6,gradient(ctx,0,y,0,y+50,[[0,'#405d67'],[.12,'#304953'],[1,'#172c35']]),'#284650');
  ctx.fillStyle='#cad9df'; ctx.font='700 8.3px system-ui, sans-serif'; ctx.textAlign='center';
  ctx.fillText(title,x+w/2,y+13);
  ctx.fillStyle=accent; ctx.beginPath(); ctx.arc(x+w-6,y+6,1.6,0,Math.PI*2); ctx.fill();
  round(ctx,x+6,y+19,w-12,24,2,gradient(ctx,0,y+19,0,y+43,[[0,'#b3c7cc'],[.3,'#d9e6e6'],[1,'#c4d8d7']]),'#172e37',.7);
  ctx.fillStyle='#183440'; ctx.font='700 11px ui-monospace,Consolas,monospace';
  ctx.fillText(value,x+w/2,y+35, w-15);
  ctx.restore();
}

export function cable(ctx: Ctx, x: number, y: number, x2: number, y2: number, color='#607983'): void {
  ctx.save(); ctx.lineWidth=2; ctx.lineCap='round'; ctx.strokeStyle=color;
  ctx.beginPath(); ctx.moveTo(x,y); ctx.bezierCurveTo(x+22,y,x2-22,y2,x2,y2); ctx.stroke(); ctx.restore();
}

// Real XYZ geometry shared by the three thermodynamics instruments. Uses the
// existing offline mesh projector of the photoelectric stand, not an image.
import { MeshScene, View, material as mkMat, type Vec } from './photoelectric/photoelectricScene';
const steel3=mkMat([156,176,185],true), dark3=mkMat([60,81,91]), black3=mkMat([34,53,60]);
const tubeGlass={rgb:[178,220,236] as const,glass:true};
const wire3=mkMat([92,115,128]), copper3=mkMat([178,114,77],true);
export interface Particle3 { x:number; y:number; z:number; }
export function thermoBackground(ctx:Ctx,w:number,h:number):void{
  const bg=gradient(ctx,0,0,0,h,[[0,'#2c4553'],[.56,'#243b48'],[1,'#122832']]);
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  const glow=ctx.createRadialGradient(w*.48,h*.36,2,w*.48,h*.36,Math.max(w,h)*.70);
  glow.addColorStop(0,'rgba(169,201,211,.13)');glow.addColorStop(1,'rgba(4,17,25,.15)');
  ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
}
function platform(s:MeshScene,w:number,d:number,y:number){
  s.box([0,y,0],[w,.15,d],dark3);s.box([0,y+.085,0],[w-.06,.032,d-.06],steel3);
  for(const x of [-w*.40,w*.40])for(const z of [-d*.37,d*.37]){
    s.tube([x,y-.16,z],[x,y-.055,z],.085,black3,14);
    s.tube([x,y+.105,z],[x,y+.119,z],.031,black3,12);
  }
  for(const z of [-d*.27,d*.27])s.box([0,y+.13,z],[w-.15,.05,.11],dark3);
}
function makeController(s:MeshScene,x:number,y:number,z:number,w:number,h:number,d=.36){
  s.box([x,y,z],[w,h,d],dark3);s.box([x,y,z+d/2+.011],[w-.055,h-.055,.02],black3);
  s.box([x,y+h/2,z],[w-.08,.025,d-.045],steel3);
  for(const sign of [-1,1])for(const sy of [-1,1])s.tube([x+sign*(w/2-.075),y+sy*(h/2-.07),z+d/2+.025],[x+sign*(w/2-.075),y+sy*(h/2-.07),z+d/2+.035],.023,steel3,10);
}
function connector(s:MeshScene,x:number,y:number,z:number){
  s.tube([x,y,z],[x,y,z+.12],.06,steel3,14);
  s.tube([x,y,z+.12],[x,y,z+.17],.038,black3,12);
}
export class PistonRig3D {
  private scene:MeshScene;
  private view:View|null=null;
  private viewKey='';
  private readonly cx:number;
  private readonly bottom:number;
  private readonly span:number;
  private readonly rad:number;
  private readonly thermal:boolean;
  constructor(thermal=false){
    this.thermal=thermal;this.cx=thermal?-.10:-.65;this.bottom=thermal?-.77:-1.04;this.span=thermal?1.69:2.08;this.rad=thermal?.58:.57;
    const s=new MeshScene();this.scene=s;
    const {cx,bottom,span,rad}=this, top=bottom+span+.08;
    platform(s,thermal?2.45:3.20,thermal?1.60:1.75,thermal?-1.27:-1.34);
    // Precision base, sealed borosilicate tube and machined cap/guide rails.
    s.tube([cx,bottom-.13,0],[cx,bottom+.025,0],rad+.09,steel3,32);
    s.tube([cx,bottom+.018,0],[cx,top,0],rad,tubeGlass,36,false);
    s.tube([cx,top-.025,0],[cx,top+.07,0],rad+.07,steel3,32);
    s.tube([cx,top+.065,0],[cx,top+.25,0],.13,steel3,24);
    s.tube([cx,top+.25,0],[cx,top+.31,0],.105,black3,20);
    for(const z of [-.40,.40]){
      const x=cx+.43;
      s.tube([x,bottom-.06,z],[x,top+.05,z],.028,steel3,12);
      s.tube([x,bottom-.06,z],[x,bottom+.06,z],.062,black3,12);
      s.tube([x,top-.04,z],[x,top+.07,z],.061,black3,12);
    }
    if(thermal){
      // Solid mounting block and a finned reversible heat exchanger.
      s.box([cx,bottom-.30,0],[1.36,.21,1.27],dark3);
      s.box([cx,bottom-.155,0],[1.25,.085,1.15],steel3);
      makeController(s,.13,-1.13,.64,1.85,.30,.32);
    }else{
      makeController(s,.82,.26,.18,1.13,1.14,.42);
      s.tube([.82,-1.22,.10],[.82,-.33,.10],.09,steel3,18);
      connector(s,cx+.39,bottom+.12,.40);connector(s,cx+.39,bottom+.04,.28);
      s.cable([[cx+.39,bottom+.12,.55],[-.03,bottom+.11,.72],[.42,-.57,.58],[.82,-.32,.39]],wire3,.026);
      s.cable([[cx+.39,bottom+.04,.44],[.03,bottom+.02,.55],[.59,-.60,.47],[.97,-.32,.39]],copper3,.023);
    }
  }
  render(ctx:Ctx,w:number,h:number,opts:{volumeL:number;maxVolumeL:number;pressureKpa:number;temperatureK:number;particles:Particle3[];showLabels:boolean;heat?:'in'|'out'|'none'}){
    const small=w<330;
    const scale=Math.min((w-(small?14:22))/(this.thermal?3.02:3.85),(h-(this.thermal?24:16))/(this.thermal?3.38:3.87));
    const key=`${w}|${h}`;
    if(!this.view||key!==this.viewKey){
      this.view=new View(ctx,w,h,.29,.20,scale,h*.49);
      this.view.mesh(this.scene);this.view.freezeStatic();this.viewKey=key;
    }
    const view=this.view,{cx,bottom,span,rad}=this;
    const top=bottom+span+.08, frac=Math.max(0,Math.min(1,opts.volumeL/opts.maxVolumeL)), y=bottom+span*frac;
    const warm=Math.max(0,Math.min(1,(opts.temperatureK-250)/(this.thermal?1700:350)));
    const rgb:[number,number,number]=[Math.round(52+180*warm),Math.round(170-54*warm),Math.round(214-120*warm)];
    const shade=`rgb(${rgb.join(',')})`;
    const moving=new MeshScene();
    // Piston has a circular seal and a guide rod, seen through the cylindrical tube.
    moving.tube([cx,y,0],[cx,y+.075,0],rad-.018,steel3,36);
    moving.tube([cx,y+.075,0],[cx,y+.095,0],rad-.023,black3,36);
    moving.tube([cx,y+.09,0],[cx,top+.17,0],.063,steel3,20);
    const gasHeight=span*frac,particleR=Math.min(.042,Math.max(.006,gasHeight*.085));
    for(const p of opts.particles){
      const py=bottom+Math.min(particleR,gasHeight*.18)+(gasHeight-2*Math.min(particleR,gasHeight*.18))*p.y;
      view.bead([cx+p.x*(rad-.046),py,p.z*(rad-.046)],particleR,shade,'#e7f9ff');
    }
    if(this.thermal){
      const exchanger=opts.heat==='in'?mkMat([222,112,65],true):opts.heat==='out'?mkMat([62,155,201],true):steel3;
      for(let i=0;i<8;i++)moving.box([cx-.51+i*.146,bottom-.225,0],[.077,.13,1.06],exchanger);
    }
    view.mesh(moving);
    if(this.thermal){
      view.panel(-.30,-1.13,.814,.76,.23,'p, кПа',opts.pressureKpa.toFixed(1));
      view.panel(.56,-1.13,.814,.76,.23,'V, л',opts.volumeL.toFixed(2));
      if(opts.heat&&opts.heat!=='none'){
        const arrowX=cx+rad+.16, y0=bottom-.22, y1=bottom+.17, from:Vec=[arrowX,opts.heat==='in'?y0:y1,.55],to:Vec=[arrowX,opts.heat==='in'?y1:y0,.55];
        const color=opts.heat==='in'?'#ffb16d':'#80d9ff';
        view.segment(from,to,color,2,100);
        const point=view.project(to), base=view.project(from);
        ctx.save();ctx.fillStyle=color;
        // Arrow and label are placed after mesh flushing below.
        view.flush();ctx.fillStyle=color;
        const angle=Math.atan2(point.y-base.y,point.x-base.x);
        ctx.beginPath();ctx.moveTo(point.x,point.y);ctx.lineTo(point.x-7*Math.cos(angle-.45),point.y-7*Math.sin(angle-.45));ctx.lineTo(point.x-7*Math.cos(angle+.45),point.y-7*Math.sin(angle+.45));ctx.closePath();ctx.fill();
        ctx.font='700 10px system-ui,sans-serif';ctx.textAlign='left';ctx.fillText(opts.heat==='in'?'Q +':'Q −',Math.min(w-25,point.x+5),point.y+2);
        ctx.restore();
        return;
      }
    }else if(opts.showLabels){
      // Decals on front surface use exact current model readings.
      view.panel(.82,.51,.417,.98,.30,'p, кПа',opts.pressureKpa.toFixed(1));
      view.panel(.82,-.01,.417,.98,.30,'T, K',opts.temperatureK.toFixed(0));
    }
    view.flush();
    if(!this.thermal&&opts.showLabels){
      ctx.save();ctx.font='600 10px ui-monospace,Consolas,monospace';ctx.fillStyle='#e3f0f3';ctx.strokeStyle='#c2d6de';ctx.lineWidth=.85;ctx.textAlign='right';
      // A genuinely graduated volume scale on the cylinder: divisons share
      // the same world Y coordinates as the piston.
      for(let i=0;i<=10;i++){
        const py=bottom+span*i/10, a=view.project([cx-rad-.02,py,.17]),b=view.project([cx-rad+(i%2===0?.12:.07),py,.19]);
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
        if(i%2===0)ctx.fillText((opts.maxVolumeL*i/10).toFixed(opts.maxVolumeL<1?2:1),Math.max(28,a.x-5),a.y+3);
      }
      const topPoint=view.project([cx-rad-.02,top+.08,.17]);ctx.fillText('V, л',Math.max(28,topPoint.x-5),topPoint.y-4);
      ctx.fillStyle='#e6f4f6';ctx.font='700 11px ui-monospace,Consolas,monospace';ctx.textAlign='center';
      const p=view.project([cx,bottom-.27,.8]);ctx.fillText(`V = ${opts.volumeL.toFixed(2)} л`,Math.max(55,Math.min(w-55,p.x)),Math.min(h-8,p.y+9));
      ctx.restore();
    }
    if (!this.thermal) return {center:view.project([cx,y+.08,.45]), min:view.project([cx,bottom+.08,.45]), max:view.project([cx,bottom+span+.08,.45])};
  }
}

export class HumidityRig3D {
  private scene:MeshScene;
  private view:View|null=null;private viewKey='';
  constructor(){
    const s=new MeshScene();this.scene=s;
    const cx=-.58;
    platform(s,3.22,1.84,-1.38);
    // Insulated Peltier assembly and glass observation chamber with sealed frame.
    s.box([cx,-.96,0],[1.52,.62,1.30],dark3);
    s.box([cx,-.64,0],[1.47,.085,1.24],steel3);
    s.box([cx,.26,0],[1.49,1.83,1.23],tubeGlass);
    for(const x of [cx-.745,cx+.745])for(const z of [-.615,.615]){
      s.tube([x,-.65,z],[x,1.19,z],.034,steel3,14);
      s.tube([x,-.64,z],[x,-.57,z],.062,black3,12);
      s.tube([x,1.13,z],[x,1.18,z],.061,black3,12);
    }
    s.box([cx,1.19,0],[1.58,.075,1.31],steel3);
    const pY=-.21;
    s.box([cx,-.50,0],[1.28,.10,1.02],black3);
    for(let i=0;i<9;i++)s.box([cx-.57+i*.143,-.43,0],[.065,.13,.78],steel3);
    s.box([cx,-.32,0],[1.15,.10,.83],dark3);
    // Narrow surface bands improve painter depth ordering so the mirror
    // remains opaque in front of the metal cooling fins.
    const mirrorMat=mkMat([182,205,216],true);
    for(let i=0;i<13;i++)s.box([cx,pY-.035,-.48+i*.08],[1.28,.07,.08],mirrorMat);
    makeController(s,.90,.20,.12,1.04,1.11,.41);
    s.tube([.90,-1.23,.10],[.90,-.35,.10],.09,steel3,16);
    connector(s,cx+.72,-.26,.34);connector(s,cx+.72,.72,.24);
    s.cable([[cx+.72,-.26,.49],[.36,-.26,.59],[.62,-.06,.38],[.69,.06,.36]],wire3,.024);
    s.cable([[cx+.72,.72,.41],[.36,.75,.49],[.56,.53,.42],[.69,.41,.35]],copper3,.024);
    makeController(s,cx,-.96,.68,1.31,.33,.13);
  }
  render(ctx:Ctx,w:number,h:number,opts:{temperature:number;plateTemperature:number;relativeHumidity:number;condensation:boolean;dewExcess:number;particles:Particle3[];showLabels:boolean}){
    const scale=Math.min((w-18)/3.91,(h-24)/3.95),key=`${w}|${h}`;
    if(!this.view||key!==this.viewKey){this.view=new View(ctx,w,h,.29,.27,scale,h*.47);this.view.mesh(this.scene);this.view.freezeStatic();this.viewKey=key;}
    const v=this.view;
    for(const dot of opts.particles)v.bead([-.58+dot.x*.64,-.08+dot.y*1.10,dot.z*.51],.026,'#79bbd3','#edfaff');
    // The top face of the solid mirror is a decal on its real world plane.
    // It must occlude the fin block; centroid sorting alone can produce holes
    // on a large horizontal reflective face from an elevated camera.
    v.polygon([[-1.22,-.207,-.52],[.06,-.207,-.52],[.06,-.207,.52],[-1.22,-.207,.52]],'#aac4cf',100);
    // Reading is the actual mirror temperature, never the hidden dew point.
    v.panel(-.58,-.96,.765,1.17,.23,'ЗЕРКАЛО, °C',opts.plateTemperature.toFixed(1));
    if(opts.showLabels){
      v.panel(.90,.47,.357,.91,.29,'RH У ЗЕРКАЛА, %',opts.relativeHumidity.toFixed(0));
      v.panel(.90,-.04,.357,.91,.29,'T ВОЗДУХА, °C',opts.temperature.toFixed(0));
    }
    v.flush();
    if(opts.condensation){
      const count=Math.min(24,Math.max(5,Math.round(opts.dewExcess*3)));
      const droplets=Array.from({length:count},(_,i)=>{
        const x=-.58+(((i*.618033988+.13)%1)-.5)*1.13,z=(((i*.41421356+.35)%1)-.5)*.84,r=.038+(i%4)*.009;
        return {p:v.project([x,-.21+r*.38,z]),r};
      }).sort((a,b)=>a.p.z-b.p.z);
      for(const {p,r} of droplets){
        const radius=r*p.k,g=ctx.createRadialGradient(p.x-radius*.34,p.y-radius*.33,.2,p.x,p.y,radius);
        g.addColorStop(0,'#fff');g.addColorStop(.33,'#a4dde9');g.addColorStop(1,'#58a1bf');
        ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(p.x,p.y,radius,radius*.78,0,0,Math.PI*2);ctx.fill();
      }
    }
  }
}
