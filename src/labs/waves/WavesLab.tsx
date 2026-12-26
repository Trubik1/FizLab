import { useEffect, useRef, useState } from 'react';

export function WavesLab() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const phase = useRef(0);
  const [spacing, setSpacing] = useState(40);
  const [wavelength, setWavelength] = useState(18);
  const [second, setSecond] = useState(true);
  const [barrier, setBarrier] = useState(false);
  const [opening, setOpening] = useState(20);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const image = ctx.createImageData(240, 140);
    const twoSources = second && !barrier;
    const sources = barrier ? [70] : twoSources ? [70 - spacing / 2, 70 + spacing / 2] : [70 - spacing / 2];
    const paths = sources.map(y => Float32Array.from({ length: 33600 }, (_, i) =>
      Math.hypot(i % 240 - 37, Math.floor(i / 240) - y) * 2 * Math.PI / wavelength,
    ));
    // Points across the opening act as secondary sources behind the barrier.
    const slitPoints = Array.from({ length: 7 }, (_, i) => 70 + (i / 6 - .5) * opening);
    const aperturePaths = barrier ? slitPoints.map(y => Float32Array.from({ length: 33600 }, (_, i) =>
      (Math.hypot(78, y - 70) + Math.hypot(i % 240 - 115, Math.floor(i / 240) - y)) * 2 * Math.PI / wavelength,
    )) : [];
    let frame = 0;
    let previous = performance.now();
    const draw = (now: number) => {
      if (!paused) phase.current += Math.min(50, now - previous) * .004;
      previous = now;
      for (let i = 0; i < 33600; i++) {
        const first = Math.sin(paths[0][i] - phase.current);
        const x = i % 240;
        const y = Math.floor(i / 240);
        let sum = twoSources ? (first + Math.sin(paths[1][i] - phase.current)) / 2 : first;
        if (barrier && x >= 115) {
          sum = 0;
          for (const path of aperturePaths) sum += Math.sin(path[i] - phase.current) / aperturePaths.length;
        }
        if (barrier && Math.abs(x - 115) <= 2 && Math.abs(y - 70) > opening / 2) sum = -.92;
        const shade = (sum + 1) / 2;
        image.data[i * 4] = 18 + shade * 207;
        image.data[i * 4 + 1] = 64 + shade * 175;
        image.data[i * 4 + 2] = 112 + shade * 143;
        image.data[i * 4 + 3] = 255;
      }
      ctx.putImageData(image, 0, 0);
      for (const y of sources) {
        ctx.beginPath();
        ctx.arc(37, y, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#ffcf50';
        ctx.fill();
      }
      if (!paused) frame = requestAnimationFrame(draw);
    };
    draw(previous);
    return () => cancelAnimationFrame(frame);
  }, [spacing, wavelength, second, paused, barrier, opening]);

  return (
    <section className="grid items-start gap-4 xl:grid-cols-[2fr_1fr]">
      <figure className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <canvas ref={canvas} width={240} height={140} className="block w-full" aria-label="Круговые волны на воде от жёлтых источников" />
        <figcaption className="p-4 text-sm">{barrier ? 'Жёлтая точка — генератор. Тёмная стенка со щелью пропускает волны через отверстие.' :
          'Жёлтым отмечены работающие генераторы. Светлые участки — гребни волн, тёмные — впадины.'}</figcaption>
      </figure>
      <aside className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 text-sm">
        <h3 className="font-bold">Параметры волн</h3>
        <label className="block">Длина волны · {wavelength} см
          <input type="range" min={8} max={34} value={wavelength} className="block w-full" onChange={e => setWavelength(e.target.valueAsNumber)} />
        </label>
        <label className="flex gap-2"><input type="checkbox" checked={barrier} onChange={e => setBarrier(e.target.checked)} /> Стенка со щелью</label>
        {barrier ? <label className="block">Ширина щели · {opening} см
          <input type="range" min={6} max={60} value={opening} className="block w-full" onChange={e => setOpening(e.target.valueAsNumber)} />
        </label> : <>
        <label className="block">Расстояние между источниками · {spacing} см
          <input type="range" min={12} max={90} value={spacing} disabled={!second} className="block w-full" onChange={e => setSpacing(e.target.valueAsNumber)} />
        </label>
        <label className="flex gap-2"><input type="checkbox" checked={second} onChange={e => setSecond(e.target.checked)} /> Второй источник</label>
        </>}
        <button className="rounded-lg bg-sky-700 px-4 py-2 font-semibold text-white" type="button" onClick={() => setPaused(!paused)}>{paused ? 'Продолжить' : 'Пауза'}</button>
        <p>{barrier ? 'Сузьте щель. Проследите, как волны за стенкой расходятся в стороны. Это дифракция.' :
          'Включите второй генератор и найдите полосы, где волны гасят друг друга. Это интерференция.'}</p>
      </aside>
    </section>
  );
}
