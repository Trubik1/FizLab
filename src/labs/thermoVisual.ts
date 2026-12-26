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
