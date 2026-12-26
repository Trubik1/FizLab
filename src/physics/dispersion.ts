/** Ideal geometrical optics of a triangular prism in air (n_air ≈ 1).
 * Glass indices use the manufacturer Sellmeier coefficients; visible lines.
 * SCHOTT N-BK7 and F2 optical glass data sheets, 2014:
 * https://www.schott.com/en-gb/products/optical-glass/-/media/Project/OnEx/Products/O/optical-glass/Downloads/schott-optical-glass-collection-datasheets-english-may2019.pdf
 * https://media.schott.com/api/public/content/4c96933ddb2a4a06adf062d635f0b35d?v=1cf0e068
 */
export type Glass='BK7'|'F2';
export interface Vec2 {x:number;y:number}
export interface PrismParams {glass:Glass;apexDeg:number;incidenceDeg:number}
export const RED_NM=650;
export const VIOLET_NM=405;
export const DISPERSION_LINES=Array.from(new Set([...Array.from({length:31},(_,i)=>400+10*i),RED_NM,VIOLET_NM])).sort((a,b)=>a-b);
const DATA:Record<Glass,{B:number[];C:number[]}>={
 BK7:{B:[1.03961212,.231792344,1.01046945],C:[.00600069867,.0200179144,103.560653]},
 F2:{B:[1.34533359,.209073176,.937357162],C:[.009977439,.0470450767,111.886764]},
};
const rad=(deg:number)=>deg*Math.PI/180,deg=(r:number)=>r*180/Math.PI;
const unit=(a:number):Vec2=>({x:Math.cos(a),y:Math.sin(a)});
export const add2=(a:Vec2,b:Vec2):Vec2=>({x:a.x+b.x,y:a.y+b.y});
export const sub2=(a:Vec2,b:Vec2):Vec2=>({x:a.x-b.x,y:a.y-b.y});
export const mul2=(a:Vec2,s:number):Vec2=>({x:a.x*s,y:a.y*s});
export const dot2=(a:Vec2,b:Vec2):number=>a.x*b.x+a.y*b.y;
const cross=(a:Vec2,b:Vec2)=>a.x*b.y-a.y*b.x;
export function refractiveIndex(glass:Glass,wavelengthNm:number):number{
 const x=(Math.max(380,Math.min(750,wavelengthNm))/1000)**2,{B,C}=DATA[glass];
 return Math.sqrt(1+B.reduce((sum,b,i)=>sum+b*x/(x-C[i]),0));
}
export function prismGeometry(apexDeg:number){
 const half=rad(Math.max(40,Math.min(65,apexDeg)))/2,b=Math.tan(half);
 const apex={x:0,y:1},left={x:-b,y:0},right={x:b,y:0};
 const entry=add2(left,mul2(sub2(apex,left),.72));
 return {apex,left,right,entry,entryNormal:unit(-half),exitNormal:unit(half),half};
}
function intersectRay(start:Vec2,direction:Vec2,a:Vec2,b:Vec2){
 const side=sub2(b,a),den=cross(direction,side);
 if(Math.abs(den)<1e-10)return null;
 const diff=sub2(a,start),t=cross(diff,side)/den,u=cross(diff,direction)/den;
 return t>1e-7&&u>=-1e-9&&u<=1+1e-9?{t,point:add2(start,mul2(direction,t))}:null;
}
export interface PrismRay {
 wavelengthNm:number;n:number;
 r1Deg:number;r2Deg:number;criticalDeg:number;
 exitAngleDeg:number|null;deviationDeg:number|null;
 entry:Vec2;exitPoint:Vec2;incidentDirection:Vec2;internalDirection:Vec2;
 emergentDirection:Vec2|null;reflectedDirection:Vec2|null;reflectedUntil:Vec2|null;
 status:'transmitted'|'tir'|'other-face';
}
export function tracePrism(params:PrismParams,wavelengthNm:number):PrismRay{
 const g=prismGeometry(params.apexDeg),A=2*g.half,i=rad(Math.max(0,Math.min(80,params.incidenceDeg))),n=refractiveIndex(params.glass,wavelengthNm);
 const r1=Math.asin(Math.sin(i)/n);
 const incidentDirection=unit(i-g.half),internalDirection=unit(r1-g.half);
 const hit=intersectRay(g.entry,internalDirection,g.apex,g.right);
 const base=intersectRay(g.entry,internalDirection,g.left,g.right);
 // Conservative topological check: never apply the second-face equation
 // to a ray that leaves through the base first.
 const exitsOtherFace=!hit||(base!==null&&base.t<hit.t);
 const exitPoint=exitsOtherFace?(base?.point??g.apex):hit!.point;
 const r2=A-r1,critical=Math.asin(1/n),s=n*Math.sin(r2);
 const common={wavelengthNm,n,r1Deg:deg(r1),r2Deg:deg(r2),criticalDeg:deg(critical),entry:g.entry,exitPoint,incidentDirection,internalDirection};
 if(exitsOtherFace)return {...common,status:'other-face',exitAngleDeg:null,deviationDeg:null,emergentDirection:null,reflectedDirection:null,reflectedUntil:null};
 if(Math.abs(s)>1+1e-12){
  const reflectedDirection=sub2(internalDirection,mul2(g.exitNormal,2*dot2(internalDirection,g.exitNormal)));
  const reflectedHits=[intersectRay(exitPoint,reflectedDirection,g.left,g.apex),intersectRay(exitPoint,reflectedDirection,g.left,g.right)]
   .filter((v):v is NonNullable<typeof v>=>v!==null).sort((a,b)=>a.t-b.t);
  return {...common,status:'tir',exitAngleDeg:null,deviationDeg:null,emergentDirection:null,reflectedDirection,reflectedUntil:reflectedHits[0]?.point??null};
 }
 const e=Math.asin(Math.max(-1,Math.min(1,s)));
 return {...common,status:'transmitted',exitAngleDeg:deg(e),deviationDeg:deg(i+e-A),emergentDirection:unit(g.half-e),reflectedDirection:null,reflectedUntil:null};
}
/** Fixed planar receiver, oriented perpendicular to a transmitted reference
 * ray (the optical bench screen rotates with that collimated reference).
 * Lengths in prism-height units; only the central fan hits are recorded. */
export function screenForRays(rays:readonly PrismRay[],distance:number){
 const passing=rays.filter(r=>r.emergentDirection!==null);
 const reference=passing.reduce<PrismRay|null>((best,r)=>!best||Math.abs(r.wavelengthNm-550)<Math.abs(best.wavelengthNm-550)?r:best,null);
 if(!reference?.emergentDirection)return null;
 const normal=reference.emergentDirection,tangent={x:-normal.y,y:normal.x};
 const center=add2(reference.exitPoint,mul2(normal,distance));
 const hits=passing.map(ray=>{
   const d=ray.emergentDirection!,s=dot2(sub2(center,ray.exitPoint),normal)/dot2(d,normal);
   if(!Number.isFinite(s)||s<=0)return null;
   const point=add2(ray.exitPoint,mul2(d,s)),lateral=dot2(sub2(point,center),tangent);
   return {ray,point,lateral,onScreen:Math.abs(lateral)<=.72};
 }).filter((v):v is NonNullable<typeof v>=>v!==null);
 return {reference,center,normal,tangent,hits,halfWidth:.72};
}
export function angularSpread(red:PrismRay,violet:PrismRay):number|null{
 return red.deviationDeg===null||violet.deviationDeg===null?null:Math.abs(violet.deviationDeg-red.deviationDeg);
}
