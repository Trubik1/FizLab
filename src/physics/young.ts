/** Fraunhofer interference of two identical coherent rectangular slits. */
export const YOUNG_SLIT_WIDTH_UM = 25;
export interface YoungParams {
  wavelengthNm: number;
  separationMm: number;
  distanceM: number;
  slitWidthUm?: number;
}
export interface YoungResult {
  spacingMm: number;
  firstMaximumMm: number;
  envelopeFirstMinimumMm: number;
}
const sinc = (x:number):number => Math.abs(x)<1e-9 ? 1 : Math.sin(x)/x;
function units(p:YoungParams) {
  return { wavelength: p.wavelengthNm*1e-9, separation:p.separationMm*1e-3, distance:p.distanceM, width:(p.slitWidthUm??YOUNG_SLIT_WIDTH_UM)*1e-6 };
}

/** Small-angle centre-to-centre spacing; the exact order uses sin(theta). */
export function computeYoung(p:YoungParams): YoungResult {
  const { wavelength,separation,distance,width }=units(p);
  const envelopeSin=wavelength/width;
  return {
    spacingMm:wavelength*distance/separation*1000,
    firstMaximumMm:youngOrderPositionMm(p,1)??Infinity,
    envelopeFirstMinimumMm: envelopeSin<1?distance*Math.tan(Math.asin(envelopeSin))*1000:Infinity,
  };
}
/** Position on the observation screen with path phase 2*pi*order. */
export function youngOrderPositionMm(p:YoungParams,order:number):number|null {
  const {wavelength,separation,distance}=units(p);
  const s=order*wavelength/separation;
  return Math.abs(s)<1?1000*distance*Math.tan(Math.asin(s)):null;
}
export function youngIntensity(p:YoungParams,xMm:number):number {
  const {wavelength,separation,distance,width}=units(p);
  const x=xMm*1e-3,s=x/Math.hypot(distance,x);
  const alpha=Math.PI*separation*s/wavelength,beta=Math.PI*width*s/wavelength;
  return (sinc(beta)*Math.cos(alpha))**2;
}
/**
 * Actual bright peak close to order m, including the slow envelope shift.
 * This search is limited to that order's lobe, between adjacent dark fringes.
 */
export function youngBrightPeak(p:YoungParams,order:number):{xMm:number;intensity:number}|null {
  if(order===0)return {xMm:0,intensity:1};
  const lo=youngOrderPositionMm(p,order-.5),hi=youngOrderPositionMm(p,order+.5);
  if(lo===null||hi===null)return null;
  let a=lo,b=hi;
  for(let i=0;i<45;i++){
    const m1=(2*a+b)/3,m2=(a+2*b)/3;
    if(youngIntensity(p,m1)<youngIntensity(p,m2))a=m1;else b=m2;
  }
  const xMm=(a+b)/2;
  return {xMm,intensity:youngIntensity(p,xMm)};
}
/** Lambda from two measured orders in the school's small-angle approximation. */
export function estimateYoungWavelengthNm(a:{order:number;xMm:number},b:{order:number;xMm:number},separationMm:number,distanceM:number):number|null {
  const n=b.order-a.order;
  if(n===0||distanceM<=0||separationMm<=0)return null;
  return (b.xMm-a.xMm)/n*separationMm/distanceM*1000;
}
