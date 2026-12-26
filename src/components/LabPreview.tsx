import { useEffect, useRef } from 'react';
import { drawClassical } from './previewClassical';
import { drawModern } from './previewModern';

const modern = new Set([
  'prism', 'optics', 'refraction', 'diffraction', 'photoelectric',
  'spectra', 'radioactive-decay', 'astronomy', 'eclipses',
]);

const screenshots = new Set(['wave-interference','archimedes','hooke','pendulum','collisions','incline','lever','circuits','capacitor','generator','gas-laws','humidity','heat-engine','optics','refraction','diffraction','polarization','young','dispersion','photoelectric','radioactive-decay','astronomy','eclipses']);

export function LabPreview({ id }: { id: string }) {
  if (screenshots.has(id)) return <img className="lab-preview lab-preview-image" src={`${import.meta.env.BASE_URL}previews/${id}.webp`} alt="" loading="lazy" decoding="async" width="660" height="300"/>;
  return <AnimatedPreview id={id}/>;
}
function AnimatedPreview({ id }: { id: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const draw = modern.has(id) ? drawModern : drawClassical;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;
    let frame = 0;
    let last = -Infinity;

    const paint = (now: number) => {
      if (now - last >= 32 || motion.matches) {
        ctx.save();
        ctx.scale(3, 3);
        ctx.clearRect(0, 0, 330, 150);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        draw(ctx, id, motion.matches ? 0.6 : now / 1000);
        ctx.restore();
        last = now;
      }
      if (!motion.matches) frame = requestAnimationFrame(paint);
    };

    function refresh() {
      cancelAnimationFrame(frame);
      if (visible && !document.hidden) paint(performance.now());
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      refresh();
    });
    observer.observe(canvas);
    motion.addEventListener('change', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      motion.removeEventListener('change', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [id]);

  return <canvas ref={ref} aria-hidden="true" width={990} height={450} className="lab-preview" />;
}
