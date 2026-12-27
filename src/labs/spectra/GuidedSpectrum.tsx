import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, FlaskConical, Lightbulb } from 'lucide-react';
import { computeHydrogenTransition, energyLevelEv, prominentBalmerLines } from '../../physics/spectra';

const BALMER_LINES = prominentBalmerLines();
const EXAMPLES = [
  { from: 3, to: 2, prompt: 'Начни здесь' },
  { from: 4, to: 2, prompt: 'Сравни цвет' },
  { from: 2, to: 1, prompt: 'Проверь' },
  { from: 4, to: 3, prompt: 'Ещё один вариант' },
] as const;
type Example = typeof EXAMPLES[number];
const decimal = (v: number, n: number) => v.toFixed(n).replace('.', ',');
const visibleColorName = (wavelength: number) => wavelength<380?'Ультрафиолет':wavelength>750?'Инфракрасное излучение':wavelength<450?'Фиолетовая линия':wavelength<495?'Голубая линия':wavelength<570?'Зелёная линия':wavelength<620?'Жёлто-оранжевая линия':'Красная линия';

interface GuidedSpectrumProps {
  onTransition: (from: number, to: number) => void;
  onInstrument: () => void;
}

/** Discrete state transition, not a simulated path of a classical electron. */
export function GuidedSpectrum({ onTransition, onInstrument }: GuidedSpectrumProps) {
  const [example,setExample]=useState<Example>(EXAMPLES[0]);
  const [emitted,setEmitted]=useState(false);
  const [seen,setSeen]=useState<string[]>([]);
  const resultRef=useRef<HTMLDivElement|null>(null);
  const transition=computeHydrogenTransition(example.from,example.to);
  const visible=transition.wavelengthNm>=380&&transition.wavelengthNm<=750;
  const color=visible?transition.colorHex:'#64748b';
  const energy=decimal(transition.energyEv,2);
  const wavelength=decimal(transition.wavelengthNm,1);
  const name=visibleColorName(transition.wavelengthNm);
  const selectedKey=`${example.from}-${example.to}`;
  const start=(next:Example)=>{
    setExample(next);
    // A quantum transition changes the occupied level discretely; there
    // is no interpolated path through the forbidden energies between them.
    onTransition(next.from,next.to);
    setEmitted(true);
    setSeen(prev=>prev.includes(`${next.from}-${next.to}`)?prev:[...prev,`${next.from}-${next.to}`]);
  };
  useEffect(()=>{
    const card=resultRef.current;
    if(!emitted||!card||!window.matchMedia('(max-width: 767px)').matches)return;
    // Keep the immediate result in view on a short phone without scrolling away
    // from the chosen button unnecessarily. No motion when reduced motion is on.
    if(card.getBoundingClientRect().bottom>window.innerHeight-12){
      card.scrollIntoView({block:'nearest',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    }
  },[emitted,example]);
  const openInstrument=()=>{
    onTransition(example.from,example.to);
    onInstrument();
  };
  const strip=(
    <div className="relative h-[70px] rounded-lg border border-[#344c60] bg-[#102232] px-3 pb-3 pt-2" role="img"
      aria-label={!emitted?'Модель четырёх видимых линий водорода: около 410, 434, 486 и 656 нанометров. Выберите переход, чтобы выделить линию.':visible?`Линия ${name.toLowerCase()} с длиной волны ${wavelength} нм на шкале видимого спектра от 380 до 750 нм`:`Длина волны ${wavelength} нм вне диапазона видимого света; видимой линии нет`}>
      <div className="relative h-[26px] rounded-sm bg-[#050b13]">
        {emitted&&visible&&<span className="absolute top-0 h-full w-[4px] -translate-x-1/2 rounded-sm" style={{left:`${(transition.wavelengthNm-380)/370*100}%`,background:color,boxShadow:`0 0 10px 2px ${color}`}}/>}
        {!emitted&&BALMER_LINES.map(line=><span key={line.nUpper} data-balmer-line={line.nUpper} aria-hidden="true" className="absolute top-0 h-full w-[3px] -translate-x-1/2 rounded-sm" style={{left:`${(line.wavelengthNm-380)/370*100}%`,background:line.colorHex,boxShadow:`0 0 7px 1px ${line.colorHex}`}}/>)}
        {emitted&&!visible&&<span className="absolute inset-0 flex items-center justify-center px-1 text-center text-[10px] font-semibold text-slate-200">Видимой линии нет</span>}
      </div>
      <div className="mt-1.5 h-1.5 rounded-sm" style={{background:'linear-gradient(90deg,#5c28a6 0%,#583bd8 10%,#325fdd 22%,#229be3 31%,#33b888 42%,#88c244 52%,#e9cf38 57%,#f29c32 64%,#de4630 75%,#8c1b24 100%)'}}/>
      <div className="mt-1 flex justify-between text-[10px] tabular-nums text-[#d8e8ef]"><span>380</span><span>550</span><span>750 нм</span></div>
    </div>
  );

  return (
    <div className="guided-spectrum mx-auto w-full max-w-[1040px] space-y-3 px-3 pb-5 pt-3 sm:space-y-4 sm:px-6 sm:pt-6">
      <div>
        <p className="mb-1 hidden text-[11px] font-bold uppercase tracking-wide text-sky-800 sm:block">Один атом · один переход · один фотон</p>
        <h3 className="text-xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-2xl">Откуда берутся цвета?</h3>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-700">При переходе на нижний уровень электрон испускает <strong>фотон</strong> — частицу света. Цвет зависит от энергии.</p>
      </div>

      <div ref={resultRef} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
        <div aria-live="polite" aria-atomic="true" role="status" className="min-h-8 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-2">
        {!emitted?<p className="flex items-start gap-2 text-sm font-semibold text-slate-700"><Lightbulb aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-sky-700"/>Четыре линии водорода. Нажми 3 → 2.</p>:<>
          <div className="flex items-center gap-2">
            {visible?<span aria-hidden="true" className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-slate-200" style={{background:color}}/>:<span aria-hidden="true" className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-slate-500 bg-white"/>}
            <strong className="text-base text-slate-900">{name}{!visible?' — не видно глазом':''}</strong>
          </div>
          <p className="mt-1 whitespace-nowrap text-sm font-bold tabular-nums text-slate-700 sm:mt-0">λ = {wavelength} нм · ΔE = {energy} эВ</p>
        </>}
        </div>
        <div className="mt-2">
          {strip}
          <p className="mt-1 text-[10px] leading-snug text-slate-600">{emitted?'Выбранный переход':'Модель спектра лампы'}. Цветная полоса — шкала.</p>
        </div>
      </div>

      <div>
        <h4 className="mb-2 text-sm font-bold text-slate-900">1. Выдели один переход электрона</h4>
        <div role="group" aria-label="Выбрать и запустить переход электрона" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {EXAMPLES.map((item,index)=>{
            const key=`${item.from}-${item.to}`,active=selectedKey===key;
            return <button key={key} type="button" aria-label={`Запустить переход ${item.from} → ${item.to}`} aria-pressed={active&&emitted} onClick={()=>start(item)}
              className={`relative min-h-[51px] sm:min-h-[62px] min-w-0 rounded-xl border px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 ${active?'border-sky-600 bg-sky-700 text-white':'border-slate-300 bg-white text-slate-800 hover:border-sky-500 hover:bg-sky-50'}`}>
              <span className="block text-base font-extrabold tabular-nums">n: {item.from} → {item.to}</span>
              <span className={`mt-0.5 block text-[11px] font-medium leading-snug ${active?'text-sky-100':'text-slate-600'}`}>{item.prompt}</span>
              {seen.includes(key)&&<Check aria-label="Уже проверено" className={`absolute right-2 top-2 h-3.5 w-3.5 ${active?'text-white':'text-emerald-700'}`}/>}
              {index===0&&!emitted&&<ArrowRight aria-hidden="true" className="absolute right-2 top-2 h-4 w-4 text-white"/>}
            </button>;
          })}
        </div>
      </div>

      <div>
        <h4 className="mb-2 text-sm font-bold text-slate-900">2. Смотри, что изменилось</h4>
        <div className="grid min-w-0 gap-3 md:grid-cols-2">
          <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <h5 className="text-sm font-bold text-slate-900">В атоме</h5>
              <span className="text-[10px] text-slate-500">Схема, не траектория</span>
            </div>
            <div className="relative mt-2 h-[144px] overflow-hidden rounded-lg bg-[#eef4f7]" role="img"
              aria-label={`Уровень n=${example.from}, энергия ${decimal(energyLevelEv(example.from),2)} эВ; уровень n=${example.to}, энергия ${decimal(energyLevelEv(example.to),2)} эВ. Электрон ${emitted?'после перехода на нижнем уровне':'на верхнем уровне до перехода'}.`}>
              <div className="absolute left-2 right-2 top-4 flex justify-between gap-2 border-b-2 border-sky-500 pb-1 text-[11px] font-bold text-slate-700 sm:left-3 sm:right-3">
                <span>Верхний: n = {example.from}</span><span className="tabular-nums">{decimal(energyLevelEv(example.from),2)} эВ</span>
              </div>
              <div className="absolute bottom-5 left-2 right-2 flex justify-between gap-2 border-b-2 border-emerald-600 pb-1 text-[11px] font-bold text-slate-700 sm:left-3 sm:right-3">
                <span>Нижний: n = {example.to}</span><span className="tabular-nums">{decimal(energyLevelEv(example.to),2)} эВ</span>
              </div>
              {!emitted&&<span aria-hidden="true" className="absolute left-1/2 top-[23px] flex h-7 w-7 -translate-x-1/2 items-center justify-center rounded-full border border-sky-800 bg-sky-700 text-xs font-black text-white shadow-sm">e⁻</span>}
              {emitted&&<>
                <svg aria-hidden="true" className="absolute left-1/2 top-10 h-[63px] w-7 -translate-x-1/2 text-sky-700" viewBox="0 0 28 63" fill="none"><path d="M14 1 V56 M8 49 L14 56 L20 49" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
                <span aria-hidden="true" className="absolute bottom-[8px] left-1/2 flex h-7 w-7 -translate-x-1/2 items-center justify-center rounded-full border border-emerald-800 bg-emerald-600 text-xs font-black text-white shadow-sm">e⁻</span>
              </>}
              <span className="absolute left-3 top-[60px] text-[11px] leading-snug text-slate-600">{emitted?<><strong className="text-slate-800">Отдана энергия</strong><br/>{energy} эВ</>:<>e⁻ — электрон<br/>ждёт перехода</>}</span>
              {emitted&&<div aria-hidden="true" className="absolute right-2 top-[47px] flex w-[36%] max-w-[112px] flex-col items-center text-[10px] font-bold text-slate-700">
                <svg width="100%" height="28" viewBox="0 0 100 28" fill="none">
                  <path stroke={color} strokeWidth="2.8" strokeLinecap="round" strokeDasharray={visible?undefined:'3 3'} d="M3 14 Q11 1 19 14 T35 14 T51 14 T67 14 T83 14 L94 14 M87 7 L94 14 L87 21"/>
                </svg>
                Фотон
              </div>}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-700">{emitted?<>Электрон теперь на нижнем уровне. Энергия фотона равна <strong>разности энергий {energy} эВ</strong>.</>:<>Электрон на верхнем уровне. Нажми переход, чтобы увидеть новое состояние.</>}</p>
          </div>
          <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5">
            <h5 className="text-sm font-bold text-slate-900">На спектроскопе</h5>
            <p className="mt-1 text-xs leading-snug text-slate-600">Свет → решётка → экран. Решётка разделяет свет по длинам волн.</p>
            <p className="mt-2 text-xs leading-relaxed text-slate-700">{emitted?(visible?<>Один выделенный переход даёт одну линию с λ = <strong>{wavelength} нм</strong>. Положение линии на шкале рассчитано по длине волны.</>:<>Фотон излучён, но λ = <strong>{wavelength} нм</strong> лежит {transition.wavelengthNm<380?'левее видимого фиолетового':'правее видимого красного'}. Наш глаз его не воспринимает.</>):<>Сейчас видны четыре главные линии водорода. Выбери переход: прибор выделит его линию, если фотон видим.</>}</p>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h4 className="text-sm font-bold text-sky-900">3. Сравни переходы</h4>
          <p className="mt-1 text-xs leading-relaxed text-slate-700">Чем больше отданная энергия (ΔE), тем короче длина волны (λ). Попробуй переходы 3 → 2 и 4 → 2, а затем 2 → 1 и 4 → 3.</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">В настоящей лампе происходит много переходов, поэтому виден набор линий — спектр. Здесь мы выделяем одну.</p>
        </div>
        <button type="button" onClick={openInstrument} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 whitespace-normal rounded-lg bg-sky-700 px-3 py-2 text-center text-xs font-bold text-white hover:bg-sky-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700">
          <FlaskConical aria-hidden="true" className="h-4 w-4 shrink-0"/> {emitted?'Посмотреть эту линию в 3D':'Посмотреть переход в 3D'} <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0"/>
        </button>
      </div>
    </div>
  );
}
