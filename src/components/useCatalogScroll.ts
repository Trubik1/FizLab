import { useEffect } from 'react';

export function useCatalogScroll(): void {
  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let destination = 0;
    let position = 0;
    let previousTime = 0;

    function stop() {
      cancelAnimationFrame(frame);
      frame = 0;
    }

    function animate(now: number) {
      // Keep the fractional offset even when the browser rounds scrollY to pixels.
      const elapsed = Math.max(1, now - previousTime);
      previousTime = now;
      position += (destination - position) * (1 - Math.exp(-elapsed / 90));
      const done = Math.abs(destination - position) < 0.6;
      window.scrollTo({ top: done ? destination : position, behavior: 'instant' });
      frame = done ? 0 : requestAnimationFrame(animate);
    }

    function onWheel(event: WheelEvent) {
      if (event.ctrlKey || event.shiftKey || event.metaKey || reducedMotion.matches ||
          !event.cancelable || event.defaultPrevented || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;

      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 :
        event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? window.innerHeight : 1;
      if (!frame) {
        position = window.scrollY;
        destination = position;
        previousTime = performance.now();
      }
      const delta = event.deltaY * unit * 0.75;
      if ((destination - position) * delta < 0) destination = position;
      const limit = document.documentElement.scrollHeight - window.innerHeight;
      destination = Math.max(0, Math.min(limit, destination + delta));
      event.preventDefault();
      if (!frame) frame = requestAnimationFrame(animate);
    }

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', stop);
    window.addEventListener('pointerdown', stop);
    reducedMotion.addEventListener('change', stop);
    return () => {
      stop();
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', stop);
      window.removeEventListener('pointerdown', stop);
      reducedMotion.removeEventListener('change', stop);
    };
  }, []);
}
