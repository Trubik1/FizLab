/** Procedural, offline astronomical textures. All disk radii and positions
 * are supplied by the caller; decorations never determine model geometry. */
function random(seed: number) {
  let n = seed >>> 0;
  return () => { n = (Math.imul(n, 1664525) + 1013904223) >>> 0; return n / 4294967296; };
}

export function makeSky(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d')!;
  const haze = c.createRadialGradient(width * .47, height * .43, 5, width * .5, height * .5, Math.max(width, height) * .72);
  haze.addColorStop(0, '#142a3e');
  haze.addColorStop(.55, '#0b1729');
  haze.addColorStop(1, '#050c18');
  c.fillStyle = haze;
  c.fillRect(0, 0, width, height);
  const rng = random(0x12ca);
  const count = Math.min(350, Math.round(width * height / 1600));
  for (let i=0;i<count;i++) {
    const x=rng()*width,y=rng()*height, a=.12+rng()*.48;
    const r = .3 + rng() ** 4 * 1.25;
    c.fillStyle = i%4===0 ? `rgba(172,208,243,${a})` : `rgba(236,243,250,${a})`;
    c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();
    if (r > 1.2) {
      c.strokeStyle=`rgba(180,215,255,${a*.28})`;
      c.beginPath();c.moveTo(x-3,y);c.lineTo(x+3,y);c.moveTo(x,y-3);c.lineTo(x,y+3);c.stroke();
    }
  }
  return canvas;
}

/** Height-map-like maria and crater relief, intentionally not a photographed Moon. */
export function makeMoon(): HTMLCanvasElement {
  const canvas=document.createElement('canvas'), d=224;
  canvas.width=d;canvas.height=d;
  const c=canvas.getContext('2d')!;
  c.fillStyle='#cfd3d4';c.fillRect(0,0,d,d);
  const rng=random(16431);
  for(let i=0;i<35;i++){
    const x=rng()*d,y=rng()*d,r=12+rng()*38;
    const g=c.createRadialGradient(x,y,1,x,y,r);
    g.addColorStop(0,i%3?'rgba(70,81,90,.27)':'rgba(255,247,221,.30)');
    g.addColorStop(1,'rgba(115,120,129,0)');c.fillStyle=g;
    c.fillRect(x-r,y-r,r*2,r*2);
  }
  for(let i=0;i<125;i++){
    const x=rng()*d,y=rng()*d,r=1+rng()**2*11;
    c.fillStyle='rgba(70,76,81,.18)';c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
    c.strokeStyle='rgba(255,250,229,.25)';c.lineWidth=Math.max(.6,r*.12);
    c.beginPath();c.arc(x-.3,y+.3,r,0,Math.PI);c.stroke();
    c.strokeStyle='rgba(56,63,71,.20)';c.beginPath();c.arc(x-.1,y-.2,r,Math.PI,Math.PI*2);c.stroke();
  }
  for(let i=0;i<2200;i++){
    const x=rng()*d,y=rng()*d;
    c.fillStyle=i%2?'rgba(35,40,45,.12)':'rgba(255,252,238,.24)';
    c.fillRect(x,y,.7+rng(),.7+rng());
  }
  const edge=c.createRadialGradient(d*.45,d*.43,d*.15,d/2,d/2,d*.5);
  edge.addColorStop(0,'rgba(15,23,40,0)');edge.addColorStop(.7,'rgba(15,23,40,.05)');edge.addColorStop(1,'rgba(15,23,40,.30)');
  c.fillStyle=edge;c.fillRect(0,0,d,d);
  return canvas;
}

export function makeSun(): HTMLCanvasElement {
  const d=180, canvas=document.createElement('canvas');canvas.width=d;canvas.height=d;
  const c=canvas.getContext('2d')!,r=d/2;
  const g=c.createRadialGradient(r,r,0,r,r,r);
  g.addColorStop(0,'#fff4b9');g.addColorStop(.47,'#ffd96c');g.addColorStop(.78,'#f8ae38');g.addColorStop(1,'#bc6325');
  c.fillStyle=g;c.fillRect(0,0,d,d);
  const rng=random(31025);
  for(let i=0;i<1400;i++){
    c.fillStyle=i%3===0?'rgba(131,63,20,.15)':'rgba(255,248,188,.17)';
    c.beginPath();c.ellipse(rng()*d,rng()*d,.65+rng()*1.6,.5+rng()*1.2,rng()*Math.PI,0,Math.PI*2);c.fill();
  }
  return canvas;
}
export function drawDisk(c: CanvasRenderingContext2D, texture: CanvasImageSource, x: number,y: number,r: number, brightness=1) {
  c.save();c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.clip();
  c.drawImage(texture,x-r,y-r,r*2,r*2);
  if(brightness < 1){c.fillStyle=`rgba(4,12,24,${1-brightness})`;c.fillRect(x-r,y-r,2*r,2*r);}
  c.restore();
}
/** Delicate halo, not part of the model's geometric disk. */
export function drawCorona(c: CanvasRenderingContext2D,x:number,y:number,r:number) {
  const g=c.createRadialGradient(x,y,r*.8,x,y,r*2.1);
  g.addColorStop(0,'rgba(255,245,205,.7)');g.addColorStop(.29,'rgba(255,225,160,.48)');g.addColorStop(.55,'rgba(190,218,241,.16)');g.addColorStop(1,'rgba(180,210,240,0)');
  c.fillStyle=g;c.beginPath();c.arc(x,y,r*2.1,0,Math.PI*2);c.fill();
  const rng=random(810);
  c.save();c.strokeStyle='rgba(255,244,214,.19)';c.lineWidth=.7;
  for(let i=0;i<24;i++) {
    const a=2*Math.PI*i/24, n=r*(1.25+.65*rng());
    c.beginPath();c.moveTo(x+r*.94*Math.cos(a),y+r*.94*Math.sin(a));c.quadraticCurveTo(x+r*1.22*Math.cos(a+.08),y+r*1.22*Math.sin(a+.08),x+n*Math.cos(a+.1),y+n*Math.sin(a+.1));c.stroke();
  }
  c.restore();
}
