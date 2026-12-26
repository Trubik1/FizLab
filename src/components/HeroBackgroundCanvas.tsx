import React, { useEffect, useRef } from 'react';

export const HeroBackgroundCanvas: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = container.clientWidth;
    let height = container.clientHeight;

    const resize = (): void => {
      const rect = container.getBoundingClientRect();
      width = Math.max(300, Math.floor(rect.width));
      height = Math.max(180, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    let animId = 0;
    let t = 0;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

    const render = (): void => {
      if (!motion.matches) t += 0.014;
      ctx.clearRect(0, 0, width, height);

      // Gentle sine wave interference in the background
      ctx.save();
      for (let w = 0; w < 2; w++) {
        ctx.strokeStyle = w === 0 ? 'rgba(2, 132, 199, 0.14)' : 'rgba(5, 150, 105, 0.11)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let x = 0; x <= width; x += 12) {
          const y =
            height * 0.55 +
            Math.sin(x * 0.012 + t + w * 1.4) * 26 +
            Math.cos(x * 0.006 - t * 0.7) * 14;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // Subtle orbiting satellite on the right side
      const cx = width * 0.82;
      const cy = height * 0.48;
      const rx = 96;
      const ry = 42;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, -0.22, 0, Math.PI * 2);
      ctx.stroke();

      const angle = t * 0.9;
      const px = cx + Math.cos(angle) * rx * Math.cos(-0.22) - Math.sin(angle) * ry * Math.sin(-0.22);
      const py = cy + Math.cos(angle) * rx * Math.sin(-0.22) + Math.sin(angle) * ry * Math.cos(-0.22);

      ctx.fillStyle = 'rgba(2, 132, 199, 0.25)';
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(2, 132, 199, 0.55)';
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (!motion.matches) animId = requestAnimationFrame(render);
    };

    const stopOrStart = () => { cancelAnimationFrame(animId); render(); };
    motion.addEventListener('change', stopOrStart);
    const obs = new ResizeObserver(() => { resize(); if (motion.matches) render(); });
    obs.observe(container);
    render();
    return () => {
      motion.removeEventListener('change', stopOrStart);
      cancelAnimationFrame(animId);
      obs.disconnect();
    };
  }, []);

  return (
    <div ref={containerRef} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
};
