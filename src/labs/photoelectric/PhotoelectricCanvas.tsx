import { useState, type CSSProperties } from 'react';
import { Maximize2, Power, X } from 'lucide-react';
import type { PhotoelectricParams, PhotoelectricResult } from '../../physics/photoelectric';
import bench from './bench.webp';
import './bench.css';

interface Props {
  params: PhotoelectricParams;
  result: PhotoelectricResult;
  timeScale: number;
  isPaused: boolean;
  showOverlay: boolean;
  lampOn: boolean;
  toggleLamp: () => void;
  selectColor: (nm:number) => void;
  setVoltage: (v:number) => void;
}

function spectralColor(nm:number) {
  if (nm<450) return '#aa75ff';
  if (nm<495) return '#59cfff';
  if (nm<570) return '#90ee72';
  if (nm<590) return '#ffe05c';
  if (nm<620) return '#ffa454';
  return '#ff6662';
}

export function PhotoelectricCanvas({params,result,timeScale,isPaused,showOverlay,lampOn,toggleLamp,selectColor,setVoltage}:Props) {
  const [inside,setInside] = useState(false);
  const {intensityPct,wavelengthNm,voltageV}=params;
  const lit=intensityPct>0;
  const returning=result.hasEmission && result.currentMa===0;
  const color=spectralColor(wavelengthNm);
  const needleAngle=-55+110*result.currentMa/12;
  const status=!lit?'Лампа погашена. В цепи нет тока.':!result.hasEmission?'Свет падает на катод. Энергии фотона недостаточно для выхода электрона.':returning?'Электроны вылетают, но поле возвращает их к катоду. Ток равен нулю.':'Свет выбивает электроны из катода. Анод собирает их, и в цепи течёт ток.';
  const reach=returning?Math.min(1,result.stoppingVoltageV/Math.max(.001,-voltageV)):1;
  const count=Math.max(1,Math.round(intensityPct/10));
  return <div className="photo-bench">
    <div className="bench-photo">
      <img src={bench} alt="На столе слева лампа, в центре стеклянный фотоэлемент с двумя электродами, справа стрелочный прибор."/>
      <svg className="bench-overlay" viewBox="0 0 1536 1024" aria-hidden="true">
        {lit && <g opacity={.22+.78*intensityPct/100}>
          <defs><linearGradient id="lampbeam"><stop stopColor={color} stopOpacity=".65"/><stop offset="1" stopColor={color} stopOpacity=".24"/></linearGradient></defs>
          <path d="M439 370L733 343Q758 420 733 500L439 493Z" fill="url(#lampbeam)"/>
          <ellipse cx="439" cy="431" rx="10" ry="65" fill={color} opacity=".9"/>
          <ellipse cx="738" cy="418" rx="21" ry="84" fill={color} opacity=".5"/>
        </g>}
        <g transform="translate(1272 586)" fill="#382e23" stroke="#382e23">
          {Array.from({length:25},(_,i)=><g key={i} transform={`rotate(${-55+i*110/24})`}>
            <path d={i%6?'M0 -140v8':'M0 -140v16'} strokeWidth={i%6?2:4}/>
            {i%6===0&&<text y="-150" textAnchor="middle" stroke="none" fontSize="21">{i/2}</text>}
          </g>)}
          <text y="-40" textAnchor="middle" stroke="none" fontFamily="Georgia" fontSize="35">мА</text>
          <g transform={`rotate(${needleAngle})`}><path d="M-4 9L0 -136L4 9Z" fill="#782319"/></g><circle r="9"/>
        </g>
      </svg>
      <button className="bench-bulb" aria-expanded={inside} aria-controls="tube-detail" onClick={()=>setInside(!inside)}><span><Maximize2 size={14}/>{inside?'Свернуть':'Посмотреть внутри'}</span></button>
    </div>
    <div className="bench-controls">
      <button className="bench-power" aria-pressed={lampOn} onClick={toggleLamp}><Power size={16}/>{lampOn?'Выключить лампу':'Включить лампу'}</button>
      {[400,650].map(nm=><button key={nm} aria-pressed={wavelengthNm===nm} onClick={()=>selectColor(nm)}><i style={{background:spectralColor(nm)}}/>{nm===400?'Фиолетовый':'Красный'}</button>)}
      <output>{result.currentMa.toFixed(2)} мА</output>
    </div>
    {inside && <section id="tube-detail" className="bench-detail" aria-label="Внутри фотоэлемента">
      <header><strong>Внутри фотоэлемента</strong><button aria-label="Свернуть увеличение" onClick={()=>setInside(false)}><X size={18}/></button></header>
      <svg viewBox="0 0 500 145" role="img" aria-label={status}>
        <rect x="12" y="10" width="476" height="112" rx="55" fill="#1c2b3c" stroke="#718496"/>
        {lit&&<path d="M32 14L105 48V87L20 26Z" fill={color} opacity=".4"/>}
        <path d="M106 40v53 M396 40v53" stroke="#d9e0e6" strokeWidth="12" strokeLinecap="round"/>
        {showOverlay&&<g fill="#dbe4ee" fontSize="15" textAnchor="middle"><text x="105" y="141">Катод</text><text x="396" y="141">Анод</text></g>}
        {result.hasEmission&&Array.from({length:count},(_,i)=><g key={i} transform={`translate(114 ${44+(i*13)%48})`}>
          <g className={'bench-electron '+(returning?'returns':'')} style={{'--travel':(278*reach)+'px',animationDuration:(2/timeScale)+'s',animationDelay:(-2*i/(timeScale*count))+'s',animationPlayState:isPaused?'paused':'running'} as CSSProperties}>
            <circle r="6" fill="#76ead0"/><path d="M-3 0h6" stroke="#16382f" strokeWidth="1.5"/>
          </g></g>)}
      </svg>
      <label>Напряжение на аноде <b>{voltageV.toFixed(2)} В</b><input type="range" min="-5" max="5" step=".05" value={voltageV} onChange={e=>setVoltage(e.target.valueAsNumber)}/></label>
    </section>}
    <p className="bench-status">{status}{lit&&wavelengthNm<380?' Ультрафиолет показан условным цветом.':''}</p>
  </div>;
}
