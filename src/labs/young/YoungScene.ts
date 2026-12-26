import { background, beam, box, camera, corners, cylinder, fillPoly, label, line, mesh, type Face,type V3 } from '../optical3d/project';
import { youngIntensity,type YoungParams } from '../../physics/young';

export const SCREEN_HALF_MM=30;
export const lightRGB=(nm:number):[number,number,number] => {
  if(nm<430)return [147,106,255];
  if(nm<480)return [74,150,251];
  if(nm<500)return [54,212,227];
  if(nm<565)return [77,232,124];
  if(nm<590)return [251,224,78];
  if(nm<620)return [255,161,67];
  return [255,77,65];
};
export function stripeColor(nm:number,I:number):string {
  const [r,g,b]=lightRGB(nm);
  // A black level and nonlinear human-perception display transform, not
  // a change to the underlying photometric profile.
  const q=Math.max(0,Math.min(1,I))**.72;
  return `rgb(${Math.round(8+q*(r-8))},${Math.round(16+q*(g-16))},${Math.round(23+q*(b-23))})`;
}
interface SceneOpts { params:YoungParams; showRays:boolean; reticleMm:number; }

export function drawYoungRig(ctx:CanvasRenderingContext2D,w:number,h:number,{params,showRays,reticleMm}:SceneOpts) {
  background(ctx,w,h);
  // Station is spatial, but the microscopic slit gap is enlarged and the
  // long propagation distance compressed. Metrology is on the calibrated
  // frontal screen below, never derived from these illustrative positions.
  const X=40+params.distanceM*35,left=-40,right=X+11,mid=(left+right)/2,axisZ=17;
  const mobile=w<500;
  const eye:V3=[mid-X*.85-43,-X*.92-62,Math.max(80,X*.80)],bounds=[...corners([left,-38,-5],[right,38,0]),...corners([X,-32,4],[X+3,32,43]),...corners([-40,-10,7],[3,10,27])];
  const c=camera(eye,[mid,0,13],bounds,w,h,mobile?8:17,23);
  const xyz=(x:number,y=0,z=axisZ):V3=>[x,y,z];
  const steel:[number,number,number]=[154,174,184],black:[number,number,number]=[33,51,63],dark:[number,number,number]=[63,82,93];
  const rgb=lightRGB(params.wavelengthNm),color=`rgb(${rgb.join(',')})`;
  mesh(ctx,c,box([left,-38,-4],[right,38,0],[62,82,94],1,'#819aa5'));
  fillPoly(ctx,c,[xyz(left,-38,.04),xyz(right,-38,.04),xyz(right,38,.04),xyz(left,38,.04)],'#405461','#a3b3ba',.8);
  const step=mobile?12:8;
  for(let x=left+5;x<right-4;x+=step)for(let y=-32;y<=32;y+=8){
    const q=c.project(xyz(x,y,.08));ctx.fillStyle='#253a46';ctx.beginPath();ctx.ellipse(q.x,q.y,mobile?.85:1.2,mobile?.6:.8,0,0,Math.PI*2);ctx.fill();
  }
  for(const y of [-6,6]){
    mesh(ctx,c,box([left+3,y-1.7,0],[right-4,y+1.7,2],steel,1,'#5d7583'));
    line(ctx,c,[xyz(left+4,y,2.04),xyz(right-5,y,2.04)],'#d6e7ec',.8);
  }
  const post=(x:number,z:number,wide=8):Face[]=>[
    ...box([x-4,-wide,2],[x+4,wide,4.7],dark,1,'#7b929e'),
    ...cylinder([x,0,4.7],[x,0,z],1.2,steel,18),
    ...cylinder([x,0,z-3],[x,0,z],2.1,black,16),
    ...cylinder([x,-wide+.9,4.6],[x,-wide+.9,6.8],1.5,steel,14),
  ];
  // Observation screen first so rays, plate and emitter can occlude naturally.
  for(const y of [-25,25]){
    mesh(ctx,c,box([X-5,y-3,0],[X+8,y+3,2],dark,1,'#78909b'));
    mesh(ctx,c,box([X+1,y-1.3,2],[X+3,y+1.3,27],steel));
  }
  mesh(ctx,c,box([X+.03,-32,4],[X+2.5,32,43],dark,1,'#c0d1d6'));
  fillPoly(ctx,c,[xyz(X,-30,7),xyz(X,30,7),xyz(X,30,40),xyz(X,-30,40)],'#07131f','#cadddf',1.1);
  // Actual intensity sampled across the calibrated 60 mm width of the screen.
  const n=360;
  for(let i=0;i<n;i++){
    const a=-SCREEN_HALF_MM+2*SCREEN_HALF_MM*i/n,b=-SCREEN_HALF_MM+2*SCREEN_HALF_MM*(i+1)/n;
    fillPoly(ctx,c,[xyz(X-.03,a,10),xyz(X-.03,b+.02,10),xyz(X-.03,b+.02,37),xyz(X-.03,a,37)],stripeColor(params.wavelengthNm,youngIntensity(params,(a+b)/2)));
  }
  for(let i=-30;i<=30;i+=5)line(ctx,c,[xyz(X-.045,i,7.3),xyz(X-.045,i,i%10===0?9.4:8.4)],'#c5d6dc',i%10===0?1:.65);
  line(ctx,c,[xyz(X-.05,reticleMm,7.2),xyz(X-.05,reticleMm,39.8)],'#f5f9fd',1,true);

  // Two actual holes in a black metal slit plate: the three solid strips leave
  // two narrow apertures. Their separation is exaggerated for readability.
  const gap=1.5+params.separationMm*4.5, opening=.57;
  const slitPlate:Face[]=[
    ...box([-.75,-10,6],[.75,-9,30],steel),
    ...box([-.75,9,6],[.75,10,30],steel),
    ...box([-.75,-9,6],[.75,9,7.7],steel),
    ...box([-.75,-9,28.3],[.75,9,30],steel),
    ...box([-.48,-9,7.7],[.48,-gap/2-opening/2,28.3],black),
    ...box([-.48,-gap/2+opening/2,7.7],[.48,gap/2-opening/2,28.3],black),
    ...box([-.48,gap/2+opening/2,7.7],[.48,9,28.3],black),
  ];
  if(showRays){
    const spread=14;
    for(const side of [-1,1]){
      const slit=xyz(0,side*gap/2);
      for(const y of [-spread,0,spread]){
        // Wave illumination is schematic, interference is computed on screen.
        ctx.save();ctx.globalAlpha=.14;line(ctx,c,[slit,xyz(X,y,19)],color,1.1);ctx.restore();
      }
    }
  }
  mesh(ctx,c,post(0,8));mesh(ctx,c,slitPlate);
  // Highlight the open slits where the coherent incident light passes through.
  for(const sign of [-1,1])line(ctx,c,[xyz(-.49,sign*gap/2,10),xyz(-.49,sign*gap/2,26)],color,1.45);
  // The same beam simultaneously illuminates both openings.
  if(showRays){
    fillPoly(ctx,c,[xyz(-14,-3,axisZ),xyz(0,-gap/2-opening/2,axisZ),xyz(0,gap/2+opening/2,axisZ),xyz(-14,3,axisZ)],`rgba(${rgb.join(',')},.15)`);
    beam(ctx,c,xyz(-14,-1.2),xyz(-.52,-gap/2),color,1.4);
    beam(ctx,c,xyz(-14,1.2),xyz(-.52,gap/2),color,1.4);
  }
  mesh(ctx,c,post(-25,14));
  mesh(ctx,c,cylinder(xyz(-37),xyz(-15.8),4.5,steel,28));
  for(let j=0;j<6;j++)mesh(ctx,c,cylinder(xyz(-34+j*1.8),xyz(-33.4+j*1.8),4.7,black,24));
  mesh(ctx,c,cylinder(xyz(-18),xyz(-14),4.85,dark,28));
  mesh(ctx,c,cylinder(xyz(-14),xyz(-13.88),2.65,black,28));
  mesh(ctx,c,cylinder(xyz(-13.88),xyz(-13.8),1.13,rgb,24));
  const lamp=c.project(xyz(-25,0,26)),plate=c.project(xyz(0,0,31)),screen=c.project(xyz(X,0,44));
  label(ctx,w,'Источник',lamp.x,Math.max(15,lamp.y-9),{back:true,size:mobile?10:12});
  label(ctx,w,'Две щели',plate.x,Math.max(15,plate.y-8),{back:true,size:mobile?10:12});
  label(ctx,w,'Экран',screen.x,Math.max(15,screen.y-8),{back:true,size:mobile?10:12});
}
