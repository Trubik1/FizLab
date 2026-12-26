// Presentation helpers for the mechanical school-lab instruments.
// All dimensions are drawing coordinates; they do not alter simulation state.
export function laboratoryBench(ctx: CanvasRenderingContext2D, width: number, height: number, benchY = height * .73) {
  const wall = ctx.createLinearGradient(0, 0, 0, benchY);
  wall.addColorStop(0, '#E7EDF1');
  wall.addColorStop(.65, '#F8FAFB');
  wall.addColorStop(1, '#EDF3F5');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, width, height);
  const light = ctx.createRadialGradient(width * .44, height * .35, 12, width * .45, height * .36, Math.max(width, height) * .64);
  light.addColorStop(0, 'rgba(255,255,255,.64)');
  light.addColorStop(1, 'rgba(194,207,213,.08)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, width, benchY);
  const bench = ctx.createLinearGradient(0, benchY, 0, height);
  bench.addColorStop(0, '#D5DFE4'); bench.addColorStop(.32, '#E3E9EC'); bench.addColorStop(1, '#C9D5DC');
  ctx.fillStyle = bench;
  ctx.fillRect(0, benchY, width, height - benchY);
  ctx.fillStyle = 'rgba(89,116,128,.14)'; ctx.fillRect(0, benchY, width, 1);
  ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(0, benchY + 1, width, 2);
}

export function contactShadow(ctx: CanvasRenderingContext2D, x:number,y:number,rx:number,ry:number, opacity=.18) {
  if (rx <= 0 || ry <= 0) return;
  ctx.save(); ctx.translate(x,y); ctx.scale(rx,ry);
  const shadow=ctx.createRadialGradient(0,0,0,0,0,1);
  shadow.addColorStop(0,`rgba(25,47,56,${opacity})`);
  shadow.addColorStop(.7,`rgba(25,47,56,${opacity * .58})`);
  shadow.addColorStop(1,'rgba(25,47,56,0)');
  ctx.fillStyle=shadow;ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.fill();ctx.restore();
}

export function finishPlate(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number, colors:string[], radius=4, stroke='#42545D', vertical=true) {
  if(w <= 0 || h <= 0) return;
  const g=ctx.createLinearGradient(x,y,vertical?x:x+w,vertical?y+h:y);
  colors.forEach((c,i)=>g.addColorStop(i/Math.max(1,colors.length-1),c));
  ctx.fillStyle=g;ctx.strokeStyle=stroke;ctx.lineWidth=1;
  ctx.beginPath();ctx.roundRect(x,y,w,h,Math.min(radius,w/2,h/2));ctx.fill();ctx.stroke();
  if (w > 8 && h > 6) {
    ctx.strokeStyle='rgba(255,255,255,.42)';ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(x+radius,y+2);ctx.lineTo(x+w-radius,y+2);ctx.stroke();
  }
}
export const steelFinish=['#718590','#E9F2F5','#BBCAD1','#71838D'];
export const darkFinish=['#5B727C','#3F535D','#263A43'];
export const brassFinish=['#F5DFA7','#C1A06B','#947446'];

export function screwHead(ctx:CanvasRenderingContext2D,x:number,y:number,r:number) {
  const g=ctx.createRadialGradient(x-r*.3,y-r*.4,.1,x,y,r);
  g.addColorStop(0,'#F8FEFF');g.addColorStop(.46,'#C3D3D9');g.addColorStop(1,'#596B73');
  ctx.fillStyle=g;ctx.strokeStyle='#53666F';ctx.lineWidth=.7;
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.strokeStyle='#586B73';ctx.lineWidth=.9;ctx.beginPath();ctx.moveTo(x-r*.6,y+r*.36);ctx.lineTo(x+r*.6,y-r*.36);ctx.stroke();
}

export function digitalGauge(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,label:string,value:string,accent='#80C1AA') {
  finishPlate(ctx,x,y,w,h,['#465D68','#263C47','#1C3038'],7,'#354B56');
  ctx.fillStyle=accent;ctx.beginPath();ctx.arc(x+w-9,y+9,2.3,0,Math.PI*2);ctx.fill();
  ctx.textAlign='left';ctx.textBaseline='middle';ctx.font='700 9px system-ui,sans-serif';ctx.fillStyle='#D8E5EA';
  ctx.fillText(label,x+8,y+11, w-22);
  finishPlate(ctx,x+7,y+20,w-14,h-27,['#CFDBD9','#EEF4ED','#CFDDD9'],3,'#1A333F');
  ctx.font=`700 ${w<122?12:15}px ui-monospace,Consolas,monospace`;ctx.fillStyle='#253E45';ctx.textAlign='center';
  ctx.fillText(value,x+w/2,y+20+(h-27)/2,w-20);
  ctx.textBaseline='alphabetic';
}

export function footedStand(ctx:CanvasRenderingContext2D,rodX:number,topY:number,bottomY:number,armEndX:number,baseW=94) {
  contactShadow(ctx,rodX+baseW*.15,bottomY+8,baseW*.72,12,.23);
  finishPlate(ctx,rodX-baseW*.4,bottomY-7,baseW,15,darkFinish,4);
  finishPlate(ctx,rodX-5,topY,bottomY-topY>0?10:0,bottomY-topY,steelFinish,3,'#657B86',false);
  finishPlate(ctx,rodX,topY-3,armEndX-rodX,8,steelFinish,2);
  finishPlate(ctx,rodX-8,topY-8,16,18,darkFinish,4);
  screwHead(ctx,rodX,topY+1,3.2);
}

export function engravedWeight(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number, text:string,metal:'warm'|'cool'|'green'='warm') {
  const colors = metal==='warm'?['#E4CD99','#C7AA72','#90754B','#BBA16D']
    :metal==='green'?['#AEC6B9','#718F81','#42675A','#7C9C8F']:['#D8E4E9','#9AAFB8','#5E7884','#92A6B0'];
  finishPlate(ctx,x+w*.18,y-5,w*.64,7,colors,2,'#53646C',false);
  finishPlate(ctx,x,y,w,h,colors,Math.min(6,w*.15),'#51666F',false);
  ctx.fillStyle='rgba(32,51,60,.25)';ctx.fillRect(x+1,y+h-4,w-2,3);
  if(w >= 30 && h >= 22) {
    const plaqueWidth=w-5;
    finishPlate(ctx,x+(w-plaqueWidth)/2,y+h*.38,plaqueWidth,Math.min(18,h*.51),['#F0F4F0','#D8E1DB'],3,'#778C8C');
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 10.5px system-ui,sans-serif';ctx.fillStyle='#203641';
    ctx.fillText(text,x+w/2,y+h*.38+Math.min(18,h*.51)/2,plaqueWidth-2);
    ctx.textBaseline='alphabetic';
  }
}

export function containedText(ctx:CanvasRenderingContext2D, text:string,x:number,y:number,width:number) {
  const tw=ctx.measureText(text).width;
  ctx.fillText(text, Math.max(5,Math.min(width-tw-5,x)),y);
}
