export function drawModern(ctx: CanvasRenderingContext2D, id: string, t: number): void {
  const ink = '#b8ccdf';
  const blue = '#168bd2';
  const teal = '#13a99a';
  const gold = '#f2a928';
  const p = t * 2.4;

  const line = (x1: number, y1: number, x2: number, y2: number, color = ink, width = 3): void => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.stroke();
  };

  const circle = (x: number, y: number, r: number, fill: string, stroke = ink): void => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  };

  ctx.save();
  ctx.lineJoin = 'round';

  if (id === 'prism') {
    ctx.fillStyle = '#111629';
    ctx.fillRect(0,0,330,150);
    ctx.beginPath();
    ctx.moveTo(152,18);
    ctx.lineTo(88,130);
    ctx.lineTo(216,130);
    ctx.closePath();
    ctx.fillStyle='#b6d9ff33';
    ctx.fill();
    ctx.strokeStyle='#d4e6ff';
    ctx.lineWidth=2;
    ctx.stroke();
    const y = 104 + Math.sin(t)*19;
    line(0,y,120,74,'white');
    for(let i=0;i<30;i++){
      const c = `hsl(${i*9} 100% 60%)`;
      line(120,74,184,74+i*.12,c,1);
      line(184,74+i*.12,330,172-y+i*1.8,c,2.4);
    }
  } else if (id === 'optics') {
    const objectX = 70 + 15 * Math.sin(p);
    const distance = 165 - objectX;
    const imageDistance = 1 / (1 / 43 - 1 / distance);
    const imageX = 165 + imageDistance;
    const imageY = 76 + 30 * imageDistance / distance;
    line(30, 76, 300, 76, '#8bb4c7', 2);
    ctx.beginPath();
    ctx.ellipse(165, 76, 12, 48, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#27485e';
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.stroke();
    line(objectX, 76, objectX, 46, gold, 5);
    line(objectX, 46, objectX - 7, 56, gold, 4);
    line(objectX, 46, objectX + 7, 56, gold, 4);
    line(objectX, 46, 165, 46, blue, 2);
    line(165, 46, imageX, imageY, blue, 2);
    line(objectX, 46, imageX, imageY, teal, 2);
    line(imageX, 76, imageX, imageY, ink, 3);
    line(imageX, imageY, imageX - 6, imageY - 8, ink, 3);
    line(imageX, imageY, imageX + 6, imageY - 8, ink, 3);
  } else if (id === 'refraction') {
    const impactY = 83;
    const swing = Math.sin(p) * 8;
    ctx.fillStyle = '#27485e';
    ctx.fillRect(48, impactY, 234, 49);
    line(48, impactY, 282, impactY, blue, 3);
    line(165, 39, 165, 132, '#7895a6', 1.5);
    line(90 + swing, 35, 165, impactY, gold, 3);
    line(165, impactY, 195 - swing * 0.2, 120, teal, 3);
    circle(165, impactY, 4, gold);
    circle(90 + swing, 35, 4, gold, 'transparent');
  } else if (id === 'diffraction') {
    const spread = 9 + (Math.sin(p) + 1) * 5;
    line(98, 32, 98, 121, ink, 7);
    for (let y = 39; y < 120; y += 12) {
      line(94, y, 102, y, '#fff', 2);
    }
    circle(53, 77, 14, gold);
    line(67, 77, 98, 77, gold, 4);
    line(210, 35, 210, 120, ink, 4);
    for (let i = -3; i <= 3; i += 1) {
      const y = 77 + i * spread;
      line(101, 77, 210, y, i === 0 ? blue : teal, 2.4);
      circle(210, y, 3, i === 0 ? gold : blue);
    }
  } else if (id === 'photoelectric') {
    ctx.fillStyle = '#28435b';
    ctx.fillRect(127, 41, 76, 76);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.strokeRect(127, 41, 76, 76);
    line(138, 107, 138, 52, teal, 5);
    line(192, 52, 192, 107, gold, 5);
    for (let i = 0; i < 4; i += 1) {
      const y = 58 + i * 14;
      const x = 144 + ((t * 65 + i * 17) % 43);
      line(57, y, 130, y, blue, 2.4);
      circle(x, y, 4, gold);
      line(x + 5, y, 192, y, teal, 1.5);
    }
    line(137, 125, 192, 125, ink, 2);
    circle(164, 125, 4, blue);
  } else if (id === 'spectra') {
    const electronAngle = p;
    circle(165, 77, 30, '#514636');
    circle(165, 77, 13, blue);
    circle(165 + Math.cos(electronAngle) * 48, 77 + Math.sin(electronAngle) * 48, 6, gold);
    line(77, 125, 253, 125, ink, 3);
    [104, 132, 164, 201, 235].forEach((x, i) => {
      const height = [19, 32, 25, 39, 16][i];
      const phase = Math.max(0, Math.sin(p + i * 0.8));
      line(x, 125, x, 125 - height * (0.45 + phase * 0.55), i % 2 === 0 ? blue : teal, 5);
    });
  } else if (id === 'radioactive-decay') {
    const emitted = (t * 1.4) % 1;
    circle(165, 77, 31, '#2c4b56');
    circle(165, 77, 13, gold);
    for (let i = 0; i < 6; i += 1) {
      const angle = i * Math.PI / 3;
      const distance = 30 + ((emitted + i / 6) % 1) * 47;
      const x = 165 + Math.cos(angle) * distance;
      const y = 77 + Math.sin(angle) * distance;
      circle(x, y, 4, i % 2 === 0 ? blue : teal, 'transparent');
    }
    line(72, 128, 258, 128, ink, 2);
    for (let i = 0; i < 12; i += 1) {
      const alive = i < 12 - Math.floor((t * 1.2) % 9);
      circle(84 + i * 14, 128, 3, alive ? blue : '#526277', 'transparent');
    }
  } else if (id === 'astronomy') {
    const angle = p + 0.45 * Math.sin(p);
    const a = 78;
    const b = 62;
    const focus = Math.sqrt(a * a - b * b);
    const x = a * Math.cos(angle);
    const y = b * Math.sin(angle);
    ctx.save();
    ctx.translate(165, 77);
    ctx.rotate(-0.18);
    ctx.beginPath();
    ctx.ellipse(0, 0, a, b, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#80b7ca';
    ctx.lineWidth = 2;
    ctx.stroke();
    circle(-focus, 0, 15, gold);
    circle(x, y, 9, blue);
    line(-focus, 0, x, y, teal, 1.5);
    ctx.restore();
  } else if (id === 'eclipses') {
    const moonX = 165 + 78 * Math.sin(t * 0.85);
    ctx.shadowColor = '#f5ad27';
    ctx.shadowBlur = 36;
    circle(165, 75, 43, gold, '#ffcb56');
    ctx.shadowBlur = 0;
    circle(moonX, 75, 40, ink);
    circle(moonX - 12, 58, 8, '#244563', 'transparent');
    circle(moonX + 14, 85, 11, '#244563', 'transparent');
  }
  ctx.restore();
}
