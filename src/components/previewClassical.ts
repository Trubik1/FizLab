const TAU = Math.PI * 2;

function line(ctx: CanvasRenderingContext2D, points: [number, number][], color = '#b8ccdf', width = 4): void {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, stroke = '#b8ccdf'): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 3;
  ctx.stroke();
}

function rect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.strokeStyle = '#b8ccdf';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

export function drawClassical(ctx: CanvasRenderingContext2D, id: string, t: number): void {
  const wave = Math.sin(t * 2.3);
  const phase = (Math.sin(t * 1.7) + 1) / 2;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  switch (id) {
    case 'wave-interference':
      for (const x of [128, 202]) {
        for (let i = 0; i < 4; i++) {
          const radius = 5 + (t * 20 + i * 16) % 65;
          ctx.globalAlpha = 1 - radius / 72;
          circle(ctx, x, 75, radius, 'transparent', x < 165 ? '#0284c7' : '#0d9488');
        }
        ctx.globalAlpha = 1;
        circle(ctx, x, 75, 5, '#fbbf24');
      }
      break;
    case 'archimedes':
      rect(ctx, 95, 34, 140, 94, '#24485e');
      line(ctx, [[98, 72], [232, 72]], '#24a9c8', 3);
      ctx.save();
      ctx.translate(165, 63 + wave * 6);
      ctx.rotate(-.13);
      rect(ctx, -25, -20, 50, 40, '#e9a73b');
      ctx.restore();
      break;
    case 'hooke':
      line(ctx, [[130, 25], [200, 25]], '#b8ccdf', 7);
      {
        const end = 67 + phase * 20;
        const pts: [number, number][] = [[165, 27]];
        for (let y = 0; y < 8; y++) pts.push([165 + (y % 2 ? 13 : -13), 31 + y * ((end - 37) / 8)]);
        pts.push([165, end]);
        line(ctx, pts, '#22a6a1', 3);
        rect(ctx, 145, end, 40, 29, '#e9a73b');
      }
      break;
    case 'pendulum':
      {
        const angle = Math.sin(t * 2) * .48;
        const x = 165 + 82 * Math.sin(angle);
        const y = 25 + 82 * Math.cos(angle);
        line(ctx, [[165, 25], [x, y]], '#22a6a1', 4);
        circle(ctx, 165, 25, 7, '#e9a73b');
        circle(ctx, x, y, 17, '#e9a73b');
      }
      break;
    case 'collisions':
      {
        const gap = Math.abs(Math.sin(t * 1.4)) * 48;
        const left = 111 - gap;
        const right = 165 + gap;
        rect(ctx, left, 82, 54, 32, '#27b7c4');
        circle(ctx, left + 14, 118, 8, '#e9a73b');
        circle(ctx, left + 40, 118, 8, '#e9a73b');
        rect(ctx, right, 82, 54, 32, '#e9a73b');
        circle(ctx, right + 14, 118, 8, '#27b7c4');
        circle(ctx, right + 40, 118, 8, '#27b7c4');
        line(ctx, [[55, 125], [275, 125]], '#b8ccdf', 3);
      }
      break;
    case 'incline':
      line(ctx, [[65, 125], [265, 45], [265, 125], [65, 125]], '#b8ccdf', 5);
      {
        const u = .35 + phase * .45;
        const x = 65 + 200 * u;
        const y = 125 - 80 * u;
        ctx.save();
        ctx.translate(x, y - 22);
        ctx.rotate(-.38);
        rect(ctx, -23, -17, 46, 34, '#e9a73b');
        ctx.restore();
      }
      break;
    case 'lever':
      {
        const tilt = wave * .12;
        line(ctx, [[65, 80 - tilt * 100], [265, 80 + tilt * 100]], '#22a6a1', 8);
        line(ctx, [[165, 81], [135, 125], [195, 125], [165, 81]], '#b8ccdf', 4);
        rect(ctx, 75, 53 - tilt * 73, 34, 26, '#e9a73b');
        rect(ctx, 226, 53 + tilt * 78, 34, 26, '#27b7c4');
        circle(ctx, 165, 81, 6, '#e9a73b');
      }
      break;
    case 'circuits':
      line(ctx, [[75, 42], [255, 42], [255, 117], [75, 117], [75, 42]]);
      for (let i = 0; i < 10; i++) {
        const d = (t * 65 + i * 51) % 510;
        const x = 75 + Math.min(180, d) - Math.max(0, Math.min(180, d - 255));
        const y = 42 + Math.max(0, Math.min(75, d - 180)) - Math.max(0, d - 435);
        circle(ctx, x, y, 3, '#e9a73b', '#e9a73b');
      }
      rect(ctx, 66, 65, 18, 30, '#e9a73b');
      rect(ctx, 139, 32, 52, 20, '#22a6a1');
      circle(ctx, 255, 79, 18, '#ffdf87');
      line(ctx, [[246, 70], [264, 88]], '#b8ccdf', 2);
      line(ctx, [[246, 88], [264, 70]], '#b8ccdf', 2);
      break;
    case 'capacitor':
      rect(ctx, 95, 35, 14, 90, '#27b7c4');
      rect(ctx, 221, 35, 14, 90, '#27b7c4');
      for (let i = 0; i < 5; i++) {
        const y = 55 + i * 12;
        line(ctx, [[120, y], [210, y]], '#e9a73b', 2);
        circle(ctx, 121 + ((t * 48 + i * 17) % 87), y, 3, '#e9a73b', '#e9a73b');
      }
      break;
    case 'generator':
      circle(ctx, 165, 78, 47, '#d9f5f6');
      circle(ctx, 165, 78, 28, '#fff');
      line(ctx, [[165, 78], [165 + 35 * Math.cos(t * 2), 78 + 35 * Math.sin(t * 2)]], '#e9a73b', 6);
      circle(ctx, 165, 78, 7, '#27b7c4');
      line(ctx, [[118, 78], [82, 78], [82, 122], [248, 122], [248, 78], [212, 78]], '#b8ccdf', 3);
      break;
    case 'gas-laws':
      {
        const top = 38 + wave * 5;
        rect(ctx, 115, top, 100, 120 - top, '#c6f0f3');
        line(ctx, [[111, top], [219, top]], '#b8ccdf', 5);
        line(ctx, [[165, 17], [165, top]], '#b8ccdf', 4);
        for (let i = 0; i < 7; i++) {
          const a = t * (1 + i * .05) + i * 1.7;
          const x = 135 + i * 11 + Math.sin(a) * 8;
          const y = top + 12 + (96 - top) * (1 + Math.cos(a * 1.6)) / 2;
          circle(ctx, x, y, 4, '#e9a73b', '#e9a73b');
        }
      }
      break;
    case 'humidity':
      line(ctx, [[165, 30], [165, 103]], '#b8ccdf', 5);
      circle(ctx, 165, 112, 15, '#e9a73b');
      rect(ctx, 151, 46, 28, 65, '#24485e');
      for (let i = 0; i < 5; i++) {
        const y = 40 + ((t * 20 + i * 23) % 65);
        circle(ctx, 93 + i * 36, y, 4, '#27b7c4', '#27b7c4');
      }
      break;
    case 'heat-engine':
      {
        const py = 43 + wave * 9;
        rect(ctx, 125, py, 80, 103 - py, '#24485e');
        rect(ctx, 142, py - 16, 46, 18, '#e9a73b');
        line(ctx, [[165, py - 16], [165, 18], [226, 18], [226, 49]], '#b8ccdf', 4);
        circle(ctx, 226, 62, 14, '#27b7c4');
      }
      line(ctx, [[105, 119], [225, 119]], '#e9a73b', 6);
      break;
    default: break;
  }
  ctx.restore();
}
