/** A coherent, monochromatic linear scalar surface-wave model.
 * Coordinates are centimetres; elevation is measured in units of one source's
 * amplitude A. Reflected waves, attenuation and nonlinear breaking are omitted.
 */
export const TANK_WIDTH=240;
export const TANK_HEIGHT=140;
export const WALL_X=116;
export type WaveMode='single'|'double'|'slit';
export interface Point {x:number;y:number}
export interface WaveParams {mode:WaveMode;wavelength:number;sources:readonly [Point,Point];opening:number}
export interface ComplexAmplitude {real:number;imag:number}
export const DEFAULT_SOURCES:readonly [Point,Point]=[{x:44,y:43},{x:44,y:97}];
export const TAU=2*Math.PI;
export function clampSource(p:Point,mode:WaveMode):Point {
  return {x:Math.min(mode==='slit'?WALL_X-12:TANK_WIDTH-10,Math.max(10,p.x)),y:Math.min(TANK_HEIGHT-10,Math.max(10,p.y))};
}
export function phaseAt(r:number,wavelength:number):number{return TAU*r/wavelength;}
export function heightAt(c:ComplexAmplitude,phase:number):number{return c.real*Math.cos(phase)+c.imag*Math.sin(phase);}
export function combinedAmplitude(c:ComplexAmplitude):number{return Math.hypot(c.real,c.imag);}
export function periodSeconds(wavelength:number,speed:number):number{return wavelength/speed;}
/** Evenly spaced midpoint quadrature of the open aperture, with the incident phase
 * at each opening point. Normalized by aperture width, so this is a pattern
 * of relative amplitudes, not a prediction of transmitted total power.
 */
export function slitSamples(p:WaveParams){
  const n=Math.max(9,Math.ceil(p.opening/p.wavelength*5));
  const k=TAU/p.wavelength;
  return Array.from({length:n},(_,i)=>{
    const y=TANK_HEIGHT/2+((i+.5)/n-.5)*p.opening;
    const phase=k*Math.hypot(WALL_X-p.sources[0].x,y-p.sources[0].y);
    return {y,cos:Math.cos(phase),sin:Math.sin(phase)};
  });
}
export function amplitudeAt(p:WaveParams,x:number,y:number,aperture=slitSamples(p)):ComplexAmplitude{
  const k=TAU/p.wavelength;
  if(p.mode==='slit'&&x>=WALL_X){
    let real=0,imag=0;
    for(const a of aperture){
      const dx=x-WALL_X,dy=y-a.y,r=Math.hypot(dx,dy),t=k*r;
      const cr=Math.cos(t),si=Math.sin(t);
      real+=a.cos*cr-a.sin*si;imag+=a.sin*cr+a.cos*si;
    }
    return {real:real/aperture.length,imag:imag/aperture.length};
  }
  const s=p.sources[0],phase=k*Math.hypot(x-s.x,y-s.y);
  let real=Math.cos(phase),imag=Math.sin(phase);
  if(p.mode==='double'){
    const s2=p.sources[1],t=k*Math.hypot(x-s2.x,y-s2.y);
    real+=Math.cos(t);imag+=Math.sin(t);
  }
  return {real,imag};
}
export interface FieldGrid {
  width:number;height:number;real:Float32Array;imag:Float32Array;
  slopeReal:Float32Array;slopeImag:Float32Array;envelope:Uint8Array;
  amplitudeScale:number;
}
export function buildField(params:WaveParams,width:number,height:number):FieldGrid{
  const count=width*height,real=new Float32Array(count),imag=new Float32Array(count);
  const amplitudeScale=params.mode==='double'?2:1,aperture=slitSamples(params);
  const envelope=new Uint8Array(count),sx=TANK_WIDTH/width,sy=TANK_HEIGHT/height;
  for(let row=0;row<height;row++){
    const y=(row+.5)*sy,off=row*width;
    for(let col=0;col<width;col++){
      const i=off+col,x=(col+.5)*sx,c=amplitudeAt(params,x,y,aperture);
      real[i]=c.real;imag[i]=c.imag;
      envelope[i]=Math.round(255*Math.min(1,combinedAmplitude(c)/amplitudeScale));
    }
  }
  // Directional slope of the surface divided by kA. Central differences
  // retain geometric wave normals instead of blurring an image of circles.
  const slopeReal=new Float32Array(count),slopeImag=new Float32Array(count);
  const k=TAU/params.wavelength,dx=1/(2*sx*k*amplitudeScale),dy=1/(2*sy*k*amplitudeScale);
  for(let row=0;row<height;row++)for(let col=0;col<width;col++){
    const i=row*width+col,l=col>0?i-1:i,r=col<width-1?i+1:i,u=row>0?i-width:i,d=row<height-1?i+width:i;
    slopeReal[i]=.63*(real[r]-real[l])*dx-.77*(real[d]-real[u])*dy;
    slopeImag[i]=.63*(imag[r]-imag[l])*dx-.77*(imag[d]-imag[u])*dy;
  }
  return {width,height,real,imag,slopeReal,slopeImag,envelope,amplitudeScale};
}
