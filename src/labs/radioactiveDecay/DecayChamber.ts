import { bounds3, PerspectiveCamera, MeshScene, type Vec3, sceneBackground, roundPanel, plateShadow, electronicReadout } from '../quantumScene3d';

export function sampleGrid(n:number):{nx:number;ny:number;nz:number} {
  if(n===64)return {nx:4,ny:4,nz:4};
  if(n===256)return {nx:8,ny:4,nz:8};
  if(n===1024)return {nx:16,ny:8,nz:8};
  if(n===4096)return {nx:16,ny:16,nz:16};
  // All current UI presets above are exactly rectangular. This fallback also
  // renders one bead per index if future educational presets are added.
  const nx=Math.ceil(Math.cbrt(n)),nz=nx,ny=Math.ceil(n/(nx*nz));
  return {nx,ny,nz};
}
const min:Vec3=[-1.62,.48,-1.62],max:Vec3=[1.62,3.70,1.62];
const baseMetal={color:'#718b99',outline:'rgba(37,64,77,.25)'};
const baseDark={color:'#3c5765',outline:'rgba(27,49,59,.4)'};
const rim={color:'#9bb2bd',outline:'rgba(72,102,117,.25)'};
const edgeColor='#819fac';
interface DrawParticle {id:number;layer:number;x:number;y:number;r:number;depth:number}
interface Edge {a:Vec3;b:Vec3;near:boolean}
interface CachedChamber {
 key:string;
 background:HTMLCanvasElement;
 camera:PerspectiveCamera;
 particles:DrawParticle[];
 edges:Edge[];
 nx:number;ny:number;nz:number;
}
function sprite(colors:string[],outline:string):HTMLCanvasElement {
  const tile=document.createElement('canvas');tile.width=40;tile.height=40;
  const c=tile.getContext('2d')!;
  const g=c.createRadialGradient(13,10,1,20,20,18);
  colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));
  c.fillStyle=g;c.beginPath();c.arc(20,20,18,0,Math.PI*2);c.fill();c.strokeStyle=outline;c.lineWidth=1.45;c.stroke();
  return tile;
}
function fillLabel(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,label:string,value:string,color:string){
  roundPanel(ctx,x,y,w,52,'rgba(247,251,251,.91)','#b1c5ce',6);
  ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.font='700 9.5px system-ui';ctx.fillStyle='#4e6976';ctx.fillText(label,x+9,y+15,w-18);
  ctx.fillStyle=color;ctx.font='700 18px ui-monospace,Consolas,monospace';ctx.fillText(value,x+9,y+40,w-18);
}
export class DecayChamberView {
  private cached:CachedChamber|null=null;
  private readonly alive=sprite(['#d9f8fb','#59b1ca','#246f94','#1f5874'],'#28576d');
  private readonly spent=sprite(['#f5eeee','#c4b7ae','#8f8178','#6c6765'],'#7f7268');
  private makeScene(w:number,h:number,dpr:number,count:number,yaw:number,layer:number):CachedChamber {
    const key=[w,h,dpr,count,yaw,layer].join('|');
    const compact=w<620;
    const rect=compact?{x:14,y:45,w:w-28,h:h-168}:{x:18,y:23,w:w*.62-22,h:h-57};
    const eyeAngle=.72+yaw;
    const camera=new PerspectiveCamera([8*Math.sin(eyeAngle),6.2,8*Math.cos(eyeAngle)],[0,1.6,0],rect,
      bounds3([-2.15,-.35,-2.15],[2.15,3.95,2.15]));
    const bg=document.createElement('canvas');bg.width=Math.round(w*dpr);bg.height=Math.round(h*dpr);
    const ctx=bg.getContext('2d')!;ctx.setTransform(dpr,0,0,dpr,0,0);
    sceneBackground(ctx,w,h);
    const s=new MeshScene(camera);
    const foot=camera.project([0,-.35,0]);
    plateShadow(ctx,foot.x,foot.y+9,rect.w*.42,rect.h*.10);
    // Spatial laboratory chamber on a cast base. Its open, transparent volume
    // intentionally visualizes a mathematical ensemble, not literal nuclear imaging.
    s.box([0,.05,0],[4.16,.32,4.16],baseDark);
    s.box([0,.25,0],[4.04,.11,4.04],baseMetal);
    s.box([0,.36,0],[3.51,.13,3.51],rim);
    for(const x of [-1.83,1.83])for(const z of [-1.83,1.83])s.cylinder([x,-.23,z],[x,-.11,z],.19,baseDark,12);
    const faceColor={color:'#96c0ce',alpha:.08,outline:'rgba(111,156,170,.24)'};
    const xs=[-1.72,1.72],zs=[-1.72,1.72];
    for(const x of xs) s.face([[x,.42,-1.72],[x,.42,1.72],[x,3.82,1.72],[x,3.82,-1.72]],faceColor);
    for(const z of zs) s.face([[-1.72,.42,z],[1.72,.42,z],[1.72,3.82,z],[-1.72,3.82,z]],faceColor);
    s.render(ctx);
    const {nx,ny,nz}=sampleGrid(count);
    const dx=(max[0]-min[0])/nx,dy=(max[1]-min[1])/ny,dz=(max[2]-min[2])/nz;
    const radius=Math.min(dx,dy,dz)*.38;
    const drawParticles:DrawParticle[]=[];
    for(let i=0;i<count;i++){
      const ix=i%nx,iz=Math.floor(i/nx)%nz,iy=Math.floor(i/(nx*nz));
      if(layer>0&&iy!==layer-1)continue;
      const pos:Vec3=[min[0]+(ix+.5)*dx,min[1]+(iy+.5)*dy,min[2]+(iz+.5)*dz];
      const p=camera.project(pos);
      drawParticles.push({id:i,layer:iy+1,x:p.x,y:p.y,r:Math.max(.65,camera.worldRadius(radius,p.depth)),depth:p.depth});
    }
    drawParticles.sort((a,b)=>b.depth-a.depth);
    const edges:Edge[]=[];
    const cubeMin:Vec3=[-1.75,.42,-1.75],cubeMax:Vec3=[1.75,3.84,1.75];
    const verts=bounds3(cubeMin,cubeMax);
    for(let i=0;i<verts.length;i++)for(let j=i+1;j<verts.length;j++){
      const mismatches=verts[i].filter((n,k)=>n!==verts[j][k]).length;
      if(mismatches!==1)continue;
      const a=verts[i],b=verts[j];
      const edgeMid:Vec3=[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2];
      const near=camera.project(edgeMid).depth<camera.project([0,2.13,0]).depth+.12;
      edges.push({a,b,near});
    }
    const trace=(a:Vec3,b:Vec3)=>{const p=camera.project(a),q=camera.project(b);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();};
    ctx.strokeStyle='rgba(96,146,163,.45)';ctx.lineWidth=1;
    for(const edge of edges.filter(e=>!e.near))trace(edge.a,edge.b);
    if(layer>0){
      const y=min[1]+(layer-.5)*dy;
      const slice:Vec3[]=[[min[0],y,min[2]],[max[0],y,min[2]],[max[0],y,max[2]],[min[0],y,max[2]]];
      const pts=slice.map(v=>camera.project(v));ctx.fillStyle='rgba(37,155,185,.10)';ctx.strokeStyle='#5090a5';ctx.setLineDash([4,3]);
      ctx.beginPath();ctx.moveTo(pts[0].x,pts[0].y);for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i].x,pts[i].y);ctx.closePath();ctx.fill();ctx.stroke();ctx.setLineDash([]);
    }
    return {key,background:bg,camera,particles:drawParticles,edges,nx,ny,nz};
  }
  draw(ctx:CanvasRenderingContext2D,w:number,h:number,times:Float32Array,t:number,alive:number,yaw:number,layer:number,showLabels:boolean){
    const n=times.length,grid=sampleGrid(n);
    layer=Math.min(layer,grid.ny);
    const dpr=ctx.getTransform().a;
    const key=[w,h,dpr,n,yaw,layer].join('|');
    if(!this.cached||this.cached.key!==key)this.cached=this.makeScene(w,h,dpr,n,yaw,layer);
    const c=this.cached;
    ctx.drawImage(c.background,0,0,w,h);
    let visibleAlive=0;
    for(const p of c.particles){
      const intact=times[p.id]>t;
      if(intact)visibleAlive++;
      ctx.drawImage(intact?this.alive:this.spent,p.x-p.r,p.y-p.r,p.r*2,p.r*2);
    }
    // Foreground glass edges, after the depth-sorted bead sprites.
    ctx.strokeStyle=edgeColor;ctx.lineWidth=1.4;
    for(const edge of c.edges)if(edge.near){
      const a=c.camera.project(edge.a),b=c.camera.project(edge.b);
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
      ctx.strokeStyle='rgba(249,253,254,.76)';ctx.lineWidth=.6;
      ctx.beginPath();ctx.moveTo(a.x+1,a.y-1);ctx.lineTo(b.x+1,b.y-1);ctx.stroke();
      ctx.strokeStyle=edgeColor;ctx.lineWidth=1.4;
    }
    const tight=w<620;
    ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.fillStyle='#3e5a69';ctx.font='700 11px system-ui';
    ctx.fillText('УЧЕБНЫЙ ОБРАЗЕЦ · МОДЕЛЬ',tight?14:18,19,w-28);
    ctx.font='500 10px system-ui';
    ctx.fillText(layer>0?`Слой ${layer} из ${grid.ny} • ${visibleAlive} из ${c.particles.length} не распались`:`В объёме ${n} ядер • можно повернуть или выбрать слой`,tight?14:18,35,tight?w-28:w*.62-18);
    if(showLabels){
      if(tight){
        const colW=(w-32)/2,y=h-112;
        fillLabel(ctx,10,y,colW,'НЕ РАСПАЛИСЬ',`${alive}`,'#206b87');
        fillLabel(ctx,w/2+4,y,colW,'РАСПАЛИСЬ',`${n-alive}`,'#755e52');
        ctx.fillStyle='#4b6673';ctx.font='700 11px ui-monospace,monospace';ctx.textAlign='center';
        ctx.fillText(`t = ${t.toFixed(1)} с   •   N₀ = ${n}`,w/2,y+68,w-24);
        const barX=15,barW=w-30,barY=y+77;
        roundPanel(ctx,barX,barY,barW,7,'#cbc0b8','#c0b7ad',3);
        if(alive>0){ctx.fillStyle='#5a9db1';ctx.beginPath();ctx.roundRect(barX,barY,barW*alive/n,7,3);ctx.fill();}
      } else {
        const x=Math.round(w*.65),cw=w-x-18,y=47;
        electronicReadout(ctx,x,y,cw,64,'МОДЕЛЬНОЕ ВРЕМЯ',`${t.toFixed(2)} с`);
        fillLabel(ctx,x,y+76,cw,'НЕ РАСПАЛИСЬ',`${alive} / ${n}`,'#206b87');
        fillLabel(ctx,x,y+137,cw,'РАСПАЛИСЬ',`${n-alive}`,'#755e52');
        const by=y+203;
        ctx.fillStyle='#466571';ctx.textAlign='left';ctx.font='600 10.5px system-ui';ctx.fillText(`Осталось ${(100*alive/n).toFixed(1)}%`,x,by,cw);
        roundPanel(ctx,x,by+8,cw,11,'#cbc0b8','#b3a49a',5);
        if(alive>0){ctx.fillStyle='#5b9eaf';ctx.beginPath();ctx.roundRect(x,by+8,cw*alive/n,11,5);ctx.fill();}
        ctx.strokeStyle='#526977';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(x+cw/2,by+5);ctx.lineTo(x+cw/2,by+22);ctx.stroke();
        ctx.font='500 10px system-ui';ctx.fillStyle='#4d6573';ctx.textAlign='center';ctx.fillText('N₀/2',x+cw/2,by+33);
      }
    }
    // The legend remains visible with or without extra measurements.
    const ly=h-18;
    const cx=w/2;
    ctx.save();ctx.font='600 10px system-ui';ctx.textAlign='left';ctx.textBaseline='middle';
    const gap=tight?8:18;
    const l1='Не распалось',l2='Распалось';const tw1=ctx.measureText(l1).width,tw2=ctx.measureText(l2).width,total=tw1+tw2+28+gap;
    const start=cx-total/2;
    ctx.drawImage(this.alive,start,ly-6,12,12);ctx.fillStyle='#314f5e';ctx.fillText(l1,start+14,ly);
    const second=start+14+tw1+gap;
    ctx.drawImage(this.spent,second,ly-6,12,12);ctx.fillText(l2,second+14,ly);
    ctx.restore();
  }
}
