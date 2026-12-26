import { add2, mul2, sub2, prismGeometry, screenForRays, RED_NM, VIOLET_NM, type PrismRay, type PrismParams, type Vec2 } from '../../physics/dispersion';

type Point3=[number,number,number];
type ScreenPoint={x:number;y:number;depth:number};
const zRay=.62;
const v3=(p:Vec2,z=zRay):Point3=>[p.x,p.y,z];
const mix=(a:Vec2,b:Vec2,t:number)=>add2(a,mul2(sub2(b,a),t));

export function wavelengthColor(nm:number){
 const stops:[[number,string],[number,string],[number,string],[number,string],[number,string],[number,string],[number,string]]=[[400,'#8e53ff'],[440,'#745eff'],[480,'#2f9cff'],[520,'#2bd895'],[570,'#f4dd4c'],[600,'#ff9a39'],[700,'#fc5149']];
 const hi=stops.findIndex(([w])=>w>=nm);
 if(hi<=0)return hi<0?stops.at(-1)![1]:stops[0][1];
 const [a,ca]=stops[hi-1],[b,cb]=stops[hi],t=(nm-a)/(b-a);
 const rgb=(s:string)=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16));
 const x=rgb(ca),y=rgb(cb);return `rgb(${x.map((n,i)=>Math.round(n+(y[i]-n)*t)).join(',')})`;
}
function projector(points:Point3[],width:number,height:number,heading:number,top:boolean){
 const yaw=-heading+(top?0:Math.PI*12/180), elev=top?Math.PI/2:Math.PI*42/180,c=Math.cos(yaw),s=Math.sin(yaw),ce=Math.cos(elev),se=Math.sin(elev);
 const raw=(p:Point3)=>({x:c*p[0]-s*p[1],y:-(s*se*p[0]+c*se*p[1]+ce*p[2]),depth:-s*ce*p[0]-c*ce*p[1]+se*p[2]});
 const a=points.map(raw),x0=Math.min(...a.map(p=>p.x)),x1=Math.max(...a.map(p=>p.x)),y0=Math.min(...a.map(p=>p.y)),y1=Math.max(...a.map(p=>p.y));
 const scale=Math.min((width-42)/Math.max(.1,x1-x0),(height-106)/Math.max(.1,y1-y0));
 return {scale,project:(p:Point3):ScreenPoint=>{const r=raw(p);return {x:width/2+(r.x-(x0+x1)/2)*scale,y:height*.52+(r.y-(y0+y1)/2)*scale,depth:r.depth};}};
}
function polygon(c:CanvasRenderingContext2D,points:ScreenPoint[],fill:string|CanvasGradient,stroke?:string,lw=1){
 c.beginPath();points.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=lw;c.stroke();}
}
function line(c:CanvasRenderingContext2D,a:ScreenPoint,b:ScreenPoint,color:string,lw=1,dash:number[]=[]){
 c.save();c.strokeStyle=color;c.lineWidth=lw;c.setLineDash(dash);c.lineCap='round';c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();c.restore();
}
function label(c:CanvasRenderingContext2D,text:string,p:ScreenPoint,width:number,height:number,dy=0){
 c.save();c.font='600 11px system-ui,sans-serif';const w=Math.min(c.measureText(text).width+14,width-20),x=Math.max(7,Math.min(width-7-w,p.x-w/2)),y=Math.max(34,Math.min(height-27,p.y+dy-9));
 c.fillStyle='rgba(19,35,47,.88)';c.strokeStyle='rgba(147,187,205,.42)';c.beginPath();c.roundRect(x,y,w,19,5);c.fill();c.stroke();
 c.textAlign='center';c.fillStyle='#e2eff3';c.fillText(text,x+w/2,y+13,w-8);c.restore();
}
export function drawDispersionBench(c:CanvasRenderingContext2D,width:number,height:number,
 params:PrismParams,rays:PrismRay[],distance:number,spatial:boolean,showLabels:boolean){
 const g=prismGeometry(params.apexDeg),incident=rays[0].incidentDirection,heading=Math.atan2(incident.y,incident.x);
 const sourceFront=add2(g.entry,mul2(incident,-1.15)),sourceBack=add2(sourceFront,mul2(incident,-.65));
 const screen=screenForRays(rays,distance);
 const fallbackDirection={x:Math.cos(-Math.PI/5),y:Math.sin(-Math.PI/5)};
 const screenNormal=screen?.normal??fallbackDirection;
 const screenTangent=screen?.tangent??{x:-screenNormal.y,y:screenNormal.x};
 const center=screen?.center??add2(g.right,mul2(screenNormal,distance));
 const edgeL=add2(center,mul2(screenTangent,-.72)),edgeR=add2(center,mul2(screenTangent,.72));
 const shapes:Point3[]=[v3(g.apex,1.18),v3(g.left,0),v3(g.right,0),v3(sourceFront,.92),v3(sourceBack,.30),v3(edgeL,1.20),v3(edgeR,.05),v3(edgeL,0),v3(edgeR,1.2)];
 const {project,scale}=projector(shapes,width,height,heading,!spatial);
 const P=(p:Vec2,z=zRay)=>project(v3(p,z));
 const bg=c.createLinearGradient(0,0,0,height);bg.addColorStop(0,'#293e4c');bg.addColorStop(.53,'#1a303e');bg.addColorStop(1,'#0e202d');
 c.fillStyle=bg;c.fillRect(0,0,width,height);
 // A perforated optical breadboard is an actual plane under the apparatus.
 const minX=Math.min(g.left.x,sourceBack.x,edgeL.x,edgeR.x)-.3,maxX=Math.max(sourceBack.x,edgeL.x,edgeR.x,g.right.x)+.3;
 const minY=Math.min(g.left.y,sourceBack.y,sourceFront.y,edgeL.y,edgeR.y)-.5,maxY=Math.max(1,sourceBack.y,sourceFront.y,edgeL.y,edgeR.y)+.5;
 const board:Point3[]=[[minX,minY,-.07],[maxX,minY,-.07],[maxX,maxY,-.07],[minX,maxY,-.07]];
 if(spatial){
   const bottom=board.map(q=>project([q[0],q[1],-.22]));
   for(let i=0;i<4;i++){const j=(i+1)%4;polygon(c,[project(board[i]),project(board[j]),bottom[j],bottom[i]],'#12252f','#46606e',.7);}
 }
 polygon(c,board.map(project),'#304650','#617c87',.8);
 c.save();c.fillStyle='rgba(8,21,28,.42)';
 for(let x=minX+.11;x<maxX-.06;x+=.22)for(let y=minY+.11;y<maxY-.06;y+=.22){const p=project([x,y,-.06]);c.beginPath();c.arc(p.x,p.y,Math.max(.8,Math.min(2,scale*.016)),0,2*Math.PI);c.fill();}
 c.restore();
 // Mounting hardware on the table. Extrusions maintain a vertical Z-axis.
 const square=(p:Vec2,z:number,r:number)=>[P({x:p.x-r,y:p.y-r},z),P({x:p.x+r,y:p.y-r},z),P({x:p.x+r,y:p.y+r},z),P({x:p.x-r,y:p.y+r},z)];
 function mount(p:Vec2){
   polygon(c,square(p,0,.27),'#162b36','#526b78');
   if(spatial){
    const foot=project(v3(p,.08)),head=project(v3(p,.46));
    line(c,foot,head,'#152832',Math.max(5,scale*.11));line(c,foot,head,'#9eb5bf',Math.max(2,scale*.045));
    polygon(c,square(p,.07,.24),'#617d89','#8297a2',.7);
   }
 }
 mount(mix(sourceBack,sourceFront,.5));mount(center);
 // Screen's orientation comes from the simulated emergent reference ray.
 const frameTop=1.18,frameBase=.07;
 const framePoints=[P(edgeL,frameBase),P(edgeR,frameBase),P(edgeR,frameTop),P(edgeL,frameTop)];
 if(spatial){
   polygon(c,framePoints,'#14242e','#8196a0',1);
   const left=add2(center,mul2(screenTangent,-.66)),right=add2(center,mul2(screenTangent,.66));
   polygon(c,[P(left,.14),P(right,.14),P(right,1.10),P(left,1.10)],'#e3e8e8','#899b9f',.8);
   for(let tick=-.6;tick<=.61;tick+=.1){
     const a=add2(center,mul2(screenTangent,tick));line(c,P(a,.14),P(a,tick% .2===0?.22:.19),'#a0aeb2',.6);
   }
 }else{
   line(c,P(edgeL),P(edgeR),'#152631',Math.max(7,scale*.12));
   line(c,P(edgeL),P(edgeR),'#e3edf0',Math.max(4,scale*.085));
 }
 // Cylindrical white-light collimator, drawn as a genuine capped 3D cylinder.
 const tang={x:-incident.y,y:incident.x};
 const radius=.18,segments=24;
 const ring=(p:Vec2,r:number,z=zRay):Point3[]=>Array.from({length:segments},(_,i)=>{
   const angle=2*Math.PI*i/segments,q=add2(p,mul2(tang,r*Math.cos(angle)));
   return [q.x,q.y,z+r*Math.sin(angle)];});
 if(spatial){
   const r0=ring(sourceBack,radius),r1=ring(sourceFront,radius);
   const faces=Array.from({length:segments},(_,i)=>{
     const j=(i+1)%segments,points=[r0[i],r0[j],r1[j],r1[i]].map(project);
     const high=.28+.68*Math.max(0,Math.sin(2*Math.PI*(i+.5)/segments+.8));
     return {points,d:points.reduce((a,b)=>a+b.depth,0)/4,color:`rgb(${Math.round(42+75*high)},${Math.round(64+83*high)},${Math.round(77+87*high)})`};
   }).sort((a,b)=>a.d-b.d);
   polygon(c,r0.map(project),'#1c313f','#879ca8');faces.forEach(f=>polygon(c,f.points,f.color));
   polygon(c,ring(sourceFront,radius).map(project),'#1a2b34','#a4b6bf',1);
   polygon(c,ring(sourceFront,.123).map(project),'#6b8892','#131f29',1);
   polygon(c,ring(sourceFront,.072).map(project),'#fff9de','#dce8dc',1);
 }else{
   const A=add2(sourceBack,mul2(tang,-radius)),B=add2(sourceBack,mul2(tang,radius)),C=add2(sourceFront,mul2(tang,radius)),D=add2(sourceFront,mul2(tang,-radius));
   polygon(c,[P(A),P(B),P(C),P(D)],'#8099a5','#b8ced4');
   line(c,P(add2(sourceFront,mul2(tang,-.1))),P(add2(sourceFront,mul2(tang,.1))),'#fff7db',3);
 }
 // Clear triangular prism, from its actual optical cross-section. Faces
 // extruded in Z provide genuine spatial glass surfaces with visible edges.
 const footprint=[g.left,g.right,g.apex];
 if(spatial){
   polygon(c,footprint.map(q=>P(q,.02)),'rgba(7,17,23,.56)','#587785');
   const faces=footprint.map((q,i)=>{const r=footprint[(i+1)%3];const points=[P(q,.11),P(r,.11),P(r,1.14),P(q,1.14)];return {points,depth:points.reduce((sum,a)=>sum+a.depth,0)/4};}).sort((a,b)=>a.depth-b.depth);
   for(const f of faces){
    const gradient=c.createLinearGradient(0,Math.min(...f.points.map(p=>p.y)),0,Math.max(...f.points.map(p=>p.y)));
    gradient.addColorStop(0,'rgba(221,249,250,.42)');gradient.addColorStop(.45,'rgba(109,190,214,.13)');gradient.addColorStop(1,'rgba(112,161,178,.30)');
    polygon(c,f.points,gradient,'rgba(180,237,244,.80)',1.2);
   }
   polygon(c,footprint.map(q=>P(q,1.14)),'rgba(205,239,242,.43)','#d3f3f7',1.3);
 }else polygon(c,footprint.map(q=>P(q)), 'rgba(101,188,218,.23)','#bce4ef',1.6);
 // Actual white incident ray; exact single-wavelength trajectories in glass
 // and on exit, not invented visually widened rainbow.
 c.save();c.shadowColor='#f8fcf4';c.shadowBlur=7;
 line(c,P(sourceFront),P(g.entry),'#fffef3',Math.max(2,scale*.024));c.restore();
 const transmitted=rays.filter(r=>r.emergentDirection!==null);
 if(screen){
   for(let i=1;i<screen.hits.length;i++){
     const p=screen.hits[i-1],q=screen.hits[i];
     if(!p.onScreen||!q.onScreen)continue;
     c.save();c.globalAlpha=.16;
     polygon(c,[P(p.ray.exitPoint),P(q.ray.exitPoint),P(q.point),P(p.point)],wavelengthColor((p.ray.wavelengthNm+q.ray.wavelengthNm)/2));
     c.restore();
   }
 }
 for(const ray of rays){
   const color=wavelengthColor(ray.wavelengthNm),marked=ray.wavelengthNm===RED_NM||ray.wavelengthNm===VIOLET_NM;
   c.save();c.globalAlpha=marked?.95:.52;
   line(c,P(ray.entry),P(ray.exitPoint),color,marked?1.65:.8);
   if(ray.emergentDirection){
     const hit=screen?.hits.find(h=>h.ray===ray);
     const end=hit?.point??add2(ray.exitPoint,mul2(ray.emergentDirection,Math.min(distance,2.5)));
     line(c,P(ray.exitPoint),P(end),color,marked?1.8:.78);
   }else if(ray.reflectedUntil) line(c,P(ray.exitPoint),P(ray.reflectedUntil),color,marked?1.7:.7,[3,2]);
   c.restore();
 }
 if(screen){
   // Intersections are actual solved points in the screen plane. Thin
   // model ray/spot only, without fabricating a broad rainbow beyond them.
   for(const hit of screen.hits)if(hit.onScreen){
     const point=P(hit.point);
     c.fillStyle=wavelengthColor(hit.ray.wavelengthNm);c.shadowColor=c.fillStyle;c.shadowBlur=3;
     c.beginPath();c.arc(point.x,point.y,Math.max(1.3,scale*.018),0,Math.PI*2);c.fill();c.shadowBlur=0;
   }
 }
 if(!spatial&&showLabels){
   const red=rays.find(r=>r.wavelengthNm===RED_NM)!;
   line(c,P(add2(g.entry,mul2(g.entryNormal,-.42))),P(add2(g.entry,mul2(g.entryNormal,.42))),'#bce9ee',1,[4,3]);
   line(c,P(add2(red.exitPoint,mul2(g.exitNormal,-.42))),P(add2(red.exitPoint,mul2(g.exitNormal,.42))),'#bce9ee',1,[4,3]);
 }
 // Instrument labels anchored to projected hardware, always legible.
 c.textAlign='left';c.fillStyle='#e4eff4';c.font='700 12px system-ui,sans-serif';c.fillText(spatial?'ОПТИЧЕСКАЯ СКАМЬЯ 3D':'ВИД СВЕРХУ · ХОД ЛУЧЕЙ',13,20);
 c.fillStyle='#adc3d0';c.font='500 10px system-ui,sans-serif';c.fillText('Два преломления • геометрическая оптика',13,35,width-26);
 if(showLabels){
   label(c,'Белый свет',P(sourceBack,.84),width,height,-15);
   label(c,`Призма ${params.glass}`,P({x:0,y:.62},spatial?1.17:zRay),width,height,spatial?-16:22);
   label(c,'Экран',P(center,spatial?1.20:zRay),width,height,-17);
   c.fillStyle='#c6dce6';c.font='600 10.5px system-ui,sans-serif';c.textAlign='left';c.fillText(spatial?'Перспективные длины условны; углы — в угломере.':'Нормали пунктиром. Углы — в отдельном угломере.',13,height-37,width-26);
 }
 const tir=rays.filter(r=>r.status==='tir').length;
 c.fillStyle=tir?'#ffd28c':'#b3e5d0';c.font='700 11px system-ui,sans-serif';c.textAlign='left';
 c.fillText(!transmitted.length?'ПВО / нет лучей за второй гранью':tir?'Часть спектра задержана ПВО':'Весь видимый спектр проходит вторую грань',13,height-17,width-26);
}
