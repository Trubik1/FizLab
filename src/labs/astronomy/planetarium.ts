/** Offline planetarium renderer. World-space vectors in a right-handed XYZ
 * frame are projected through a movable camera. Orbital/observer models remain
 * independent of view parameters and the pedagogically enlarged body meshes. */
export type Vec3 = readonly [number,number,number];
export const add=(a:Vec3,b:Vec3):Vec3=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
export const sub=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
export const dot=(a:Vec3,b:Vec3):number=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const norm=(v:Vec3):Vec3=>{const l=Math.hypot(...v)||1;return [v[0]/l,v[1]/l,v[2]/l];};
const rad=(d:number)=>d*Math.PI/180;
export interface Camera { yaw:number; elevation:number; zoom:number; top:boolean; }
export const ORBIT_CAMERA:Camera={yaw:22,elevation:37,zoom:1,top:false};
export const ECLIPSE_CAMERA:Camera={yaw:-26,elevation:38,zoom:1,top:false};
export interface ScreenPoint { x:number; y:number; depth:number; magnification:number; }
interface Framing {width:number;height:number;centerX:number;centerY:number;paddingX:number;paddingY:number}
export function projector(camera:Camera, bounds: readonly Vec3[], frame:Framing) {
  const az=rad(camera.top?0:camera.yaw),el=rad(camera.top?90:camera.elevation);
  const right:Vec3=[Math.cos(az),-Math.sin(az),0];
  const up:Vec3=[Math.sin(az)*Math.sin(el),Math.cos(az)*Math.sin(el),Math.cos(el)];
  const forward:Vec3=[-Math.sin(az)*Math.cos(el),-Math.cos(az)*Math.cos(el),Math.sin(el)];
  const dist=3.8;
  const raw=(p:Vec3)=>{
    const depth=dot(p,forward);
    const m=camera.top?1:dist/Math.max(.4,dist-depth);
    return {x:dot(p,right)*m,y:-dot(p,up)*m,depth,magnification:m};
  };
  const pts=bounds.map(raw);
  const xMin=Math.min(...pts.map(p=>p.x)),xMax=Math.max(...pts.map(p=>p.x)),yMin=Math.min(...pts.map(p=>p.y)),yMax=Math.max(...pts.map(p=>p.y));
  const pxPerUnit=Math.min((frame.width-2*frame.paddingX)/Math.max(.2,xMax-xMin),(frame.height-2*frame.paddingY)/Math.max(.25,yMax-yMin))*camera.zoom;
  const ox=(xMin+xMax)/2,oy=(yMin+yMax)/2;
  const project=(p:Vec3):ScreenPoint=>{const v=raw(p);return {x:frame.centerX+(v.x-ox)*pxPerUnit,y:frame.centerY+(v.y-oy)*pxPerUnit,depth:v.depth,magnification:v.magnification};};
  const viewVector=(v:Vec3):Vec3=>[dot(v,right),dot(v,up),dot(v,forward)];
  return {project,viewVector,pxPerUnit,right,up,forward};
}
export type Material='earth'|'moon'|'sun'|'rock';
const saturate=(x:number)=>Math.max(0,Math.min(1,x));
const fract=(x:number)=>x-Math.floor(x);
function random3(x:number,y:number,z:number,s:number){
  let n=Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(z,2147483647)^Math.imul(s,1274126177);
  n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;
}
function noise(x:number,y:number,z:number,s:number){
  const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z);
  let a=fract(x),b=fract(y),c=fract(z);a=a*a*(3-2*a);b=b*b*(3-2*b);c=c*c*(3-2*c);
  const m=(u:number,v:number,t:number)=>u+(v-u)*t;
  const z0=m(m(random3(X,Y,Z,s),random3(X+1,Y,Z,s),a),m(random3(X,Y+1,Z,s),random3(X+1,Y+1,Z,s),a),b);
  const z1=m(m(random3(X,Y,Z+1,s),random3(X+1,Y,Z+1,s),a),m(random3(X,Y+1,Z+1,s),random3(X+1,Y+1,Z+1,s),a),b);
  return m(z0,z1,c);
}
function terrain(x:number,y:number,z:number,seed:number){
  let f=2.4,a=.57,sum=0,weight=0;
  for(let i=0;i<5;i++){sum+=a*noise(x*f+13,y*f+27,z*f+9,seed+i);weight+=a;f*=2.08;a*=.49;}
  return sum/weight;
}
interface Texture { pixels:Uint8ClampedArray; width:number;height:number }
const textureCache=new Map<Material,Texture>();
function texture(material:Material):Texture {
  const found=textureCache.get(material);if(found)return found;
  const width=384,height=192,pixels=new Uint8ClampedArray(width*height*4);
  for(let iy=0;iy<height;iy++){
    const latitude=(iy/(height-1)-.5)*Math.PI;
    const sy=Math.sin(latitude),r=Math.cos(latitude);
    for(let ix=0;ix<width;ix++){
      const lon=(ix/width)*2*Math.PI-Math.PI,x=r*Math.cos(lon),z=r*Math.sin(lon),y=sy;
      const base=terrain(x,y,z,17),fine=noise(x*55,y*55,z*55,9),v=terrain(x+2.7,y+.5,z-.8,39);
      let R:number,G:number,B:number,water=0;
      if(material==='earth'){
        const geography=base+.075*(Math.sin(lon*1.7+sy*1.8)+Math.sin(lon*3.1-sy*5)*.5);
        const ice=Math.abs(y)>.86+.04*(fine-.5);
        if(geography<.49&&!ice){
          const shallow=saturate((geography-.43)*12);
          R=12+11*shallow;G=40+62*shallow;B=78+74*shallow;water=1;
        }else{
          const lush=saturate((1-Math.abs(y))*.8+v-.32),alt=saturate((geography-.5)*5);
          R=65+alt*88-lush*26;G=76+lush*58+alt*12;B=38+alt*49-lush*7;
          if(ice){R=208;G=223;B=228;}else if(Math.abs(y)<.42&&v<.41){R=167;G=138;B=82;}
        }
        const cloud=saturate((terrain(x*2.4+7,y*2.4,z*2.4,83)-.56)*4.2);
        R=R*(1-cloud)+242*cloud;G=G*(1-cloud)+247*cloud;B=B*(1-cloud)+249*cloud;
        water*=1-cloud;
      }else if(material==='moon'||material==='rock'){
        const dark=base*.64+v*.22+fine*.14;
        const grooves=terrain(x*4,y*4,z*4,material==='moon'?61:96);
        const ridges=(.48-grooves)*55;
        const shade=material==='moon'?96+dark*125+ridges:76+dark*105+ridges;
        R=shade*(material==='moon'?1:1.11);G=shade*.97;B=shade*(material==='moon'?.91:.80);
      }else{
        const cell=noise(x*66,y*66,z*66,119),network=terrain(x*8,y*8,z*8,131);
        R=255;G=175+cell*48+network*21;B=76+cell*64+network*26;
      }
      const i=(iy*width+ix)*4;
      pixels[i]=R;pixels[i+1]=G;pixels[i+2]=B;pixels[i+3]=Math.round(water*255);
    }
  }
  const result={pixels,width,height};textureCache.set(material,result);return result;
}
interface SphereConfig { material:Material;light:Vec3; yaw?:number; pitch?:number; ambient?:number; }
interface CachedSphere {key:string;canvas:HTMLCanvasElement}
const lastSphere=new Map<string,CachedSphere>();
/** Ray–sphere intersection on the front hemisphere; evaluate surface normals,
 * spherical texture coordinates, Lambert diffuse, ocean specular and atmosphere.
 * Lighting is view-relative, not painted as a screen-space gradient. */
export function drawSphere(c:CanvasRenderingContext2D,x:number,y:number,r:number,config:SphereConfig,id:string=config.material) {
  const tex=texture(config.material);
  const light=norm(config.light);
  const quant=(v:number)=>Math.round(v*30)/30;
  const yaw=Math.round((config.yaw??0)/3)*3,pitch=Math.round((config.pitch??0)/3)*3;
  const ambient=config.ambient??(config.material==='earth'?.09:.07);
  const d=Math.min(220,Math.max(64,Math.round(r*2.6/8)*8));
  const key=[config.material,d,...light.map(quant),yaw,pitch,ambient].join('|');
  let cached=lastSphere.get(id);
  if(cached?.key!==key){
    const canvas=document.createElement('canvas');canvas.width=d;canvas.height=d;
    const g=canvas.getContext('2d')!,im=g.createImageData(d,d);
    const ca=Math.cos(rad(yaw)),sa=Math.sin(rad(yaw)),cp=Math.cos(rad(pitch)),sp=Math.sin(rad(pitch));
    for(let iy=0;iy<d;iy++)for(let ix=0;ix<d;ix++){
      const nx=(ix+.5)/d*2-1,ny=1-(iy+.5)/d*2,rho=nx*nx+ny*ny;
      if(rho>1)continue;
      const nz=Math.sqrt(1-rho),wrx=nx,wry=ny*cp-nz*sp,wrz=ny*sp+nz*cp;
      const tx=wrx*ca-wrz*sa,ty=wry,tz=wrx*sa+wrz*ca;
      const u=fract(Math.atan2(tz,tx)/(2*Math.PI)+.5),v=Math.asin(Math.max(-1,Math.min(1,ty)))/Math.PI+.5;
      const j=(Math.round(v*(tex.height-1))*tex.width+Math.min(tex.width-1,Math.floor(u*tex.width)))*4;
      const ndl=nx*light[0]+ny*light[1]+nz*light[2];
      const diffuse=Math.max(0,ndl);
      let R:number,G:number,B:number;
      if(config.material==='sun'){
        const limb=.63+.37*Math.sqrt(nz);
        R=tex.pixels[j]*limb;G=tex.pixels[j+1]*limb;B=tex.pixels[j+2]*limb;
      }else{
        const illumination=ambient+(1-ambient)*Math.pow(diffuse,.73);
        R=tex.pixels[j]*illumination;G=tex.pixels[j+1]*illumination;B=tex.pixels[j+2]*illumination;
        if(config.material==='earth'){
          const spec=tex.pixels[j+3]/255*Math.pow(Math.max(0,2*ndl*nz-light[2]),28)*105;
          const air=Math.pow(1-nz,3.5)*Math.max(0,ndl+.08)*112;
          R+=spec+air*.38;G+=spec+air*.9;B+=spec+air*1.35;
        }
      }
      const i=(iy*d+ix)*4;im.data[i]=R;im.data[i+1]=G;im.data[i+2]=B;
      im.data[i+3]=Math.min(255,(1-Math.sqrt(rho))*d*128);
    }
    g.putImageData(im,0,0);cached={key,canvas};lastSphere.set(id,cached);
  }
  c.drawImage(cached.canvas,x-r,y-r,r*2,r*2);
}
export function starHalo(c:CanvasRenderingContext2D,x:number,y:number,r:number){
  const halo=c.createRadialGradient(x,y,r*.7,x,y,r*2.35);
  halo.addColorStop(0,'rgba(255,222,143,.58)');halo.addColorStop(.35,'rgba(243,151,51,.24)');halo.addColorStop(1,'rgba(244,151,51,0)');
  c.fillStyle=halo;c.fillRect(x-r*2.35,y-r*2.35,r*4.7,r*4.7);
}
