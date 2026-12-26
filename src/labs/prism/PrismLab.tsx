import './PrismLab.css';
import { useState, type PointerEvent } from 'react';
import { RotateCcw } from 'lucide-react';
import { tracePrism, prismGeometry, MATERIALS, type PrismMaterial } from '../../physics/prism';

const spectrum = [410, 450, 490, 530, 570, 610, 650, 690];
const defaults = { angle: 60, incidence: 52, material: 'flint' as PrismMaterial, white: true, wave: 550 };

export function PrismLab() {
  const [params, setParams] = useState(() => window.location.hash === '#prism?laser'
    ? {...defaults, white:false, wave:650} : defaults);
  const [reference, setReference] = useState<typeof params | null>(null);
  const {angle, incidence, material, white, wave} = params;
  function change(next: Partial<typeof params>) {
    setParams(prev => ({...prev,...next}));
  }
  const rays = (white ? spectrum : [wave]).map(w => tracePrism(angle, material, w, incidence));
  const {entry, left, right, half} = prismGeometry(angle);
  const sourceY = entry.y + (entry.x - 26) * Math.tan(incidence * Math.PI / 180 - half);
  const drag = (e: PointerEvent<SVGSVGElement>) => {
    const matrix = e.currentTarget.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
    const value = (Math.atan2(point.y - entry.y, entry.x - 26) + half) * 180 / Math.PI;
    change({incidence: Math.max(45,Math.min(65,Math.round(value)))});
  };
  const first = rays[0];
  const last = rays[rays.length - 1];
  const measured = white ? first.deviationDeg - last.deviationDeg : first.deviationDeg;
  function result(p: typeof params) {
    const angleFor = (nm:number) => tracePrism(p.angle,p.material,nm,p.incidence).deviationDeg;
    return p.white ? angleFor(spectrum[0])-angleFor(spectrum[spectrum.length-1]) : angleFor(p.wave);
  }
  function range(label:string, field:'angle'|'incidence'|'wave', min:number, max:number) {
    return <label className="block text-sm font-medium">
      <span className="flex justify-between">{label}<strong>{params[field]}{field==='wave'?' нм':'°'}</strong></span>
      <input className="mt-2 w-full cursor-pointer accent-indigo-600" aria-label={label} type="range" min={min} max={max}
        value={params[field]} onChange={e=>change({[field]:e.target.valueAsNumber})}/>
    </label>;
  }
  return <section className="prism-layout">
    <div className="prism-stage">
      <div className="flex flex-wrap justify-between gap-2 px-5 pt-5 text-sm">
        <span>{white ? 'Белый свет' : 'Лазер · '+wave+' нм'} → {MATERIALS[material].label}</span>
        <strong className="text-white">{white ? 'Разброс углов' : 'Отклонение'} · {measured.toFixed(2)}°</strong>
      </div>
      <svg className="w-full" viewBox="0 0 800 440" role="img" aria-label="Ход лучей в призме">
        <defs>
          <linearGradient id="glass" x2=".6" y2="1"><stop stopColor="#c8edff" stopOpacity=".52"/><stop offset=".7" stopColor="#b8caff" stopOpacity=".09"/><stop offset="1" stopColor="#a9c9ff" stopOpacity=".35"/></linearGradient>
          <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.2" fill="#909bcf" opacity=".3"/></pattern>
        </defs>
        <rect width="800" height="440" fill="url(#grid)"/>
        <path d={`M320 55 L${left} 335 H${right} Z`} fill="url(#glass)" stroke="#c8defb" strokeWidth="3"/>
        <path d={`M${320-51*Math.sin(half)} ${55+51*Math.cos(half)} A51 51 0 0 0 ${320+51*Math.sin(half)} ${55+51*Math.cos(half)}`}
          fill="none" stroke="#c6d9f9" strokeWidth="2"/>
        <text x="320" y="140" textAnchor="middle" fontSize="25" fill="#dde9ff">{angle}°</text>

        <path d={`M26 ${sourceY} L${entry.x} ${entry.y}`} stroke={white?'white':first.color} strokeWidth="5"/>
        {rays.map(ray=><path key={ray.wavelengthNm} d={ray.path} fill="none" stroke={ray.color} strokeWidth={white?3:4}/>)}
        <circle cx="26" cy={sourceY} r="13" fill={white?'white':first.color} stroke="#d5dcec" strokeWidth="3"/>
        <path d={`M${entry.x-85} ${entry.y-85*Math.tan(half)} l170 ${170*Math.tan(half)}`} stroke="#b7c5dd" strokeWidth="2" strokeDasharray="6 6"/>
        <g transform={`translate(${entry.x} ${entry.y}) rotate(${half*180/Math.PI})`}>
          <path d={`M-52 0 A52 52 0 0 0 ${-52*Math.cos(incidence*Math.PI/180)} ${52*Math.sin(incidence*Math.PI/180)}`}
            stroke="#d3e0f6" strokeWidth="2" fill="none"/>
        </g>
        <text x={entry.x-85} y={entry.y-9} textAnchor="end" fontSize="25" fill="#fff">{incidence}°</text>
        <svg x="0" y="0" width="100%" height="100%" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag(e)}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId)) drag(e)}} style={{touchAction:'none',cursor:'ns-resize'}}>
          <rect width="100%" height="100%" fill="transparent"/>
        </svg>
      </svg>
      <p className="px-5 pb-5 text-sm text-slate-500">Перетащите источник слева. Угол падения отсчитывается от пунктира.</p>
    </div>
    <aside className="prism-settings">
      <div className="flex items-center justify-between"><h2 className="font-bold">Настройки</h2>
        <button className="flex cursor-pointer items-center gap-1 text-sm text-indigo-700" onClick={()=>{setParams(defaults);setReference(null)}}><RotateCcw size={15}/>Сброс</button>
      </div>
      <div className="prism-source">
        {[true,false].map(v=><button key={String(v)} aria-pressed={v===white} className="flex-1 rounded-lg py-2 text-sm font-semibold" onClick={()=>change({white:v})}>{v?'Белый свет':'Лазер'}</button>)}
      </div>
      {!white && range('Длина волны','wave',380,780)}
      <label className="block text-sm font-medium">Материал
        <select className="mt-2 block w-full rounded-lg border p-2" value={material} onChange={e=>change({material:e.target.value as PrismMaterial})}>
          {Object.entries(MATERIALS).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
        </select>
      </label>
      {range('Угол падения','incidence',45,65)}
      {range('Угол при вершине','angle',42,60)}
      <button className="prism-save" onClick={()=>setReference(params)}>
        {reference ? 'Обновить замер' : 'Запомнить замер'}
      </button>
    </aside>
    {reference && <div className="prism-reference" role="status">
      <div className="flex items-center justify-between gap-3">
        <strong>Первый замер · {result(reference).toFixed(2)}°</strong>
        <button className="cursor-pointer font-semibold text-indigo-700" onClick={()=>setReference(null)}>Убрать</button>
      </div>
      <p className="my-1">{MATERIALS[reference.material].label} · {reference.white?'Белый свет':reference.wave+' нм'} · падение {reference.incidence}° · вершина {reference.angle}°</p>
      <p>{reference.white === white
        ? `Изменение ${white?'разброса углов':'отклонения'} относительно замера — ${(measured-result(reference)).toLocaleString('ru',{signDisplay:'exceptZero',minimumFractionDigits:2,maximumFractionDigits:2})}°`
        : 'Для сравнения выберите тот же тип источника.'}</p>
    </div>}
    <div className="prism-readings">
      <h2>{white ? 'Спектр на выходе' : 'Показатель преломления'}</h2>
      {white ? <div className="prism-spectrum">
        {rays.map(ray=><div key={ray.wavelengthNm}>
          <span><i style={{background:ray.color}}/>{ray.wavelengthNm} нм</span>
          <strong>{ray.deviationDeg.toFixed(2)}°</strong>
          <small>n = {ray.n.toFixed(4)}</small>
        </div>)}
      </div> : <p>n = {first.n.toFixed(4)} при {wave} нм</p>}
    </div>
  </section>;
}
